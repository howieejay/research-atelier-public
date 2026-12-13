from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import OperationLog
from app.schemas.settings import OperationLogResponse


router = APIRouter()


@router.get("", response_model=list[OperationLogResponse])
def operation_logs_index(
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
) -> list[OperationLogResponse]:
    rows = db.scalars(
        select(OperationLog).order_by(OperationLog.created_at.desc()).limit(limit)
    ).all()
    return [OperationLogResponse.model_validate(row) for row in rows]
