from datetime import date, datetime

from sqlalchemy import Boolean, Date, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import RecordMixin, UTCDateTime


DEFAULT_PROJECT_COLOR = "#A8CBAF"


class Project(RecordMixin):
    __tablename__ = "projects"

    name: Mapped[str] = mapped_column(String(160), index=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    category: Mapped[str | None] = mapped_column(String(80), nullable=True)
    status: Mapped[str] = mapped_column(
        String(24),
        default="planning",
        index=True,
        nullable=False,
    )
    start_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    deadline: Mapped[date | None] = mapped_column(Date, index=True, nullable=True)
    color: Mapped[str] = mapped_column(String(7), default=DEFAULT_PROJECT_COLOR, nullable=False)
    progress: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    archive_previous_status: Mapped[str | None] = mapped_column(String(24), nullable=True)
    deleted_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), index=True, nullable=True)

    tasks = relationship("Task", back_populates="project")

