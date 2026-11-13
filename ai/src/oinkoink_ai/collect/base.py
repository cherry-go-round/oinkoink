"""기관 어댑터 계약과 공통 수집 흐름(목록 → 상세 → 첨부 → S3).

기관마다 다른 일(목록·상세 받기, 첨부 바이트 받기, 라벨로 첨부 쓰임 정하기)은 어댑터
(`AgencyCollector`)가 하고, 형식 판정·문서 종류·S3 저장·수집상태·수집시도는 여기서 한다.
LH(279)가 첫 어댑터이고 SH·GH(295·296)를 같은 틀에 더한다.

수집상태(실패 정책 1.5 4.1): 상세 실패 → DETAIL_FAILED. 분석용 첨부가 하나라도 실패했거나
공고문을 하나도 받지 못하면 ATTACHMENT_MISSING(다음 배치가 다시 시도). 표시용 첨부의 실패는
수집상태를 바꾸지 않는다. 주택목록(HOUSE_LIST)을 못 받아도 공고는 처리한다. 영구히 없는 파일이면
그 공고가 배치 자리를 계속 차지하기 때문이다. 주택 없이 저장되고 수집시도에 실패가 남는다(285).
"""

from __future__ import annotations

import hashlib
import logging
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from datetime import UTC, date, datetime
from typing import Any, Protocol
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from oinkoink_ai.collect.attachments import (
    classify_document_kind,
    detect_file_format,
    find_label_mismatch,
    guess_file_format,
    is_html_response,
)
from oinkoink_ai.collect.models import (
    AttachmentRef,
    AttachmentUse,
    CollectedFile,
    CollectedNotice,
    CollectResult,
    ComplexInfo,
    ListedNotice,
    NoticeDetail,
    SourceResponseKind,
)
from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.schema.codes import (
    Agency,
    CollectAttemptResult,
    CollectStatus,
    CollectTarget,
    DocumentKind,
    FileFormat,
)
from oinkoink_ai.store.collect_store import CollectAttempt
from oinkoink_ai.store.object_store import ObjectStore, build_raw_key

logger = logging.getLogger(__name__)

_CONTENT_TYPES = {
    "pdf": "application/pdf",
    "jpg": "image/jpeg",
    "png": "image/png",
    "bmp": "image/bmp",
    "gif": "image/gif",
}


_SECRET_PARAMS = {"servicekey"}


def redact_url(url: str) -> str:
    """쿼리의 인증키(`serviceKey`)를 지운 URL. 기록·로그·예외에 쓴다."""
    parts = urlsplit(url)
    query = [(k, v) for k, v in parse_qsl(parts.query) if k.lower() not in _SECRET_PARAMS]
    return urlunsplit(parts._replace(query=urlencode(query)))


class AgencyCollector(Protocol):
    """기관 어댑터. 받기만 하고 해석·저장은 하지 않는다. 실패는 `ExternalServiceError`로 올린다."""

    agency: Agency
    list_url: str  # 수집시도 기록용(인증키 없는 주소)

    def fetch_notices(self, start: date, end: date) -> list[ListedNotice]: ...

    def fetch_detail(self, notice: ListedNotice) -> NoticeDetail: ...

    def fetch_attachment(self, ref: AttachmentRef) -> bytes: ...


def collect_notices(
    collector: AgencyCollector,
    store: ObjectStore,
    start: date,
    end: date,
    *,
    limit: int | None = None,
    skip: Callable[[ListedNotice], bool] | None = None,
    on_listed: Callable[[Sequence[ListedNotice]], None] | None = None,
    order: Callable[[Sequence[ListedNotice]], list[ListedNotice]] | None = None,
    now: Callable[[], datetime] = lambda: datetime.now(UTC),
) -> CollectResult:
    """기간 안 게시글을 모아 원본을 S3 `raw/`에 두고 결과를 돌려준다. DB에는 쓰지 않는다.

    공고 하나·첨부 하나가 실패해도 나머지는 계속한다. 목록부터 실패하면 공고 없이 수집시도만 남는다.
    `skip`이 참인 게시글(이미 저장한 공고, 294)은 상세·첨부를 받지 않는다. `limit`은 건너뛴 뒤
    센다. `on_listed`는 `skip` 전에 목록 전체를 한 번 받는다(같은 목록의 정정 글을 보려고, 367).
    `order`는 거른 뒤·`limit`으로 자르기 전에 처리 순서를 정한다(518).
    """
    attempts: list[CollectAttempt] = []
    try:
        listings = collector.fetch_notices(start, end)
    except ExternalServiceError as error:
        logger.warning("%s 목록 실패: %s", collector.agency, error)
        attempts.append(_attempt(collector, CollectTarget.LIST, None, collector.list_url, error))
        return CollectResult(notices=[], attempts=attempts)
    attempts.append(_attempt(collector, CollectTarget.LIST, None, collector.list_url))
    if on_listed is not None:
        on_listed(listings)
    flags = [skip(n) if skip is not None else False for n in listings]
    skipped = [n.source_notice_id for n, flag in zip(listings, flags, strict=True) if flag]
    listings = [n for n, flag in zip(listings, flags, strict=True) if not flag]
    if order is not None:
        listings = order(listings)
    if limit is not None:
        listings = listings[:limit]

    notices = [_collect_notice(collector, store, listed, attempts, now) for listed in listings]
    logger.info(
        "%s 수집 %d건 (첨부 누락 %d, 상세 실패 %d)",
        collector.agency,
        len(notices),
        sum(n.collect_status is CollectStatus.ATTACHMENT_MISSING for n in notices),
        sum(n.collect_status is CollectStatus.DETAIL_FAILED for n in notices),
    )
    return CollectResult(notices=notices, attempts=attempts, skipped_notice_ids=skipped)


def _collect_notice(
    collector: AgencyCollector,
    store: ObjectStore,
    listed: ListedNotice,
    attempts: list[CollectAttempt],
    now: Callable[[], datetime],
) -> CollectedNotice:
    collected_at = now()
    try:
        detail = collector.fetch_detail(listed)
    except ExternalServiceError as error:
        logger.warning("%s %s 상세 실패: %s", listed.agency, listed.source_notice_id, error)
        attempts.append(_attempt(collector, CollectTarget.DETAIL, listed, listed.post_url, error))
        return _notice(listed, collected_at, CollectStatus.DETAIL_FAILED, [])
    attempts.append(_attempt(collector, CollectTarget.DETAIL, listed, listed.post_url))
    return _collect_files(collector, store, listed, detail, attempts, collected_at)


@dataclass(frozen=True)
class RecheckOutcome:
    """저장한 게시글을 다시 본 결과(366). `changed`면 첨부 주소 목록이 저장 때와 다르다."""

    failed: bool = False
    changed: bool = False
    changed_labels: tuple[str, ...] = ()  # 저장 때 없던 주소의 첨부 이름
    notice: CollectedNotice | None = None  # 바뀌었고 `download`였으면 첨부까지 받은 공고


def recheck_notice(
    collector: AgencyCollector,
    store: ObjectStore,
    listed: ListedNotice,
    known_urls: frozenset[str],
    attempts: list[CollectAttempt],
    *,
    download: bool,
    now: Callable[[], datetime] = lambda: datetime.now(UTC),
) -> RecheckOutcome:
    """저장한 게시글의 상세만 다시 받아 첨부 주소(GH는 `v=` 갱신 시각 포함)를 비교한다.

    `known_urls`는 저장한 버전의 문서 행과 성공한 첨부 수집시도 주소다(548). 같으면 첨부를 받지
    않는다. 다르고 `download`면 첨부까지 받아 `notice`로 돌려준다.
    """
    collected_at = now()
    try:
        detail = collector.fetch_detail(listed)
    except ExternalServiceError as error:
        logger.warning(
            "%s %s 다시 보기 상세 실패: %s", listed.agency, listed.source_notice_id, error
        )
        attempts.append(_attempt(collector, CollectTarget.DETAIL, listed, listed.post_url, error))
        return RecheckOutcome(failed=True)
    attempts.append(_attempt(collector, CollectTarget.DETAIL, listed, listed.post_url))
    # 저장한 주소(문서 행·수집시도)는 `redact_url`을 거쳐 쿼리가 다시 인코딩돼 있다(548)
    current = {redact_url(ref.source_url): ref.source_label for ref in detail.attachments}
    if set(current) == known_urls:
        return RecheckOutcome()
    added = tuple(label for url, label in current.items() if url not in known_urls)
    if not download:
        return RecheckOutcome(changed=True, changed_labels=added)
    notice = _collect_files(collector, store, listed, detail, attempts, collected_at)
    return RecheckOutcome(changed=True, changed_labels=added, notice=notice)


def _collect_files(
    collector: AgencyCollector,
    store: ObjectStore,
    listed: ListedNotice,
    detail: NoticeDetail,
    attempts: list[CollectAttempt],
    collected_at: datetime,
) -> CollectedNotice:
    files: list[CollectedFile] = []
    fallbacks: list[AttachmentRef] = []
    for ref in detail.attachments:
        if ref.use is AttachmentUse.LINK_ONLY:
            files.append(_link_only_file(ref))
        elif ref.use is AttachmentUse.NOTICE_FALLBACK:
            fallbacks.append(ref)
        else:
            files.append(_download_file(collector, store, listed, ref, attempts))
    # 공고문 PDF를 못 받았을 때만 공고문 HWP·HWPX를 받는다
    has_notice_pdf = any(
        f.document_kind is DocumentKind.NOTICE and f.file_format is FileFormat.PDF for f in files
    )
    for ref in fallbacks:
        if has_notice_pdf:
            files.append(_link_only_file(ref))
        else:
            files.append(_download_file(collector, store, listed, ref, attempts))

    return _notice(
        listed,
        collected_at,
        _decide_collect_status(files),
        files,
        detail.complexes,
        detail.source_responses,
    )


def _download_file(
    collector: AgencyCollector,
    store: ObjectStore,
    listed: ListedNotice,
    ref: AttachmentRef,
    attempts: list[CollectAttempt],
) -> CollectedFile:
    display = ref.use is AttachmentUse.DISPLAY
    try:
        content = collector.fetch_attachment(ref)
        reason = _find_bad_content(content, display)
    except ExternalServiceError as error:
        reason = str(error)
    if reason is not None:
        logger.warning(
            "%s %s 첨부 실패 (%s): %s",
            listed.agency,
            listed.source_notice_id,
            ref.source_label,
            reason,
        )
        attempts.append(
            _attempt(collector, CollectTarget.ATTACHMENT, listed, ref.source_url, reason)
        )
        kind = (
            DocumentKind.OTHER
            if display
            else classify_document_kind(
                ref.category_label, ref.source_label, guess_file_format(ref.source_label)
            )
        )
        return _file(ref, kind, failure_reason=reason)

    detected = detect_file_format(content)
    kind = (
        DocumentKind.OTHER
        if display
        else classify_document_kind(ref.category_label, ref.source_label, detected.file_format)
    )
    content_hash = hashlib.sha256(content).hexdigest()
    key = build_raw_key(content_hash, detected.extension)
    if not store.has_object(key):
        content_type = _CONTENT_TYPES.get(detected.extension, "application/octet-stream")
        store.save_object(key, content, content_type)

    mismatch = (
        None
        if display
        else find_label_mismatch(ref.category_label, ref.source_label, detected.file_format)
    )
    attempts.append(
        CollectAttempt(
            agency=collector.agency,
            target=CollectTarget.ATTACHMENT,
            result=CollectAttemptResult.LABEL_MISMATCH
            if mismatch
            else CollectAttemptResult.SUCCESS,
            source_notice_id=listed.source_notice_id,
            source_url=redact_url(ref.source_url),
            reason=mismatch,
        )
    )
    return _file(
        ref,
        kind,
        file_format=detected.file_format,
        extension=detected.extension,
        content_hash=content_hash,
        s3_key=key,
        size=len(content),
    )


def _find_bad_content(content: bytes, display: bool) -> str | None:
    if not content:
        return "빈 파일"
    if is_html_response(content):
        return "파일 대신 HTML 응답"
    if display and not detect_file_format(content).is_image:
        return "이미지가 아님"
    return None


def _decide_collect_status(files: list[CollectedFile]) -> CollectStatus:
    analyzed = [f for f in files if f.use in (AttachmentUse.ANALYZE, AttachmentUse.NOTICE_FALLBACK)]
    if any(
        f.failure_reason is not None and f.document_kind is not DocumentKind.HOUSE_LIST
        for f in analyzed
    ):
        return CollectStatus.ATTACHMENT_MISSING
    if not any(f.document_kind is DocumentKind.NOTICE and f.is_downloaded for f in analyzed):
        return CollectStatus.ATTACHMENT_MISSING
    return CollectStatus.COMPLETE


def _link_only_file(ref: AttachmentRef) -> CollectedFile:
    kind = (
        classify_document_kind(
            ref.category_label, ref.source_label, guess_file_format(ref.source_label)
        )
        if ref.use is AttachmentUse.NOTICE_FALLBACK
        else DocumentKind.OTHER
    )
    return _file(ref, kind)


def _file(ref: AttachmentRef, kind: DocumentKind, **values: object) -> CollectedFile:
    return CollectedFile(
        source_label=ref.source_label,
        category_label=ref.category_label,
        source_url=redact_url(ref.source_url),
        use=ref.use,
        document_kind=kind,
        complex_name=ref.complex_name,
        **values,  # type: ignore[arg-type]
    )


def _notice(
    listed: ListedNotice,
    collected_at: datetime,
    status: CollectStatus,
    files: list[CollectedFile],
    complexes: Sequence[ComplexInfo] = (),
    source_responses: Mapping[SourceResponseKind, list[dict[str, Any]]] | None = None,
) -> CollectedNotice:
    return CollectedNotice(
        agency=listed.agency,
        source_notice_id=listed.source_notice_id,
        title=listed.title,
        post_url=listed.post_url,
        posted_on=listed.posted_on,
        collected_at=collected_at,
        collect_status=status,
        files=files,
        listing=listed.listing,
        complexes=list(complexes),
        source_responses=dict(source_responses or {}),
    )


def _attempt(
    collector: AgencyCollector,
    target: CollectTarget,
    listed: ListedNotice | None,
    url: str | None,
    failure: ExternalServiceError | str | None = None,
) -> CollectAttempt:
    return CollectAttempt(
        agency=collector.agency,
        target=target,
        result=CollectAttemptResult.SUCCESS if failure is None else CollectAttemptResult.FAILED,
        source_notice_id=listed.source_notice_id if listed else None,
        source_url=redact_url(url) if url else None,
        reason=None if failure is None else str(failure),
    )
