import csv
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.base import utc_now
from app.models import Journal


IEEE_PUBLISHER = "IEEE"
IEEE_SOURCE = "ieee"
IEEE_PUBLISHER_NAME = "institute of electrical and electronics engineers"
IEEE_TITLE_LIST = "https://open.ieee.org/wp-content/uploads/IEEE-Title-List-September-2026.pdf"
CATALOG = Path(__file__).resolve().parents[1] / "data" / "ieee-journals-2026-09.csv"


def journal_issn_keys(*values: str | None) -> set[str]:
    return {value.replace("-", "").strip().upper() for value in values if value}


def seed_ieee_journals(db: Session) -> int:
    """Add missing titles, including when the workspace already has a journal catalog."""
    if not CATALOG.is_file():
        return 0

    title_keys = set()
    issn_keys = set()
    external_ids = set()
    for name, issn, eissn, external_id in db.execute(
        select(Journal.journal_name, Journal.issn, Journal.eissn, Journal.external_id)
    ):
        title_keys.add(name.strip().casefold())
        issn_keys.update(journal_issn_keys(issn, eissn))
        external_ids.add(external_id)

    created = 0
    with CATALOG.open(encoding="utf-8", newline="") as catalog:
        for row in csv.DictReader(catalog):
            name = row["journal_name"]
            name_key = name.casefold()
            ids = journal_issn_keys(row["issn"], row["eissn"])
            official_website = row["official_website"]
            external_id = f"ieee:{official_website.rsplit('=', maxsplit=1)[-1]}"
            if name_key in title_keys or ids & issn_keys or external_id in external_ids:
                continue
            db.add(
                Journal(
                    journal_name=name,
                    abbreviation=row["abbreviation"],
                    issn=row["issn"] or None,
                    eissn=row["eissn"] or None,
                    publisher=IEEE_PUBLISHER,
                    official_website=official_website,
                    external_source=IEEE_SOURCE,
                    external_id=external_id,
                    submission_policy="metadata_only",
                    source_name="IEEE Title List (September 2026)",
                    source_url=IEEE_TITLE_LIST,
                    verified_at=utc_now(),
                    verification_status="verified",
                )
            )
            title_keys.add(name_key)
            issn_keys.update(ids)
            external_ids.add(external_id)
            created += 1
    if created:
        db.commit()
    return created
