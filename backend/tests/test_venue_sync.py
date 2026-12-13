from datetime import datetime, timezone
from pathlib import Path

import pytest
from sqlalchemy import func, select

from app.models import (
    Conference,
    ConferenceEdition,
    Journal,
    JournalEvaluation,
    VenueSource,
)
from app.services import ieee_catalog
from app.services.venue_adapters import OpenAlexJournal, parse_ccfddl_yaml
from app.services.venues import list_conferences
from app.services.venue_sync import VenueSyncService


CCFDDL_SAMPLE = """
- conference_key: testconf
  title: TESTCONF
  description: International Test Conference
  sub: AI
  rank:
    ccf: A
    core: A*
    thcpl: A
  dblp: testconf
  confs:
    - year: 2029
      id: testconf29
      link: https://example.org/testconf29
      timeline:
        - abstract_deadline: '2029-03-01 23:59:59'
          deadline: '2029-03-08 23:59:59'
          decision_deadline: '2029-06-01 23:59:59'
      timezone: AoE
      date: June 10-15, 2029
      place: Test City, Testland
    - year: 2030
      id: testconf30
      link: https://example.org/testconf30
      timeline:
        - abstract_deadline: '2030-03-01 23:59:59'
          deadline: '2030-03-08 23:59:59'
      timezone: UTC+8
      date: June 10-15, 2030
      place: Test City, Testland
"""


@pytest.mark.parametrize(
    "publisher", ["IEEE Sensors Council", "Institute of Electrical and Electronics Engineers"]
)
def test_ieee_catalog_seeds_without_overwriting_or_duplicating_journals(
    test_database, tmp_path: Path, client, publisher: str, monkeypatch
) -> None:
    catalog = tmp_path / "test-titles.csv"
    monkeypatch.setattr(ieee_catalog, "CATALOG", catalog)
    catalog.write_text(
        "journal_name,abbreviation,issn,eissn,official_website\n"
        "Test Existing Title,TET,2169-3536,,https://example.org/catalog?id=1\n"
        "Test Sensors Journal,TSJ,1530-437X,1558-1748,https://example.org/catalog?id=2\n",
        encoding="utf-8",
    )
    _, sessions = test_database
    with sessions.begin() as db:
        db.add(Journal(
            journal_name="Existing journal",
            issn="2169-3536",
            publisher=publisher,
            official_website="https://example.org/existing",
        ))
    with sessions() as db:
        assert ieee_catalog.seed_ieee_journals(db) == 1
        assert ieee_catalog.seed_ieee_journals(db) == 0
        assert db.scalar(select(func.count(Journal.id))) == 2

    existing = client.get("/api/v1/venues/journals", params={
        "publisher": "IEEE", "q": "2169-3536",
    }).json()
    assert existing["total"] == 1
    assert existing["items"][0]["official_website"] == "https://example.org/existing"

    imported = client.get("/api/v1/venues/journals", params={
        "publisher": "IEEE", "q": "1558-1748",
    }).json()
    assert imported["total"] == 1
    sensors_journal = imported["items"][0]
    assert sensors_journal["journal_name"] == "Test Sensors Journal"
    assert sensors_journal["official_website"] == "https://example.org/catalog?id=2"

    duplicate = OpenAlexJournal(
        external_id="S456",
        display_name="Sensors Journal",
        abbreviation="",
        issn_l="1530-437X",
        issns=["1530-437X", "1558-1748"],
        publisher="IEEE",
        homepage_url=None,
        works_count=0,
        h_index=None,
        fields=[],
        topics=[],
        is_indexed_in_scopus=False,
        is_in_doaj=False,
        source_url="https://openalex.org/S456",
        updated_date=None,
    )
    sync = VenueSyncService(
        session_factory=sessions,
        cache_directory=tmp_path,
        openalex_fetcher=lambda: ([duplicate], b"cache"),
    ).refresh_source("openalex-journals")
    assert sync.status == "completed"
    assert sync.created == 0
    assert sync.skipped == 1


def test_ieee_catalog_skips_missing_local_file(test_database, tmp_path, monkeypatch) -> None:
    monkeypatch.setattr(ieee_catalog, "CATALOG", tmp_path / "missing.csv")
    _, sessions = test_database
    with sessions() as db:
        assert ieee_catalog.seed_ieee_journals(db) == 0
        assert db.scalar(select(func.count(Journal.id))) == 0


def test_ccfddl_parser_handles_series_editions_and_timezones() -> None:
    series = parse_ccfddl_yaml(
        CCFDDL_SAMPLE, now=datetime(2026, 11, 10, tzinfo=timezone.utc)
    )
    assert len(series) == 1
    assert series[0].external_id == "testconf"
    assert series[0].ccf_rank == "A"
    assert series[0].field_name == "Artificial Intelligence"
    assert [edition.year for edition in series[0].editions] == [2029, 2030]
    assert series[0].editions[0].paper_deadline_at is not None
    assert series[0].editions[1].paper_deadline_at is not None


def test_ccfddl_sync_is_incremental_and_preserves_user_edits(
    test_database, tmp_path: Path
) -> None:
    _engine, session_factory = test_database
    parsed = parse_ccfddl_yaml(
        CCFDDL_SAMPLE, now=datetime(2026, 11, 10, tzinfo=timezone.utc)
    )
    service = VenueSyncService(
        session_factory=session_factory,
        cache_directory=tmp_path,
        ccfddl_fetcher=lambda: (parsed, CCFDDL_SAMPLE.encode("utf-8")),
    )

    first = service.refresh_source("ccfddl-conferences")
    assert first.status == "completed"
    assert first.created == 1
    with session_factory() as db:
        conference = db.scalar(select(Conference))
        assert conference is not None
        assert conference.external_id == "testconf"
        assert db.scalar(select(func.count(ConferenceEdition.id))) == 2
        source = db.scalar(
            select(VenueSource).where(
                VenueSource.source_key == "ccfddl-conferences"
            )
        )
        assert source is not None
        assert source.last_status == "completed"
        assert source.last_item_count == 1
        conference.short_name = "USER EDIT"
        conference.user_edited_fields = ["short_name"]
        db.commit()

    second = service.refresh_source("ccfddl-conferences")
    assert second.status == "completed"
    assert second.created == 0
    assert second.updated == 0
    assert second.skipped == 1
    with session_factory() as db:
        assert db.scalar(select(func.count(Conference.id))) == 1
        conference = db.scalar(select(Conference))
        assert conference is not None
        assert conference.short_name == "USER EDIT"
        matching, matching_total = list_conferences(db, year=2030)
        assert matching_total == 1
        assert matching[0].edition_years == [2029, 2030]
        no_match, no_match_total = list_conferences(db, year=2028)
        assert no_match_total == 0
        assert no_match == []


def test_failed_venue_refresh_keeps_last_successful_data(
    test_database, tmp_path: Path
) -> None:
    _engine, session_factory = test_database
    parsed = parse_ccfddl_yaml(
        CCFDDL_SAMPLE, now=datetime(2026, 11, 10, tzinfo=timezone.utc)
    )
    successful = VenueSyncService(
        session_factory=session_factory,
        cache_directory=tmp_path,
        ccfddl_fetcher=lambda: (parsed, CCFDDL_SAMPLE.encode("utf-8")),
    )
    assert successful.refresh_source("ccfddl-conferences").status == "completed"

    def fail_fetch():
        raise TimeoutError("simulated upstream timeout")

    failing = VenueSyncService(
        session_factory=session_factory,
        cache_directory=tmp_path,
        ccfddl_fetcher=fail_fetch,
    )
    result = failing.refresh_source("ccfddl-conferences")
    assert result.status == "failed"
    with session_factory() as db:
        assert db.scalar(select(func.count(Conference.id))) == 1
        source = db.scalar(
            select(VenueSource).where(
                VenueSource.source_key == "ccfddl-conferences"
            )
        )
        assert source is not None
        assert source.last_status == "failed"
        assert source.last_success_at is not None
        assert source.last_error and "simulated upstream timeout" in source.last_error


def test_openalex_journal_sync_uses_real_metadata_shape(
    test_database, tmp_path: Path
) -> None:
    _engine, session_factory = test_database
    journal = OpenAlexJournal(
        external_id="S123",
        display_name="Journal of Reproducible Methods",
        abbreviation="JRM",
        issn_l="1234-5678",
        issns=["1234-5678", "8765-4321"],
        publisher="Open Research Press",
        homepage_url="https://example.org/jrm",
        works_count=12000,
        h_index=44,
        fields=["Research Methods"],
        topics=["Reproducibility"],
        is_indexed_in_scopus=True,
        is_in_doaj=True,
        source_url="https://openalex.org/S123",
        updated_date="2026-11-01T00:00:00",
    )
    service = VenueSyncService(
        session_factory=session_factory,
        cache_directory=tmp_path,
        openalex_fetcher=lambda: ([journal], b"cache"),
    )
    result = service.refresh_source("openalex-journals")
    assert result.status == "completed"
    assert result.created == 1
    with session_factory() as db:
        stored = db.scalar(select(Journal))
        assert stored is not None
        assert stored.external_id == "S123"
        assert stored.issn == "1234-5678"
        assert stored.eissn == "8765-4321"
        assert stored.indexing == ["Scopus", "DOAJ"]
        assert stored.works_count == 12000
        assert stored.submission_policy == "metadata_only"
        evaluations = list(db.scalars(select(JournalEvaluation)).all())
        assert {item.ranking_system for item in evaluations} == {"scopus", "doaj"}
        assert all(item.ranking_category == "indexed" for item in evaluations)
