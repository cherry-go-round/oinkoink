"""PostgreSQL 연결. 테이블은 backend Flyway 마이그레이션(housing 스키마)이 만든다.

ORM 없이 psycopg로 SQL을 직접 쓴다. 저장 함수는 연결을 받기만 하고 트랜잭션 범위는 부르는 쪽이
정한다(공고 버전 1차수 = 트랜잭션 1개, notice_store).
"""

from collections.abc import Iterator
from contextlib import contextmanager

import psycopg
from psycopg.conninfo import make_conninfo
from psycopg.rows import dict_row

from oinkoink_ai.core.config import Settings, require_secret
from oinkoink_ai.core.errors import ExternalServiceError

SERVICE = "postgres"
SCHEMA = "housing"


def build_conninfo(settings: Settings) -> str:
    """`POSTGRES_*`로 접속 문자열을 만든다. 비밀번호가 비어 있으면 `ConfigError`."""
    return make_conninfo(
        host=settings.postgres_host,
        port=settings.postgres_port,
        dbname=settings.postgres_db,
        user=settings.postgres_user,
        password=require_secret(settings.postgres_password, "POSTGRES_PASSWORD"),
        connect_timeout=settings.postgres_connect_timeout_seconds,
        # 테이블 이름에 스키마를 붙이지 않아도 housing을 먼저 찾는다
        options=f"-c search_path={SCHEMA},public",
    )


@contextmanager
def open_connection(settings: Settings) -> Iterator[psycopg.Connection]:
    """연결 하나를 열고, 블록이 끝나면 커밋(예외면 롤백)하고 닫는다. 행은 dict로 받는다.

    접속 실패는 다음 배치에서 다시 해 볼 만한 `ExternalServiceError`다.
    """
    try:
        conn = psycopg.connect(build_conninfo(settings), row_factory=dict_row)
    except psycopg.OperationalError as e:
        raise ExternalServiceError(SERVICE, "연결 실패", status_code=None, retryable=True) from e
    with conn:
        yield conn
