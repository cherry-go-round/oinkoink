"""0단계 걸러내기(`judgment/gate.py`, S15P31A303-273, -270 D17)."""

import json
from dataclasses import replace
from pathlib import Path

from oinkoink_ai.judgment import ENGINE_VERSION, DetailRequest, NoticeBundle, judge
from oinkoink_ai.judgment.gate import find_gate_response
from oinkoink_ai.schema import ExtractionResult

TESTS_DIR = Path(__file__).parents[1]
SAMPLE = TESTS_DIR / "fixtures" / "extraction_samples" / "happy-housing.json"
REQUEST = TESTS_DIR / "fixtures" / "judgment_api" / "01-minsu-detail.request.json"
YOUTH = "AT-SH428-youth-general"


def load_bundle(**flags: bool) -> NoticeBundle:
    extraction = ExtractionResult.model_validate_json(SAMPLE.read_text(encoding="utf-8"))
    return NoticeBundle.create(extraction, **flags)


def load_request(**changes: object) -> DetailRequest:
    raw = json.loads(REQUEST.read_text(encoding="utf-8"))
    return DetailRequest.model_validate(raw | {"notice_version_id": "NV-SH428-1"} | changes)


def unknown_schema_bundle() -> NoticeBundle:
    """모르는 스키마 버전은 모델로 읽지 못해 머리 정보만 있다."""
    bundle = load_bundle()
    return replace(bundle, head=replace(bundle.head, schema_version="9.9"), extraction=None)


def test_open_notice_passes_gate() -> None:
    assert find_gate_response(load_bundle(), load_request(), ENGINE_VERSION) is None


def test_not_supported_comes_before_not_ready() -> None:
    bundle = load_bundle(judgment_enabled=False, has_published_revision=False)

    response = judge(bundle, load_request())

    assert response.status == "NOT_SUPPORTED"
    assert response.judged is None and response.notice is None and response.tracks == []


def test_no_published_revision_is_not_ready() -> None:
    response = judge(load_bundle(has_published_revision=False), load_request())

    assert response.status == "NOT_READY"
    assert response.tracks == []


def test_unknown_schema_version_is_needs_review_per_track() -> None:
    bundle = unknown_schema_bundle()

    response = judge(bundle, load_request())

    assert response.status == "JUDGED"
    assert [t.apply_track_id for t in response.tracks] == list(bundle.head.apply_track_ids)
    for track in response.tracks:
        assert track.result == "NEEDS_REVIEW"
        assert track.main_reason == "UNSUPPORTED"
        assert track.conditions == [] and track.fields_to_ask == []
    assert response.fields_to_ask == []
    assert response.notice is not None
    assert response.notice.result == "NEEDS_REVIEW"
    # 내 신청 경로가 없으면 공고 순서 첫 경로
    assert response.notice.best_apply_track_id == bundle.head.apply_track_ids[0]
    assert response.judged is not None
    assert response.judged.schema_version == "9.9"
    assert response.judged.engine_version == ENGINE_VERSION
    assert response.judged.base_dates == []


def test_unknown_schema_version_keeps_my_apply_track_as_best() -> None:
    bundle = unknown_schema_bundle()
    assert bundle.head.apply_track_ids[0] != YOUTH

    response = judge(bundle, load_request(my_apply_track_id=YOUTH))

    assert response.notice is not None
    assert response.notice.best_apply_track_id == YOUTH


def test_closed_notice_is_not_supported_even_with_unknown_schema() -> None:
    bundle = replace(unknown_schema_bundle(), judgment_enabled=False)

    assert judge(bundle, load_request()).status == "NOT_SUPPORTED"
