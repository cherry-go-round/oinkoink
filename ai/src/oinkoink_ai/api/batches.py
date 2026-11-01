"""배치 트리거 API(294). backend 스케줄러가 내부망에서만 부른다.

- `POST /internal/batches`: 배치 행(`batch_job`)만 넣고 바로 답한다. 실제 수집·처리는 계속 떠 있는
  ai-worker가 대기 배치를 가져가 한다(worker/README "실행 위치·시각").
- 같은 `slot_key`가 다시 오면 새로 넣지 않고 기존 배치를 200으로 돌려준다(트리거 두 번에도 한 번).
- 다른 배치가 대기·실행 중이면 409로 받지 않는다(실패 정책 5절). backend는 다음 시각에 다시 부른다.
- DB 접속 실패는 503. 접속 정보·예외 메시지는 로그에 남기지 않는다.
"""

from __future__ import annotations

import logging
from collections.abc import Iterator
from datetime import datetime
from typing import Annotated

import psycopg
from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field

from oinkoink_ai.core.config import Settings, get_settings
from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.store.db import open_connection
from oinkoink_ai.store.jobs import (
    BatchJobBusyError,
    BatchJobKind,
    BatchJobStatus,
    create_batch_job_if_idle,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/internal/batches", tags=["batches"])


class BatchTrigger(BaseModel):
    kind: BatchJobKind
    # 같은 배치를 가르는 키. backend가 정한다(예: "DAILY:2026-11-01")
    slot_key: str = Field(min_length=1, max_length=128, pattern=r"\S")


class BatchJobView(BaseModel):
    batch_job_id: int
    kind: BatchJobKind
    slot_key: str
    status: BatchJobStatus
    requested_at: datetime
    created: bool


def get_batch_connection(
    settings: Annotated[Settings, Depends(get_settings)],
) -> Iterator[psycopg.Connection]:
    """요청 하나에 연결 하나. 끝나면 커밋하고 닫는다."""
    try:
        with open_connection(settings) as conn:
            yield conn
    except ExternalServiceError as error:
        logger.error("배치 접수 DB 연결 실패 (%s)", type(error).__name__)
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "DB 연결 실패") from None


@router.post(
    "",
    response_model=BatchJobView,
    status_code=status.HTTP_202_ACCEPTED,
    responses={200: {"model": BatchJobView}, 409: {}, 503: {}},
)
def create_batch(
    trigger: BatchTrigger,
    response: Response,
    conn: Annotated[psycopg.Connection, Depends(get_batch_connection)],
) -> BatchJobView:
    try:
        request = create_batch_job_if_idle(conn, trigger.kind, trigger.slot_key)
    except BatchJobBusyError as error:
        logger.info("배치 접수 거절: 배치 %d 진행 중", error.active.batch_job_id)
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            {"batch_job_id": error.active.batch_job_id, "status": str(error.active.status)},
        ) from None
    job = request.job
    if not request.created:
        response.status_code = status.HTTP_200_OK
    logger.info("배치 %d(%s) 접수 created=%s", job.batch_job_id, job.kind, request.created)
    return BatchJobView(
        batch_job_id=job.batch_job_id,
        kind=job.kind,
        slot_key=job.slot_key,
        status=job.status,
        requested_at=job.requested_at,
        created=request.created,
    )
