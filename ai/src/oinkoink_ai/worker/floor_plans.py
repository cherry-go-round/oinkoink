"""공고 평면도 채우기(623). 배치가 공고를 저장한 뒤, `fill-floor-plans`가 이미 저장한 공고에 부른다.

공고 버전의 기관·공고 화면 주소·단지·모집단위를 DB에서 읽고(`find_floor_plan_target`), 출처 순서대로
평면도를 찾아(`FloorPlanFinder`) 이미지를 S3 `raw/{hash}.{ext}`에 받은 뒤 문서 행을 더한다.
문서 행은 `document_kind=OTHER`, `source_category_label="평면도"`, `house_type`(주택형 원값)이다.
이미지를 받지 못한 장은 주소만 남긴다(화면은 원문 링크로 보낸다).

이미 평면도 행이 있는 버전은 다시 찾지 않는다. `refresh`(628)면 다시 찾아, 같은 원문 이미지
주소의 행은 단지 이름·주택형을 고치고 받지 못했던 이미지를 받아 채운다. 없던 행은 더한다.
더하거나 고친 행이 있으면 LH 공고는 주택형 키(`house_type_key`, 799)도 채운다.
외부 사이트 오류는 건수로만 남기고 올리지 않는다. 규칙 저장과는 따로 커밋한다.
"""

from __future__ import annotations

import hashlib
import logging
from collections import Counter
from collections.abc import Callable
from contextlib import AbstractContextManager
from datetime import datetime
from zoneinfo import ZoneInfo

import psycopg

from oinkoink_ai.collect.attachments import detect_file_format, is_html_response
from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.floor_plan.client import FloorPlanClient
from oinkoink_ai.floor_plan.finder import FloorPlanFinder
from oinkoink_ai.floor_plan.models import FloorPlanRef
from oinkoink_ai.schema.codes import DocumentKind, FileFormat
from oinkoink_ai.schema.models import Document
from oinkoink_ai.store.complex_links import save_floor_plan_keys
from oinkoink_ai.store.floor_plan_store import (
    FLOOR_PLAN_LABEL,
    StoredFloorPlan,
    count_floor_plan_documents,
    find_floor_plan_target,
    list_floor_plan_documents,
    update_floor_plan_document,
)
from oinkoink_ai.store.notice_store import add_notice_documents
from oinkoink_ai.store.object_store import ObjectStore, build_raw_key

logger = logging.getLogger(__name__)

KST = ZoneInfo("Asia/Seoul")
_CONTENT_TYPES = {
    "jpg": "image/jpeg",
    "png": "image/png",
    "bmp": "image/bmp",
    "gif": "image/gif",
}

type OpenConnection = Callable[[], AbstractContextManager[psycopg.Connection]]


def update_notice_floor_plans(
    connect: OpenConnection,
    store: ObjectStore,
    client: FloorPlanClient,
    finder: FloorPlanFinder,
    notice_version_id: str,
    *,
    refresh: bool = False,
    now: Callable[[], datetime] = lambda: datetime.now(KST),
) -> Counter[str]:
    """공고 버전 하나의 평면도를 찾아 문서 행을 더한다. 건수를 돌려준다.

    건수: `added`(더한 행), `updated`(다시 채우기로 고친 행), `downloaded`·`download_failed`
    (이미지), `complexes`·`complexes_matched`(단지 출처로 찾아 본·찾은 단지), `errors`(실패한
    출처 요청), `skipped`(이미 있음·대상 없음), `keyed`(주택형 키가 있는 평면도).
    """
    counts: Counter[str] = Counter()
    with connect() as conn:
        stored = list_floor_plan_documents(conn, notice_version_id) if refresh else {}
        if not refresh and count_floor_plan_documents(conn, notice_version_id) > 0:
            counts["skipped"] += 1
            return counts
        target = find_floor_plan_target(conn, notice_version_id)
    if target is None:
        counts["skipped"] += 1
        return counts
    search = finder.fetch_floor_plans(target)
    counts["complexes"] += search.complexes
    counts["complexes_matched"] += search.complexes_matched
    counts["errors"] += search.errors
    collected_at = now()
    documents = []
    for ref in search.refs:
        known = stored.get(ref.image_url)
        if known is None:
            documents.append(
                _build_document(ref, notice_version_id, store, client, counts, collected_at)
            )
        else:
            _refresh_document(ref, known, notice_version_id, connect, store, client, counts)
    if documents:
        with connect() as conn:
            counts["added"] += add_notice_documents(conn, notice_version_id, documents)
    if counts["added"] or counts["updated"]:
        _save_keys(connect, notice_version_id, counts)
    logger.info(
        "%s 평면도 %d장 더함·%d장 고침(받기 %d·실패 %d, 단지 %d/%d)",
        notice_version_id,
        counts["added"],
        counts["updated"],
        counts["downloaded"],
        counts["download_failed"],
        counts["complexes_matched"],
        counts["complexes"],
    )
    return counts


def _save_keys(connect: OpenConnection, notice_version_id: str, counts: Counter[str]) -> None:
    """평면도 주택형 키를 채운다(799). 키는 부가 정보라 실패해도 더한 평면도는 그대로다."""
    try:
        with connect() as conn:
            summary = save_floor_plan_keys(conn, notice_version_id)
    except Exception as error:
        logger.exception("%s 평면도 주택형 키 실패 (%s)", notice_version_id, type(error).__name__)
        return
    if summary is not None:
        counts["keyed"] += summary.floor_plans["KEYED"]


def _refresh_document(
    ref: FloorPlanRef,
    known: StoredFloorPlan,
    notice_version_id: str,
    connect: OpenConnection,
    store: ObjectStore,
    client: FloorPlanClient,
    counts: Counter[str],
) -> None:
    """이미 있는 행의 단지 이름·주택형을 고치고, 받지 못했던 이미지면 받아 채운다."""
    s3_key = content_hash = None
    if not known.has_file:
        s3_key, content_hash = _download(ref, notice_version_id, store, client, counts)
    payload = {"house_type": ref.house_type, "complex_name": ref.complex_name}
    with connect() as conn:
        update_floor_plan_document(
            conn, known.row_id, payload, s3_key=s3_key, content_hash=content_hash
        )
    counts["updated"] += 1


def _build_document(
    ref: FloorPlanRef,
    notice_version_id: str,
    store: ObjectStore,
    client: FloorPlanClient,
    counts: Counter[str],
    collected_at: datetime,
) -> Document:
    s3_key, content_hash = _download(ref, notice_version_id, store, client, counts)
    if content_hash is not None:
        document_id = f"DOC-{content_hash[:16]}"
    else:
        document_id = f"DOC-URL-{hashlib.sha256(ref.image_url.encode()).hexdigest()[:12]}"
    return Document(
        document_id=document_id,
        notice_version_id=notice_version_id,
        document_kind=DocumentKind.OTHER,
        file_format=FileFormat.OTHER,
        source_label=ref.file_name or FLOOR_PLAN_LABEL,
        source_category_label=FLOOR_PLAN_LABEL,
        source_url=ref.image_url,
        s3_key=s3_key,
        content_hash=content_hash,
        house_type=ref.house_type,
        complex_name=ref.complex_name,
        collected_at=collected_at,
    )


def _download(
    ref: FloorPlanRef,
    notice_version_id: str,
    store: ObjectStore,
    client: FloorPlanClient,
    counts: Counter[str],
) -> tuple[str | None, str | None]:
    """이미지를 받아 S3에 두고 (S3 키, 해시)를 돌려준다. 받지 못하면 (None, None)."""
    try:
        content = client.fetch_bytes(ref.image_url)
        reason = _find_bad_image(content)
    except ExternalServiceError as error:
        reason = str(error)
    if reason is not None:
        counts["download_failed"] += 1
        logger.warning("%s 평면도 받기 실패 (%s): %s", notice_version_id, ref.file_name, reason)
        return None, None
    detected = detect_file_format(content)
    content_hash = hashlib.sha256(content).hexdigest()
    s3_key = build_raw_key(content_hash, detected.extension)
    if not store.has_object(s3_key):
        store.save_object(s3_key, content, _CONTENT_TYPES[detected.extension])
    counts["downloaded"] += 1
    return s3_key, content_hash


def _find_bad_image(content: bytes) -> str | None:
    if not content:
        return "빈 파일"
    if is_html_response(content):
        return "이미지 대신 HTML 응답"
    detected = detect_file_format(content)
    if not detected.is_image or detected.extension not in _CONTENT_TYPES:
        return "이미지가 아님"
    return None
