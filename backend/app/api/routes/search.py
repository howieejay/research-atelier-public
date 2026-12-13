from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.dashboard import SearchResponse
from app.services.search import search_all


router = APIRouter()


@router.get("", response_model=SearchResponse)
def search_index(
    q: str = Query(min_length=1, max_length=200),
    limit: int = Query(default=20, ge=1, le=50),
    db: Session = Depends(get_db),
) -> SearchResponse:
    return SearchResponse(items=search_all(db, q, limit))

