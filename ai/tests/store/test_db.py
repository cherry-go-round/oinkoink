"""PostgreSQL 접속 문자열(`store/db.py`)."""

from psycopg.conninfo import conninfo_to_dict

from oinkoink_ai.core.config import Settings
from oinkoink_ai.store.db import build_conninfo


def test_conninfo_has_connect_timeout() -> None:
    """상한이 없으면 psycopg 기본 130초를 주소마다 기다린다(450)."""
    conninfo = build_conninfo(Settings(postgres_password="test-only-password"))

    assert conninfo_to_dict(conninfo)["connect_timeout"] == "2"


def test_connect_timeout_can_be_changed() -> None:
    settings = Settings(postgres_password="test-only-password", postgres_connect_timeout_seconds=7)

    assert conninfo_to_dict(build_conninfo(settings))["connect_timeout"] == "7"
