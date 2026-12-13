from datetime import date, timedelta


def _project(client, name: str = "Venue integration project") -> dict:
    response = client.post(
        "/api/v1/projects",
        json={
            "name": name,
            "description": "Connect submission planning to a research project.",
            "category": "Interdisciplinary research",
            "status": "active",
            "color": "#5B67D8",
            "progress": 10,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_venue_crud_watchlist_project_link_and_deadline(client) -> None:
    project = _project(client)
    due = date.today() + timedelta(days=5)
    conference_response = client.post(
        "/api/v1/venues/conferences",
        json={
            "full_name": "International Conference on Reproducible Research",
            "short_name": "ICRR 2027",
            "acronym": "ICRR",
            "description": "A domain-neutral research methods conference.",
            "research_fields": ["Research methods", "Data science"],
            "primary_field": "Research methods",
            "paper_deadline": due.isoformat(),
            "official_website": "https://example.org/icrr",
            "source_name": "Manual entry",
            "verification_status": "verified",
        },
    )
    assert conference_response.status_code == 201, conference_response.text
    conference = conference_response.json()
    assert conference["days_remaining"] == 5
    assert conference["deadline_state"] == "within_7_days"

    watched = client.post(
        "/api/v1/venues/watchlist",
        json={
            "entity_type": "conference",
            "entity_id": conference["id"],
            "note": "Primary submission target",
            "reminder_days": 7,
            "project_id": project["id"],
        },
    )
    assert watched.status_code == 201, watched.text
    assert watched.json()["project_name"] == project["name"]
    watch_id = watched.json()["id"]
    watch_updated = client.patch(
        f"/api/v1/venues/watchlist/{watch_id}",
        json={"note": "Priority target", "reminder_days": 14},
    )
    assert watch_updated.status_code == 200
    assert watch_updated.json()["note"] == "Priority target"
    assert watch_updated.json()["reminder_days"] == 14

    listed = client.get("/api/v1/venues/conferences").json()
    assert listed["total"] == 1
    assert listed["items"][0]["is_watched"] is True

    project_venues = client.get(f"/api/v1/venues/projects/{project['id']}")
    assert project_venues.status_code == 200
    assert project_venues.json()["items"][0]["entity_id"] == conference["id"]

    overview = client.get("/api/v1/venues/overview").json()
    assert overview["watched_conferences"] == 1
    assert overview["upcoming_30_days"] >= 1

    deadlines = client.get("/api/v1/venues/deadlines")
    assert deadlines.status_code == 200
    assert any(
        item["entity_id"] == conference["id"] for item in deadlines.json()["items"]
    )

    updated = client.patch(
        f"/api/v1/venues/conferences/{conference['id']}",
        json={"paper_deadline": (due + timedelta(days=1)).isoformat()},
    )
    assert updated.status_code == 200
    assert updated.json()["days_remaining"] == 6

    deleted = client.delete(f"/api/v1/venues/conferences/{conference['id']}")
    assert deleted.status_code == 204
    assert client.get("/api/v1/venues/conferences").json()["total"] == 0


def test_special_issue_requires_real_journal_and_has_no_fake_countdown(client) -> None:
    journal_response = client.post(
        "/api/v1/venues/journals",
        json={
            "journal_name": "Journal of Open Research Workflows",
            "abbreviation": "JORW",
            "issn": "1234-5678",
            "publisher": "Example Academic Press",
            "research_fields": ["Research methods"],
            "primary_field": "Research methods",
            "indexing": ["DOAJ"],
            "submission_policy": "continuous",
            "verification_status": "verified",
        },
    )
    assert journal_response.status_code == 201, journal_response.text
    journal = journal_response.json()
    journal_updated = client.patch(
        f"/api/v1/venues/journals/{journal['id']}",
        json={"abbreviation": "JORW-Updated", "publisher": "Updated Press"},
    )
    assert journal_updated.status_code == 200
    assert journal_updated.json()["abbreviation"] == "JORW-Updated"

    no_deadline = client.post(
        "/api/v1/venues/special-issues",
        json={
            "journal_id": journal["id"],
            "special_issue_name": "Open workflows for interdisciplinary teams",
            "research_fields": ["Research methods"],
            "source_name": "Manual entry",
            "verification_status": "pending",
        },
    )
    assert no_deadline.status_code == 201, no_deadline.text
    payload = no_deadline.json()
    assert payload["days_remaining"] is None
    assert payload["deadline_state"] == "unconfirmed"
    assert payload["journal_name"] == journal["journal_name"]
    issue_updated = client.patch(
        f"/api/v1/venues/special-issues/{payload['id']}",
        json={"submission_deadline": (date.today() + timedelta(days=2)).isoformat()},
    )
    assert issue_updated.status_code == 200
    assert issue_updated.json()["days_remaining"] == 2
    assert issue_updated.json()["deadline_state"] == "within_3_days"

    unknown_journal = client.post(
        "/api/v1/venues/special-issues",
        json={
            "journal_id": "missing-journal",
            "special_issue_name": "Invalid issue",
        },
    )
    assert unknown_journal.status_code == 404

    archived = client.delete(f"/api/v1/venues/journals/{journal['id']}")
    assert archived.status_code == 204
    assert client.get("/api/v1/venues/special-issues").json()["total"] == 0


def test_journal_multiple_evaluation_systems_history_and_filters(client) -> None:
    journal = client.post(
        "/api/v1/venues/journals",
        json={
            "journal_name": "Journal of Cross-Disciplinary Evaluation",
            "abbreviation": "JCDE",
            "issn": "1111-2222",
            "publisher": "Evaluation Press",
            "research_fields": ["Research methods"],
            "primary_field": "Research methods",
            "source_name": "Manual entry",
            "verification_status": "verified",
        },
    ).json()

    jcr = client.post(
        f"/api/v1/venues/journals/{journal['id']}/evaluations",
        json={
            "ranking_system": "jcr",
            "ranking_category": "Q1",
            "ranking_year": 2024,
            "subject_category": "Multidisciplinary",
            "source_name": "Example JCR release",
            "source_url": "https://example.org/jcr",
            "verification_status": "verified",
            "confidence": 1,
        },
    )
    assert jcr.status_code == 201, jcr.text
    cas = client.post(
        f"/api/v1/venues/journals/{journal['id']}/evaluations",
        json={
            "ranking_system": "cas",
            "ranking_category": "1区",
            "ranking_year": 2024,
            "subject_category": "Multidisciplinary",
            "source_name": "Example CAS release",
            "verification_status": "pending",
        },
    )
    assert cas.status_code == 201, cas.text

    listed = client.get("/api/v1/venues/journals?ranking_system=jcr")
    assert listed.status_code == 200
    assert listed.json()["total"] == 1
    evaluations = listed.json()["items"][0]["evaluations"]
    assert {item["ranking_system"] for item in evaluations} == {"jcr", "cas"}

    filtered_year = client.get(
        "/api/v1/venues/journals?ranking_system=jcr&ranking_year=2024"
    )
    assert filtered_year.json()["total"] == 1
    no_match = client.get("/api/v1/venues/journals?ranking_year=2023")
    assert no_match.json()["total"] == 0

    facets = client.get("/api/v1/venues/journals/facets").json()
    assert "jcr" in facets["ranking_systems"]
    assert "Q1" in facets["ranking_categories"]
    assert 2024 in facets["ranking_years"]

    updated = client.patch(
        f"/api/v1/venues/journal-evaluations/{jcr.json()['id']}",
        json={"ranking_category": "Q2", "verification_status": "verified"},
    )
    assert updated.status_code == 200
    assert updated.json()["ranking_category"] == "Q2"

    archived = client.delete(
        f"/api/v1/venues/journal-evaluations/{cas.json()['id']}"
    )
    assert archived.status_code == 204
    history = client.get(
        f"/api/v1/venues/journals/{journal['id']}/evaluations"
    ).json()["items"]
    assert [item["ranking_system"] for item in history] == ["jcr"]


def test_journal_evaluation_csv_import(client) -> None:
    journal = client.post(
        "/api/v1/venues/journals",
        json={
            "journal_name": "CSV Evaluation Journal",
            "abbreviation": "CEJ",
            "issn": "3333-4444",
            "verification_status": "verified",
        },
    ).json()
    csv_payload = (
        "journal_issn,ranking_system,ranking_category,ranking_year,"
        "subject_category,source_name,source_url,verification_status\n"
        f"{journal['issn']},ccf,A,2025,Computer Science,Example CCF,"
        "https://example.org/ccf,verified\n"
    )
    imported = client.post(
        "/api/v1/venues/import/csv?kind=journal_evaluations",
        files={"file": ("evaluations.csv", csv_payload, "text/csv")},
    )
    assert imported.status_code == 200, imported.text
    assert imported.json()["created"] == 1
    repeated = client.post(
        "/api/v1/venues/import/csv?kind=journal_evaluations",
        files={"file": ("evaluations.csv", csv_payload, "text/csv")},
    )
    assert repeated.json()["updated"] == 1
    history = client.get(
        f"/api/v1/venues/journals/{journal['id']}/evaluations"
    ).json()["items"]
    assert len(history) == 1
    assert history[0]["ranking_system"] == "ccf"
    assert history[0]["ranking_category"] == "A"
    assert history[0]["ranking_year"] == 2025


def test_crossref_enrichment_requires_issn(client) -> None:
    journal = client.post(
        "/api/v1/venues/journals",
        json={"journal_name": "Journal Without ISSN"},
    ).json()
    response = client.post(
        f"/api/v1/venues/journals/{journal['id']}/enrich/crossref"
    )
    assert response.status_code == 422
    assert response.json()["code"] == "JOURNAL_ISSN_REQUIRED"


def test_csv_import_and_unconfigured_external_refresh(client) -> None:
    csv_payload = (
        "short_name,full_name,acronym,research_fields,paper_deadline,source_url\n"
        "ORS 2027,Open Research Symposium,ORS,Research methods;Data science,2027-03-10,"
        "https://example.org/ors\n"
    )
    imported = client.post(
        "/api/v1/venues/import/csv?kind=conferences",
        files={"file": ("conferences.csv", csv_payload, "text/csv")},
    )
    assert imported.status_code == 200, imported.text
    assert imported.json()["created"] == 1

    repeated = client.post(
        "/api/v1/venues/import/csv?kind=conferences",
        files={"file": ("conferences.csv", csv_payload, "text/csv")},
    )
    assert repeated.status_code == 200
    assert repeated.json()["updated"] == 1
    assert client.get("/api/v1/venues/conferences").json()["total"] == 1

    sources = client.get("/api/v1/venues/sources").json()
    for source in sources:
        if source["adapter_key"] in {"ccfddl", "openalex"}:
            disabled = client.patch(
                f"/api/v1/venues/sources/{source['id']}",
                json={"enabled": False},
            )
            assert disabled.status_code == 200

    refresh = client.post("/api/v1/venues/refresh")
    assert refresh.status_code == 200
    assert refresh.json()["status"] == "not_configured"

    sources = client.get("/api/v1/venues/sources")
    assert sources.status_code == 200
    adapters = {source["adapter_key"] for source in sources.json()}
    assert {
        "manual",
        "csv",
        "ccfddl",
        "openalex",
        "publisher-unverified",
    }.issubset(adapters)
