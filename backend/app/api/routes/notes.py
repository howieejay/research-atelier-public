from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import Note


router = APIRouter()
NOTE_DATE = func.coalesce(Note.note_date, func.date(Note.created_at, "localtime"))


class NoteWrite(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    title: str = Field(default="", max_length=240)
    content: str = Field(max_length=50000)
    note_date: date
    research_field: str | None = Field(default=None, max_length=120)

    @model_validator(mode="after")
    def require_title_or_content(self) -> "NoteWrite":
        if not (self.title or self.content):
            raise ValueError("A note needs a title or content")
        return self


class NoteResponse(BaseModel):
    id: str
    title: str
    content: str
    note_date: date
    research_field: str | None
    created_at: datetime
    updated_at: datetime


class NoteList(BaseModel):
    items: list[NoteResponse]
    total: int


def note_response(note: Note) -> NoteResponse:
    return NoteResponse(
        id=note.id,
        title=note.title,
        content=note.content,
        note_date=note.note_date or note.created_at.astimezone().date(),
        research_field=note.research_field,
        created_at=note.created_at,
        updated_at=note.updated_at,
    )


def get_note(db: Session, note_id: str) -> Note:
    note = db.get(Note, note_id)
    if note is None or note.archived_at is not None:
        raise HTTPException(status_code=404, detail="Note not found")
    return note


@router.get("", response_model=NoteList)
def list_notes(
    q: str = Query(default="", max_length=200),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> NoteList:
    filters = [Note.archived_at.is_(None)]
    if term := q.strip():
        filters.append(or_(
            Note.title.icontains(term, autoescape=True),
            Note.content.icontains(term, autoescape=True),
            Note.research_field.icontains(term, autoescape=True),
        ))
    rows = db.scalars(
        select(Note).where(*filters).order_by(NOTE_DATE.desc(), Note.updated_at.desc(), Note.id)
        .limit(limit).offset(offset)
    )
    return NoteList(
        items=[note_response(row) for row in rows],
        total=db.scalar(select(func.count(Note.id)).where(*filters)) or 0,
    )


@router.post("", response_model=NoteResponse, status_code=201)
def create_note(payload: NoteWrite, db: Session = Depends(get_db)) -> NoteResponse:
    note = Note(**payload.model_dump())
    db.add(note)
    db.commit()
    return note_response(note)


@router.get("/{note_id}", response_model=NoteResponse)
def read_note(note_id: str, db: Session = Depends(get_db)) -> NoteResponse:
    return note_response(get_note(db, note_id))


@router.patch("/{note_id}", response_model=NoteResponse)
def update_note(note_id: str, payload: NoteWrite, db: Session = Depends(get_db)) -> NoteResponse:
    note = get_note(db, note_id)
    for key, value in payload.model_dump().items():
        setattr(note, key, value)
    db.commit()
    return note_response(note)


@router.delete("/{note_id}", status_code=204)
def delete_note(note_id: str, db: Session = Depends(get_db)) -> Response:
    note = get_note(db, note_id)
    note.archived_at = datetime.now(timezone.utc)
    db.commit()
    return Response(status_code=204)
