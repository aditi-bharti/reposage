from datetime import datetime, timezone

from sqlalchemy import Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


def now():
    return datetime.now(timezone.utc)


class Repository(Base):
    __tablename__ = "repositories"

    id: Mapped[int] = mapped_column(primary_key=True)
    url: Mapped[str] = mapped_column(unique=True)
    name: Mapped[str]
    status: Mapped[str] = mapped_column(default="queued")
    error: Mapped[str | None] = mapped_column(default=None)
    created_at: Mapped[datetime] = mapped_column(default=now)


class SourceFile(Base):
    __tablename__ = "source_files"

    id: Mapped[int] = mapped_column(primary_key=True)
    repo_id: Mapped[int] = mapped_column(index=True)
    path: Mapped[str]
    language: Mapped[str]
    lines: Mapped[int]
    is_test: Mapped[bool]


class Chunk(Base):
    __tablename__ = "chunks"

    id: Mapped[int] = mapped_column(primary_key=True)
    repo_id: Mapped[int] = mapped_column(index=True)
    file_path: Mapped[str]
    language: Mapped[str]
    name: Mapped[str]
    kind: Mapped[str]
    parent: Mapped[str | None]
    start_line: Mapped[int]
    end_line: Mapped[int]
    code: Mapped[str] = mapped_column(Text)
    embed_text: Mapped[str] = mapped_column(Text)


class FileEdge(Base):
    """One arrow of the dependency graph: the source file uses the target file."""

    __tablename__ = "file_edges"

    id: Mapped[int] = mapped_column(primary_key=True)
    repo_id: Mapped[int] = mapped_column(index=True)
    source: Mapped[str]
    target: Mapped[str]
    kind: Mapped[str]


class RiskResult(Base):
    __tablename__ = "risk_results"

    id: Mapped[int] = mapped_column(primary_key=True)
    repo_id: Mapped[int] = mapped_column(unique=True, index=True)
    status: Mapped[str] = mapped_column(default="running")
    error: Mapped[str | None] = mapped_column(default=None)
    data: Mapped[str | None] = mapped_column(Text, default=None)
    updated_at: Mapped[datetime] = mapped_column(default=now)


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id: Mapped[int] = mapped_column(primary_key=True)
    repo_id: Mapped[int] = mapped_column(index=True)
    question: Mapped[str] = mapped_column(Text)
    answer: Mapped[str] = mapped_column(Text)
    sources: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(default=now)

class RiskHistory(Base):
    __tablename__ = "risk_history"

    id: Mapped[int] = mapped_column(primary_key=True)
    repo_id: Mapped[int] = mapped_column(index=True)
    commit: Mapped[str]
    average: Mapped[float]
    flagged: Mapped[int]
    created_at: Mapped[datetime] = mapped_column(default=now)