"""0단계 걸러내기: 이 공고를 판정해도 되나(설계 3절 0단계, D17).

① 판정을 연 상품이 아니면 NOT_SUPPORTED ② 그 버전에 공개된 규칙이 없으면 NOT_READY ③ 모르는
스키마 버전이면 에러가 아니라 status JUDGED에 경로마다 NEEDS_REVIEW(UNSUPPORTED)를 낸다
(스키마 4.7, SYS-08).
예상하지 못한 계산 중 예외만 API 층이 ERROR로 바꾼다.
"""

from __future__ import annotations

from oinkoink_ai.judgment.bundle import NoticeBundle
from oinkoink_ai.judgment.contract import (
    DetailRequest,
    DetailResponse,
    Identification,
    Judged,
    NoticeResult,
    Track,
)
from oinkoink_ai.schema import SCHEMA_VERSION


def find_gate_response(
    bundle: NoticeBundle, request: DetailRequest, engine_version: str
) -> DetailResponse | None:
    """걸러낼 공고면 그 응답, 계산을 이어 가도 되면 None."""
    if not bundle.judgment_enabled:
        return DetailResponse(status="NOT_SUPPORTED")
    if not bundle.has_published_revision:
        return DetailResponse(status="NOT_READY")
    if bundle.head.schema_version != SCHEMA_VERSION:
        return _build_unsupported_schema_response(bundle, request, engine_version)
    return None


def _build_unsupported_schema_response(
    bundle: NoticeBundle, request: DetailRequest, engine_version: str
) -> DetailResponse:
    """조건을 하나도 계산하지 않으니 조건·물을 칸·기준일은 비운다(D17)."""
    head = bundle.head
    tracks = [
        Track(
            apply_track_id=track_id,
            identification=Identification(id_status="NEED_NOTICE_CHECK", evidence_clause_ids=[]),
            result="NEEDS_REVIEW",
            main_reason="UNSUPPORTED",
            conditions=[],
            fields_to_ask=[],
        )
        for track_id in head.apply_track_ids
    ]
    # 경로 결과가 모두 같으니 공고 대표는 내 신청 경로, 없으면 공고 순서 첫 경로(D23)
    my_track_id = request.my_apply_track_id
    best_id = my_track_id if my_track_id in head.apply_track_ids else head.apply_track_ids[0]
    return DetailResponse(
        status="JUDGED",
        judged=Judged(
            notice_version_id=head.notice_version_id,
            rule_revision=head.rule_revision,
            schema_version=head.schema_version,
            engine_version=engine_version,
            judge_date=request.judge_date,
            profile_version=request.person.profile_version,
            uses_apply_date=False,
            base_dates=[],
        ),
        # 모집단위를 읽지 못해 n/m은 0/0이다
        notice=NoticeResult(
            result="NEEDS_REVIEW", eligible_count=0, total_count=0, best_apply_track_id=best_id
        ),
        tracks=tracks,
    )
