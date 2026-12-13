from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.demo import DemoDataCreate, DemoDataResponse, DemoDataStatus
from app.services.demo import clear_demo_data, create_demo_data, get_demo_status


router = APIRouter()


@router.get("", response_model=DemoDataStatus)
def demo_index(db: Session = Depends(get_db)) -> DemoDataStatus:
    return get_demo_status(db)


@router.post(
    "",
    response_model=DemoDataResponse,
    status_code=status.HTTP_201_CREATED,
)
def demo_create(
    payload: DemoDataCreate,
    db: Session = Depends(get_db),
) -> DemoDataResponse:
    return create_demo_data(db, payload)


@router.post(
    "/bootstrap",
    response_model=DemoDataResponse,
    status_code=status.HTTP_201_CREATED,
)
def demo_bootstrap(
    payload: DemoDataCreate,
    db: Session = Depends(get_db),
) -> DemoDataResponse:
    return create_demo_data(db, payload, bootstrap=True)


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
def demo_clear(db: Session = Depends(get_db)) -> Response:
    clear_demo_data(db)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
