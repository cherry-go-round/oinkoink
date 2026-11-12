"""공고 1건 처리(run_notice): 제주 기록(Upstage 응답 + GMS 출력)으로 끝까지 돈다. 크레딧 0.

GMS 기록이 있는 묶음(조건 B04·B06·B07은 226-v1, 데이터 B02·B03·B08과 선정방식은 230-v1)은 기록을
돌려주고, 나머지 추출 대상 묶음은 빈 출력을 돌려준다
(빠뜨린 조항은 검증이 UNSUPPORTED 규칙으로 만든다). 파싱은 기록된 Upstage 응답으로 조항을 만든다.
DB 저장은 `-m db`(TEST_DATABASE_URL)일 때만 실제로 한다.
"""

import hashlib
import json
from dataclasses import replace
from datetime import date, datetime
from pathlib import Path
from types import SimpleNamespace

import pytest

from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.extract import SourceDocument, build_bundles
from oinkoink_ai.extract.llm_models import LLMExtraction
from oinkoink_ai.parse import build_clauses
from oinkoink_ai.parse.document import DocumentParseError, ParseResult, parse_document
from oinkoink_ai.schema.codes import (
    Agency,
    DocumentKind,
    EffectKind,
    FileFormat,
    LegalType,
    LocatorKind,
    ProcessingFailureDetail,
    ProcessingStatus,
    SupplyFrame,
)
from oinkoink_ai.schema.models import Document, Rule
from oinkoink_ai.store.object_store import MemoryObjectStore
from oinkoink_ai.validate.shapes import read_bundle_id
from oinkoink_ai.worker import pipeline
from oinkoink_ai.worker.convert_pdf import build_pdf_converter
from oinkoink_ai.worker.llm_cache import SERVER_CACHE_PREFIX, CachedLLM, RecordedLLM
from oinkoink_ai.worker.pipeline import (
    NoticeSource,
    PipelineDeps,
    ReadOnlyStore,
    RunStatus,
    SourceFile,
    list_rank_lines,
    run_notice,
)
from oinkoink_ai.worker.reextract import (
    diff_llm_objects,
    estimate_record_credits,
    list_changed_bundles,
    plan_notice,
    read_record,
    rerun_notice,
)

FIXTURES = Path(__file__).parents[1] / "fixtures"
NOTICE_HASH = "b40127b8ea0f0d07bff154ad8c1ea41b3496fa59c449278bafe0e471aceae740"
QNA_HASH = "52279bd57fac9b009ec67774aabccc643d4ddd7b5f7859a32fd79f5aaaf8ccf3"
RESPONSES = {
    b"notice-pdf": ("jeju-youth-purchase-notice.json", NOTICE_HASH),
    b"qna-hwpx": ("jeju-youth-purchase-qna.json", QNA_HASH),
}
NV = "NV-M08-1"


def _source(**changes) -> NoticeSource:
    values = dict(
        notice_id="N-M08",
        notice_version_id=NV,
        agency=Agency.LH,
        source_notice_ids=["2015122300020842"],
        source_post_key="LH:2015122300020842",
        post_url="https://apply.lh.or.kr/lhapply/apply/wt/wrtanc/selectWrtancInfo.do?panId=2015122300020842",
        title="[제주지역본부-제주시] 청년 매입임대주택 예비입주자 모집 공고",
        posted_on=date(2026, 9, 30),
        collected_at=datetime.fromisoformat("2026-10-30T19:00:00+09:00"),
        supply_frame=SupplyFrame.UNIT,
        legal_type=LegalType.PURCHASE,
        product_key="LH|PURCHASE|청년매입임대",
        files=[
            SourceFile(
                DocumentKind.NOTICE, FileFormat.PDF, "공고문.pdf", "https://x/1", b"notice-pdf"
            ),
            SourceFile(DocumentKind.QNA, FileFormat.HWPX, "QnA.hwpx", "https://x/2", b"qna-hwpx"),
        ],
    )
    values.update(changes)
    return NoticeSource(**values)


def _parse(document, content: bytes) -> ParseResult:
    """기록된 Upstage 응답으로 조항을 만든다. 조항 id가 GMS 기록과 같도록 원본 해시를 쓴다."""
    name, content_hash = RESPONSES[content]
    response = json.loads((FIXTURES / "upstage_responses" / name).read_text("utf-8"))
    clauses, extras = build_clauses(response, document.document_id, content_hash)
    return ParseResult(
        document_id=document.document_id,
        page_count=29 if content == b"notice-pdf" else 9,
        parse_result_key=f"parsed/{content_hash}/test.json",
        reused=True,
        clauses=clauses,
        extras=extras,
    )


class _ReplayByBundle:
    """묶음 본문으로 기록을 찾아 돌려준다. 기록이 없는 묶음은 빈 출력."""

    def __init__(self, error: Exception | None = None):
        notice = self._document(b"notice-pdf", DocumentKind.NOTICE)
        qna = self._document(b"qna-hwpx", DocumentKind.QNA)
        texts = {b.bundle_id: b.text for b in build_bundles(notice, [qna])}
        self.records = {}
        for path in sorted((FIXTURES / "llm_outputs").glob("jeju-youth-purchase-*.json")):
            record = json.loads(path.read_text("utf-8"))
            self.records[texts[record["bundle_id"]]] = list(record["attempts"])
        self.error = error
        self.calls = 0
        self.messages = self

    @staticmethod
    def _document(content: bytes, kind: DocumentKind) -> SourceDocument:
        name, content_hash = RESPONSES[content]
        response = json.loads((FIXTURES / "upstage_responses" / name).read_text("utf-8"))
        clauses, extras = build_clauses(response, f"DOC-{content_hash[:16]}", content_hash)
        return SourceDocument(kind, clauses, extras)

    def parse(self, **kwargs):
        self.calls += 1
        if self.error is not None:
            raise self.error
        content = kwargs["messages"][0]["content"]
        output_format = kwargs["output_format"]  # 조건 LLMExtraction · 데이터 LLMDataExtraction
        for text, attempts in self.records.items():
            if content.startswith(text) and attempts:
                attempt = attempts.pop(0)
                output = attempt["output"]
                return SimpleNamespace(
                    parsed_output=output_format.model_validate(output) if output else None,
                    stop_reason=attempt["stop_reason"],
                    usage=SimpleNamespace(**attempt["usage"]),
                    _request_id=attempt["request_id"],
                )
        empty = output_format.model_validate({name: [] for name in output_format.model_fields})
        usage = SimpleNamespace(input_tokens=1000, output_tokens=10)
        return SimpleNamespace(
            parsed_output=empty, stop_reason="end_turn", usage=usage, _request_id="req_empty"
        )


def _deps(**changes) -> PipelineDeps:
    values = dict(
        store=MemoryObjectStore(),
        llm=_ReplayByBundle(),
        model="claude-sonnet-5-5",
        parse=_parse,
        credit_limit=1_000_000,
        max_attempts=1,
    )
    values.update(changes)
    return PipelineDeps(**values)


@pytest.fixture(scope="module")
def jeju_run():
    deps = _deps()
    return run_notice(_source(), deps), deps


def test_runs_to_extraction_result(jeju_run) -> None:
    run, deps = jeju_run
    result = run.result
    version = result.notice_version[0]

    assert run.status == RunStatus.SAVED and run.saved is None  # 저장 함수를 안 넘김
    assert version.notice_date == date(2026, 10, 2)  # 본문 "모집공고일은 2026.10.02"
    # B07 가점 규칙 2개가 숫자 근거 없음으로 UNRESOLVED(227 결과와 같다)
    assert version.processing_status == ProcessingStatus.PARTIALLY_UNRESOLVED
    assert [t.natural_key for t in result.apply_track] == ["YOUTH|GENERAL|DEFAULT"]
    assert all(r.apply_track_id == result.apply_track[0].apply_track_id for r in result.rule)
    assert all(r.natural_key.startswith("YOUTH|GENERAL|DEFAULT|") for r in result.rule)
    assert {d.document_kind for d in result.document} == {DocumentKind.NOTICE, DocumentKind.QNA}
    assert all(d.parse_result_s3_key for d in result.document)
    assert len(result.clause) == len({c.clause_id for c in result.clause})


def test_points_rules_have_points_item(jeju_run) -> None:
    rules = jeju_run[0].result.rule
    points = [r for r in rules if r.effect.kind in ("ADD_POINTS", "SUBTRACT_POINTS")]
    assert points and all(r.points_item for r in points)


def test_data_objects_and_selection_method(jeju_run) -> None:
    """230 기록: 임대조건 2(순위별 보증금), 공급 23호, 일정은 표 쪽만 남고, 선정방식은 경로 1개."""
    result = jeju_run[0].result
    track = result.apply_track[0].apply_track_id

    [unit] = result.recruit_unit
    assert (unit.name, unit.unit_kind, unit.recruit_group_id) == (
        "제주시",
        "HOUSE_GROUP",
        result.recruit_group[0].recruit_group_id,
    )
    [allocation] = result.supply_allocation
    assert (allocation.units, allocation.apply_track_id) == (23, track)
    assert sorted(r.deposit for r in result.rent_condition) == [1_000_000, 2_000_000]
    assert {r.market_rate_ratio.min for r in result.rent_condition} == {0.4, 0.5}
    winner = next(s for s in result.schedule_item if s.event == "WINNER_ANNOUNCE")
    assert winner.starts_at.isoformat() == "2026-12-14T16:00:00+09:00"  # 일정 그림의 11.02가 아니다
    assert len({s.natural_key for s in result.schedule_item}) == len(result.schedule_item)
    [method] = result.selection_method
    assert method.apply_track_id == track and method.steps == ["RANK", "POINTS", "LOTTERY"]
    assert method.waitlist_validity.value == 60


def test_raw_files_and_report_go_to_object_store(jeju_run) -> None:
    run, deps = jeju_run
    keys = set(deps.store.objects)
    for content in RESPONSES:
        assert f"raw/{hashlib.sha256(content).hexdigest()}." in "\n".join(keys)
    report = json.loads(deps.store.objects[f"runs/{NV}/0/report.json"])
    assert report["processing_status"] == "PARTIALLY_UNRESOLVED"
    assert {b["bundle_id"] for b in report["bundles"]} >= {"B04", "B07"}
    assert report["est_credits"] == run.est_credits > 0


def test_guide_bundles_are_not_extracted(jeju_run) -> None:
    """개인정보 동의서·서류 접수 유의사항은 조건으로 올리지 않는다(229 금지 문형 좁히기).

    511부터 「4 서류제출 대상자 접수서류 안내」를 장으로 잡아 「■ 온라인 … 서류제출 방법」이
    「✔ 서류제출 유의사항」(B12)에 합쳐지고 뒤 묶음 번호가 하나씩 당겨졌다(「5 기타 유의사항」 B14).
    """
    bundle_ids = {b["bundle_id"] for b in jeju_run[0].report["bundles"]}
    assert not bundle_ids & {"B09", "B12", "B13", "B20", "B21", "B22"}
    # 서류 제출·통보 절차 문장으로만 올라오던 주택 범위·자산 산정 상세도 뺀다
    assert not bundle_ids & {"B18", "B19"}
    # 512부터 「■ 소득 · 자산 산정방법」(B06)은 안내다. 11/06 기록에서 규칙 0개였다
    assert "B06" not in bundle_ids
    # 조건 4개 + 데이터 3개(모집일정·임대조건·공급일정) + 선정방식
    # + 서류 절 2개 + 전환 기준·중복 제한·공고 행동(286) + 임대기간(497)
    assert bundle_ids == {
        "B01",
        "B04",
        "B07",
        "B14",
        "B02",
        "B03",
        "B08",
        "SELECTION",
        "DOC-B10",
        "DOC-B11",
        "CONVERSION",
        "LEASE",
        "DUPLICATE",
        "ACTIONS",
    }


def test_doc_and_conversion_bundles_reach_result() -> None:
    """서류 절·전환 기준 묶음의 출력이 결과·처리 기록에 들어간다(286)."""
    llm = _ReplayByBundle()
    notice = llm._document(b"notice-pdf", DocumentKind.NOTICE)
    qna = llm._document(b"qna-hwpx", DocumentKind.QNA)
    bundles = {b.bundle_id: b for b in build_bundles(notice, [qna])}
    doc_bundle = bundles["DOC-B10"]
    doc = {
        "name": "주민등록등본",
        "source_label": "주민등록표등본",
        "subject": "SELF",
        "apply_track_label": "",
        "doc_stage": "REVIEW",
        "acquire_types": ["EXTERNAL_ISSUE"],
        "condition_json": "",
        "method": "ENGINE",
        "self_check_question": "",
        "supports_topic_codes": ["RESIDENCE"],
        "detail_json": "{}",
        "evidence_clause_ids": [doc_bundle.clause_ids[0]],
    }
    conversion = {
        "applies_to_kind": "NOTICE",
        "applies_to_ref": "",
        "applies_if_key": "ALL",
        "direction": "DEPOSIT_INCREASE",
        "annual_rate": "0.06",
        "step_amount": "100000",
        "limit_kind": "",
        "limit_value": "",
        "rent_floor": "",
        "formula_text": "",
        "rounding": "NOT_STATED",
        "evidence_clause_ids": ["C-b40127b8-0020"],
    }
    usage = {"input_tokens": 1000, "output_tokens": 100}
    duplicate = {
        "restriction_codes": ["DOC_SUBMITTED"],
        "compare_basis": "SAME_PRODUCT",
        "same_type_source_text": "동일유형(청년)",
        "release_events": [],
        "region_scope": "",
        "evidence_clause_ids": [bundles["DUPLICATE"].clause_ids[0]],
    }
    action = {
        "action_kind": "DOC_SUBMIT",
        "apply_status": "서류제출 대상자",
        "apply_track_label": "",
        "method_text": "청약플러스 업로드",
        "source_label": "서류 제출",
        "evidence_clause_ids": [bundles["ACTIONS"].clause_ids[0]],
    }
    for bundle_id, output in (
        ("DOC-B10", {"doc_requirements": [doc]}),
        ("CONVERSION", {"conversion_rules": [conversion]}),
        ("DUPLICATE", {"duplicate_restrictions": [duplicate]}),
        ("ACTIONS", {"notice_actions": [action]}),
    ):
        llm.records[bundles[bundle_id].text] = [
            {"output": output, "stop_reason": "end_turn", "usage": usage, "request_id": "req"}
        ]
    deps = _deps(llm=llm)

    run = run_notice(_source(), deps)

    [saved_doc] = run.result.doc_requirement
    assert saved_doc.natural_key == "주민등록등본|SELF|REVIEW|COMMON"
    assert saved_doc.apply_track_id is None  # 경로가 1개인 공고는 공통이다
    assert saved_doc.supports_rule_ids is None or all(
        r.startswith("R-") for r in saved_doc.supports_rule_ids
    )
    [saved_conversion] = run.result.conversion_rule
    assert saved_conversion.natural_key == "NOTICE|DEPOSIT_INCREASE"
    assert run.report["object_counts"]["doc_requirement"] == 1
    assert run.report["object_counts"]["conversion_rule"] == 1
    [saved_duplicate] = run.result.duplicate_restriction
    assert saved_duplicate.natural_key == "DOC_SUBMITTED|SAME_PRODUCT"
    [saved_action] = run.result.notice_action
    assert saved_action.natural_key == "DOC_SUBMIT|서류제출대상자|COMMON"
    # 제주 일정의 DOC_SUBMIT 행에 잇고, 서류 단계가 맞는 서류를 잇는다
    deadline = {s.schedule_item_id: s.event for s in run.result.schedule_item}
    assert deadline[saved_action.deadline_schedule_item_id] == "DOC_SUBMIT"
    assert saved_action.doc_requirement_ids == [saved_doc.doc_requirement_id]
    assert f"runs/{NV}/0/llm/ACTIONS.json" in deps.store.objects
    assert f"runs/{NV}/0/llm/DOC-B10.json" in deps.store.objects
    assert f"runs/{NV}/0/llm/CONVERSION.json" in deps.store.objects


def test_doc_bundles_run_after_rules_and_see_points_items() -> None:
    """398: 규칙을 먼저 돌려 서류 호출에 이 공고의 배점 항목을 넣는다. 규칙 결과는 그대로다."""
    llm = _ReplayByBundle()
    contents: list[str] = []
    parse = llm.parse

    def capture(**kwargs):
        contents.append(kwargs["messages"][0]["content"])
        return parse(**kwargs)

    llm.parse = capture

    run = run_notice(_source(), _deps(llm=llm))

    marker = "### 이 공고의 배점 항목"
    with_points = [i for i, content in enumerate(contents) if marker in content]
    assert with_points, "서류 호출에 배점 항목이 없다"
    assert with_points == list(range(with_points[0], len(contents)))  # 서류 호출이 끝에 모인다
    codes = {r.points_item for r in run.result.rule if r.points_item}
    assert codes and all(code in contents[with_points[0]] for code in codes)


def test_doc_bundles_see_rank_items_of_rules() -> None:
    """652: 서류 호출에 순위 규칙의 topic을 넣는다(순위 증빙 서류가 순위 규칙에 이어지게).

    제주 기록에는 순위 규칙이 없어 규칙 모양만 만들어 본다. 같은 코드는 앞의 이름을 쓴다.
    """

    def rule(kind: EffectKind, topic: str | None, label: str) -> SimpleNamespace:
        return SimpleNamespace(
            effect=SimpleNamespace(kind=kind), topic_code=topic, source_label=label
        )

    validations = [
        SimpleNamespace(
            rules=[
                rule(EffectKind.ASSIGN_RANK, "WELFARE_BASIC", "일반공급 1순위 가목"),
                rule(EffectKind.ADD_POINTS, "POINTS_SUBSCRIPTION", "청약 납입"),
                rule(EffectKind.ASSIGN_RANK, None, "일반공급 2순위"),
            ]
        ),
        SimpleNamespace(rules=[rule(EffectKind.ASSIGN_RANK, "WELFARE_BASIC", "다른 이름")]),
    ]

    rules = [r for v in validations for r in v.rules]
    assert list_rank_lines(rules) == ["WELFARE_BASIC: 일반공급 1순위 가목"]


def test_notice_parse_failure_saves_failed_revision() -> None:
    def failing_parse(document, content):
        if document.document_kind == DocumentKind.NOTICE:
            raise DocumentParseError(ProcessingFailureDetail.ENCRYPTED_PDF, "열람 암호")
        return _parse(document, content)

    saved = []
    run = run_notice(_source(), _deps(parse=failing_parse, save=saved.append))
    version = run.result.notice_version[0]

    assert run.status == RunStatus.SAVED and run.reason == "ENCRYPTED_PDF"
    assert version.processing_status == ProcessingStatus.FAILED
    assert version.processing_failure_detail == ProcessingFailureDetail.ENCRYPTED_PDF
    assert saved == [run.result] and run.result.rule == []


def test_no_rules_is_failed_and_not_published(monkeypatch) -> None:
    """408: 규칙 0건은 COMPLETE로 공개하지 않는다(338 763). 다른 객체와 처리 기록은 남긴다."""
    from oinkoink_ai.validate.notice_finish import NoticeValidation
    from oinkoink_ai.worker import pipeline

    finish = pipeline.validate_notice_extraction

    def drop_rules(*args, **kwargs) -> NoticeValidation:
        report = finish(*args, **kwargs)
        report.rules = []
        return report

    monkeypatch.setattr(pipeline, "validate_notice_extraction", drop_rules)
    saved = []
    deps = _deps(save=saved.append)
    run = run_notice(_source(), deps)
    version = run.result.notice_version[0]

    assert run.status == RunStatus.SAVED
    assert version.processing_status == ProcessingStatus.FAILED
    assert version.processing_failure_detail == ProcessingFailureDetail.EXTRACT_FAILED
    assert saved == [run.result] and run.result.rule == []
    assert run.result.apply_track
    report = json.loads(deps.store.objects[f"runs/{NV}/0/report.json"])
    assert report["failure"].startswith("NO_RULES")


def test_other_document_parse_failure_drops_only_that_document() -> None:
    def failing_parse(document, content):
        if document.document_kind == DocumentKind.QNA:
            raise DocumentParseError(ProcessingFailureDetail.PARSE_FAILED, "형식")
        return _parse(document, content)

    run = run_notice(_source(), _deps(parse=failing_parse))
    result = run.result
    assert run.status == RunStatus.SAVED
    assert result.notice_version[0].processing_status != ProcessingStatus.FAILED
    qna = next(d for d in result.document if d.document_kind == DocumentKind.QNA)
    assert qna.parse_result_s3_key is None
    assert not any(c.clause_id.startswith("C-52279bd5") for c in result.clause)


def test_temporary_gms_error_defers_without_saving() -> None:
    error = ExternalServiceError("GMS", "HTTP 529", status_code=529, retryable=True)
    saved = []
    run = run_notice(_source(), _deps(llm=_ReplayByBundle(error), save=saved.append))

    assert run.status == RunStatus.DEFERRED and "529" in run.reason
    assert saved == []


def test_dry_run_stops_after_bundles_without_gms() -> None:
    llm = _FailsAt(_ReplayByBundle(), fail_at=1)  # 한 번이라도 부르면 미룸이 된다
    saved = []
    run = run_notice(_source(), _deps(llm=llm, save=saved.append, dry_run=True))

    assert run.status == RunStatus.DRY_RUN and run.result is None
    assert llm.calls == 0 and saved == []
    bundles = run.report["bundles"]
    assert bundles and all(b["text"] and b["chars"] == len(b["text"]) for b in bundles)
    assert run.report["tracks"] and run.report["documents"][0]["pages"]


def test_collapsed_tracks_fail_before_gms(monkeypatch) -> None:
    """510: 원문 계층이 경로로 잡히지 않으면 GMS를 부르지 않고 FAILED 차수(공개 안 함)로 둔다."""
    monkeypatch.setattr(pipeline, "list_missing_tiers", lambda *_: ["ELDERLY", "YOUTH"])
    llm = _FailsAt(_ReplayByBundle(), fail_at=1)
    saved = []
    run = run_notice(_source(), _deps(llm=llm, save=saved.append))

    assert llm.calls == 0 and saved == [run.result]
    assert run.result.notice_version[0].processing_status == ProcessingStatus.FAILED
    assert run.reason == "EXTRACT_FAILED" and run.report["missing_tiers"] == ["ELDERLY", "YOUTH"]


class _FailsAt:
    """N번째 호출에서 일시 오류를 내는 GMS. 호출 수는 실제 과금 횟수다."""

    def __init__(self, llm, fail_at: int | None):
        self.llm = llm
        self.fail_at = fail_at
        self.calls = 0
        self.messages = self

    def parse(self, **kwargs):
        self.calls += 1
        if self.calls == self.fail_at:
            raise ExternalServiceError("GMS", "HTTP 529", status_code=529, retryable=True)
        return self.llm.parse(**kwargs)


def test_rerun_after_stop_does_not_pay_for_finished_bundles() -> None:
    """60쪽 공고가 중간에 멈춰도 다음 배치는 남은 묶음만 부른다(360)."""
    baseline_llm = _FailsAt(_ReplayByBundle(), None)
    baseline = run_notice(_source(), _deps(llm=baseline_llm))
    assert baseline.status == RunStatus.SAVED and baseline_llm.calls > 5

    store = MemoryObjectStore()
    gms = _FailsAt(_ReplayByBundle(), 5)
    llm = CachedLLM(gms, store, SERVER_CACHE_PREFIX)

    stopped = run_notice(_source(), _deps(store=store, llm=llm))
    assert stopped.status == RunStatus.DEFERRED and gms.calls == 5
    paid_before_stop = gms.calls - 1  # 오류 난 호출은 기록되지 않는다

    gms.calls = 0
    gms.fail_at = None
    llm = CachedLLM(gms, store, SERVER_CACHE_PREFIX)
    rerun = run_notice(_source(), _deps(store=store, llm=llm))

    assert rerun.status == RunStatus.SAVED
    assert llm.reused == paid_before_stop
    assert gms.calls == baseline_llm.calls - paid_before_stop
    assert [r.natural_key for r in rerun.result.rule] == [
        r.natural_key for r in baseline.result.rule
    ]


def test_reused_bundles_are_marked_and_not_counted_as_spent() -> None:
    store = MemoryObjectStore()
    gms = _FailsAt(_ReplayByBundle(), None)
    first = run_notice(
        _source(), _deps(store=store, llm=CachedLLM(gms, store, SERVER_CACHE_PREFIX))
    )
    calls_first = gms.calls

    # 상한 1이면 새로 쓰는 묶음이 있을 때 멈추지만, 모두 기록이면 끝까지 간다
    second = run_notice(
        _source(),
        _deps(store=store, llm=CachedLLM(gms, store, SERVER_CACHE_PREFIX), credit_limit=1),
    )

    assert first.est_credits > 0
    assert second.status == RunStatus.SAVED and second.est_credits == 0
    assert gms.calls == calls_first
    calls = [c for b in second.report["bundles"] for c in b["calls"]]
    assert calls and all(c["request_id"].startswith("cached:") for c in calls)
    assert all(c["est_credits"] == 0 for c in calls)


def test_credit_limit_defers_before_next_bundle() -> None:
    saved = []
    llm = _ReplayByBundle()
    run = run_notice(_source(), _deps(llm=llm, credit_limit=1, save=saved.append))

    assert run.status == RunStatus.DEFERRED and "1" in run.reason
    assert llm.calls <= 2  # 첫 묶음(1차 + 재추출)만 부르고 멈춘다
    assert saved == []
    assert run.est_credits > 0  # 미뤄도 이미 쓴 크레딧을 남긴다


def test_credit_limit_grows_with_pages() -> None:
    deps = _deps(credit_limit=None, credit_base=2000, credit_per_page=500)
    run = run_notice(_source(), deps)

    # 공고문 29쪽 + Q&A 9쪽
    assert run.report["credit_limit"] == 2000 + 500 * 38
    assert _deps(credit_limit=7).find_credit_limit(64) == 7  # 직접 준 상한이 먼저다


HOUSE_LIST = FIXTURES / "house_list" / "lh_jeju.xlsx"


def _parse_with_sheet(document, content: bytes) -> ParseResult:
    """공고문·Q&A는 기록된 응답, 주택목록은 실제 xlsx로 읽는다."""
    if document.document_kind == DocumentKind.HOUSE_LIST:
        return parse_document(document, content, upstage=None, store=MemoryObjectStore())
    return _parse(document, content)


def _source_with_house_list(**changes) -> NoticeSource:
    files = [
        *_source().files,
        SourceFile(
            DocumentKind.HOUSE_LIST,
            FileFormat.XLSX,
            "주택목록.xlsx",
            "https://x/3",
            HOUSE_LIST.read_bytes(),
        ),
    ]
    return _source(files=files, **changes)


def test_house_list_adds_houses_without_changing_rules() -> None:
    """285: 제주 기록 재생에 실제 주택목록을 더한다. 규칙과 호출 수는 그대로다."""
    plain = run_notice(_source(), _deps())
    run = run_notice(_source_with_house_list(), _deps(parse=_parse_with_sheet))

    assert run.status == RunStatus.SAVED
    assert [r.natural_key for r in run.result.rule] == [r.natural_key for r in plain.result.rule]
    assert run.est_credits == plain.est_credits
    [unit] = run.result.recruit_unit
    assert len(run.result.house) == 23
    assert {h.recruit_unit_id for h in run.result.house} == {unit.recruit_unit_id}
    house_list = run.report["house_list"]
    unread = house_list.pop("rent_unread_clause_ids")
    assert house_list == {
        "houses": 23,
        "unresolved": 0,
        "unmatched_clause_ids": [],
        "not_unit_rows": 0,
        "rent_conditions": 0,
    }
    # 제주 시트는 금액이 두 쌍이거나 "임대조건 산정중"이라 호별 임대조건을 만들지 않는다(410)
    assert len(unread) == 23
    assert run.result.rent_condition == plain.result.rent_condition
    clause_ids = {c.clause_id for c in run.result.clause}
    assert all(set(h.evidence_clause_ids) <= clause_ids for h in run.result.house)
    [document] = [d for d in run.result.document if d.document_kind == DocumentKind.HOUSE_LIST]
    assert document.parse_result_s3_key and document.page_count == 0


def test_house_list_on_complex_notice_keeps_rows_only() -> None:
    run = run_notice(
        _source_with_house_list(supply_frame=SupplyFrame.COMPLEX),
        _deps(parse=_parse_with_sheet),
    )

    assert run.result.house == []
    assert run.report["house_list"]["not_unit_rows"] == 23
    assert any(c.sheet_name for c in run.result.clause)


def test_broken_house_list_leaves_notice_without_houses() -> None:
    files = [
        *_source().files,
        SourceFile(DocumentKind.HOUSE_LIST, FileFormat.XLSX, "목록.xlsx", "https://x/3", b"broken"),
    ]
    run = run_notice(_source(files=files), _deps(parse=_parse_with_sheet))

    assert run.status == RunStatus.SAVED and run.result.house == []
    assert run.report["documents"][-1]["failure"] == ProcessingFailureDetail.PARSE_FAILED


@pytest.mark.db
def test_house_list_saves_and_reads_back(conn) -> None:
    from oinkoink_ai.store.notice_store import get_extraction_result, save_notice_revision

    run = run_notice(
        _source_with_house_list(),
        _deps(parse=_parse_with_sheet, save=lambda result: save_notice_revision(conn, result)),
    )
    assert run.saved is not None

    saved = get_extraction_result(conn, NV)

    assert len(saved.house) == 23
    assert saved.house[0].address == run.result.house[0].address
    row = next(c for c in saved.clause if c.sheet_name)
    assert row.locator_kind == LocatorKind.SHEET_ROW and row.row_index >= 8
    assert row.text.startswith("순번:")


@pytest.mark.db
def test_saves_to_db_and_failed_reprocess_keeps_previous_revision(conn) -> None:
    from oinkoink_ai.store.notice_store import get_extraction_result, save_notice_revision

    def save(result):
        return save_notice_revision(conn, result)

    first = run_notice(_source(), _deps(save=save))
    assert first.saved is not None and first.saved.published
    counts = {
        table: conn.execute(f"SELECT count(*) AS n FROM {table}").fetchone()["n"]
        for table in (
            "source_evidence",
            "assessment_rule",
            "evidence_link",
            "rental_terms",
            "notice_schedule",
            "supply_allocation",
        )
    }
    assert counts["source_evidence"] == len(first.result.clause)
    assert counts["assessment_rule"] == len(first.result.rule)
    assert counts["evidence_link"] > 0
    assert counts["rental_terms"] == len(first.result.rent_condition) == 2
    assert counts["notice_schedule"] == len(first.result.schedule_item) > 0
    assert counts["supply_allocation"] == len(first.result.supply_allocation) == 1
    saved = get_extraction_result(conn, NV)
    assert saved.selection_method == first.result.selection_method  # 보조 객체(JSON)로 되읽힌다

    def failing_parse(document, content):
        raise DocumentParseError(ProcessingFailureDetail.PARSE_FAILED, "후처리 실패")

    second = run_notice(_source(rule_revision=1), _deps(parse=failing_parse, save=save))
    assert second.saved is not None and not second.saved.published
    current = get_extraction_result(conn, NV)
    assert current.notice_version[0].rule_revision == 0  # 실패한 재처리는 이전 차수를 그대로 둔다
    assert len(current.rule) == len(first.result.rule)


def test_llm_outputs_are_recorded_like_fixtures(jeju_run) -> None:
    """처리 기록에 묶음별 GMS 출력 원본이 fixture(llm_outputs/)와 같은 모양으로 남는다."""
    _, deps = jeju_run
    record = json.loads(deps.store.objects[f"runs/{NV}/0/llm/B04.json"])
    fixture = json.loads(
        (FIXTURES / "llm_outputs" / "jeju-youth-purchase-B04.json").read_text("utf-8")
    )

    # 묶음 글 해시는 -500에서 더했다(재생 전 묶음 글 비교). fixture에는 없다
    assert set(record) == set(fixture) | {"text_sha256"}
    assert len(record["text_sha256"]) == 64
    # 229 이전 fixture에는 뒤에 생긴 칸(선정방식 등)이 없어 모델로 기본값을 채워 비교한다
    expected = LLMExtraction.model_validate(fixture["attempts"][0]["output"])
    assert record["attempts"][0]["output"] == expected.model_dump(mode="json")


# ---- Claude API 직접 호출: Message Batch 회차(515) ----


class _BatchesFromReplay:
    """`client.messages.batches` 가짜. 배치 요청을 제주 기록(`_ReplayByBundle`)으로 답한다."""

    def __init__(self, kwargs_of: dict[int, dict]):
        self.replay = _ReplayByBundle()
        self.kwargs_of = kwargs_of
        self.created: list[int] = []
        self._results: dict[str, list] = {}

    def create(self, requests):
        batch_id = f"msgbatch_{len(self.created) + 1}"
        self.created.append(len(requests))
        results = []
        for request in requests:
            response = self.replay.parse(**self.kwargs_of[id(request["params"])])
            output = response.parsed_output
            text = json.dumps(output.model_dump(mode="json")) if output is not None else ""
            message = SimpleNamespace(
                id=f"msg_{len(results)}",
                stop_reason=response.stop_reason,
                usage=SimpleNamespace(
                    input_tokens=response.usage.input_tokens,
                    output_tokens=response.usage.output_tokens,
                    cache_creation_input_tokens=0,
                    cache_read_input_tokens=0,
                ),
                content=[SimpleNamespace(type="text", text=text)],
            )
            results.append(
                SimpleNamespace(
                    custom_id=request["custom_id"],
                    result=SimpleNamespace(type="succeeded", message=message),
                )
            )
        self._results[batch_id] = results
        return SimpleNamespace(id=batch_id, processing_status="ended")

    def results(self, batch_id):
        return iter(self._results[batch_id])


def _batch_deps(monkeypatch, **changes):
    from oinkoink_ai.worker import llm_batch

    kwargs_of: dict[int, dict] = {}
    build = llm_batch.build_batch_params

    def remember(kwargs):
        params = build(kwargs)
        kwargs_of[id(params)] = kwargs
        return params

    monkeypatch.setattr(llm_batch, "build_batch_params", remember)
    store = MemoryObjectStore()
    batches = _BatchesFromReplay(kwargs_of)
    client = SimpleNamespace(messages=SimpleNamespace(batches=batches))
    filler = llm_batch.BatchFiller(client, store, SERVER_CACHE_PREFIX, sleep=lambda _: None)
    direct = SimpleNamespace(messages=SimpleNamespace(parse=_ReplayByBundle().parse))
    deps = _deps(
        store=store,
        llm=CachedLLM(llm_batch.DirectLLM(direct), store, SERVER_CACHE_PREFIX),
        batch=filler,
        **changes,
    )
    return deps, batches


def test_batch_rounds_give_the_same_result_as_direct_calls(jeju_run, monkeypatch) -> None:
    expected, _ = jeju_run
    deps, batches = _batch_deps(monkeypatch)

    run = run_notice(_source(), deps)

    assert run.status == RunStatus.SAVED
    assert batches.created and run.report["batch"]["stopped"] == "새 요청 없음"
    assert len(run.result.rule) == len(expected.result.rule)
    assert run.result.model_dump(exclude={"notice_version"}) == expected.result.model_dump(
        exclude={"notice_version"}
    )
    # 마지막 실행은 모두 기록을 읽어 0크레딧, 공고 크레딧은 배치 회차 몫(0.5배)이다
    assert run.est_credits == run.report["batch"]["est_credits"] > 0
    assert run.est_credits < expected.est_credits


def test_prefilled_batches_are_used_without_new_rounds(jeju_run, monkeypatch) -> None:
    from oinkoink_ai.worker.pipeline import fill_notice_batches

    expected, _ = jeju_run
    deps, batches = _batch_deps(monkeypatch)
    fills = fill_notice_batches({"a": _source, "b": _source}, deps, deps.batch)
    rounds = len(batches.created)

    run = run_notice(_source(), deps, fill=fills["a"])

    assert len(batches.created) == rounds  # 회차를 다시 채우지 않는다
    assert run.status == RunStatus.SAVED
    assert run.result.model_dump(exclude={"notice_version"}) == expected.result.model_dump(
        exclude={"notice_version"}
    )
    assert run.est_credits == fills["a"].est_credits > 0
    assert fills["b"].rounds == []  # 같은 요청은 한 번만 보냈다
    # 이 공고 상한을 넘은 결과면 다시 채우지 않고 미룬다
    over = replace(fills["a"], credit_limit=1)
    assert run_notice(_source(), deps, fill=over).status == RunStatus.DEFERRED


def test_credit_exhaustion_switches_to_gms(monkeypatch) -> None:
    from oinkoink_ai.worker.llm_batch import CreditExhaustedError

    gms = _ReplayByBundle()
    deps, _ = _batch_deps(monkeypatch, fallback_llm=gms)

    def broke(collect):
        raise CreditExhaustedError("credit balance is too low")

    monkeypatch.setattr(deps.batch, "fill", broke)
    run = run_notice(_source(), deps)

    assert run.status == RunStatus.SAVED and gms.calls > 0
    assert deps.llm is gms and deps.batch is None  # 그날 남은 공고도 GMS


def test_credit_exhaustion_without_gms_defers(monkeypatch) -> None:
    from oinkoink_ai.worker.llm_batch import CreditExhaustedError

    deps, _ = _batch_deps(monkeypatch)

    def broke(collect):
        raise CreditExhaustedError("credit balance is too low")

    monkeypatch.setattr(deps.batch, "fill", broke)
    assert run_notice(_source(), deps).status == RunStatus.DEFERRED


def _convert(content: bytes, extension: str) -> bytes | None:
    return {b"qna-hwpx": b"%PDF-qna", b"form-hwpx": b"%PDF-form"}.get(content)


def _form_document(store: MemoryObjectStore) -> Document:
    """파싱하지 않는 양식 HWPX(523). 원본은 수집 때 S3에 들어가 있다."""
    content_hash = hashlib.sha256(b"form-hwpx").hexdigest()
    store.save_object(f"raw/{content_hash}.hwpx", b"form-hwpx", "application/octet-stream")
    return Document(
        document_id=f"DOC-{content_hash[:16]}",
        notice_version_id=NV,
        document_kind=DocumentKind.FORM,
        file_format=FileFormat.HWPX,
        source_label="양식.hwpx",
        source_url="https://x/3",
        s3_key=f"raw/{content_hash}.hwpx",
        content_hash=content_hash,
        collected_at=datetime.fromisoformat("2026-10-30T19:00:00+09:00"),
    )


def test_hwpx_is_parsed_from_converted_pdf_and_keeps_its_row() -> None:
    """HWP·HWPX는 바꾼 PDF로 파싱하고(근거 좌표 = 뷰어 PDF), 문서 행은 원본 그대로 키만 더한다."""
    seen = []

    def parse(document, content):
        seen.append((document.document_kind, document.file_format, content))
        return _parse(document, b"qna-hwpx" if content == b"%PDF-qna" else content)

    store = MemoryObjectStore()
    source = _source(extra_documents=[_form_document(store)])
    run = run_notice(
        source, _deps(parse=parse, store=store, convert_pdf=build_pdf_converter(store, _convert))
    )

    documents = {d.document_kind: d for d in run.result.document}
    qna_hash = hashlib.sha256(b"qna-hwpx").hexdigest()
    assert (DocumentKind.QNA, FileFormat.PDF, b"%PDF-qna") in seen
    assert documents[DocumentKind.QNA].file_format == FileFormat.HWPX
    assert documents[DocumentKind.QNA].content_hash == qna_hash
    assert documents[DocumentKind.QNA].converted_s3_key == f"converted/{qna_hash}.pdf"
    assert store.get_object(f"converted/{qna_hash}.pdf") == b"%PDF-qna"
    form = documents[DocumentKind.FORM]
    assert form.converted_s3_key == f"converted/{form.content_hash}.pdf"
    assert documents[DocumentKind.NOTICE].converted_s3_key is None


def test_failed_conversion_parses_the_original() -> None:
    seen = []

    def parse(document, content):
        seen.append((document.file_format, content))
        return _parse(document, content)

    store = MemoryObjectStore()
    failing = build_pdf_converter(store, lambda content, extension: None)
    run = run_notice(_source(), _deps(parse=parse, store=store, convert_pdf=failing))

    qna = next(d for d in run.result.document if d.document_kind == DocumentKind.QNA)
    assert (FileFormat.HWPX, b"qna-hwpx") in seen
    assert qna.converted_s3_key is None
    assert run.status == RunStatus.SAVED


def test_collecting_rounds_save_the_pdf_once_to_the_real_store() -> None:
    """Claude API 배치의 회차 모으기는 쓰기를 버리는 저장소로 돈다. 바꾼 PDF는 바이트가 매번
    달라서, 진짜 저장소에 남기지 않으면 회차마다 다시 바꾸고 파싱도 다시 부른다(531)."""
    calls = []
    parsed_pdfs = []

    def convert(content: bytes, extension: str) -> bytes | None:
        calls.append(content)
        return b"%PDF-qna-" + str(len(calls)).encode()  # 부를 때마다 다른 바이트

    def parse(document, content):
        if document.file_format == FileFormat.PDF and content.startswith(b"%PDF-qna"):
            parsed_pdfs.append(content)
            return _parse(document, b"qna-hwpx")
        return _parse(document, content)

    store = MemoryObjectStore()
    converter = build_pdf_converter(store, convert)
    collecting = _deps(parse=parse, store=pipeline.ReadOnlyStore(store), convert_pdf=converter)
    final = _deps(parse=parse, store=store, convert_pdf=converter)

    for deps in (collecting, collecting, final):
        run_notice(_source(), deps)

    assert calls == [b"qna-hwpx"]
    assert parsed_pdfs == [b"%PDF-qna-1"] * 3


# ---- 재추출: 공개 차수를 처리 기록으로 다시 만들기(500) ----


def _rerun_deps(store, llm) -> PipelineDeps:
    return _deps(store=ReadOnlyStore(store), llm=llm)


def test_rerun_from_records_gives_the_same_llm_objects(jeju_run) -> None:
    """처리 기록만으로 다시 만들면 LLM 객체가 같고, 공고 버전·문서는 공개 차수 값이다."""
    run, deps = jeju_run
    public = run.result
    llm = RecordedLLM(load_record=lambda bundle_id: read_record(deps.store, NV, 0, bundle_id))

    result, _ = rerun_notice(public, _rerun_deps(deps.store, llm), rule_revision=1)

    assert diff_llm_objects(public, result) == []
    assert result.notice_version[0].rule_revision == 1
    assert result.notice_version[0].title == public.notice_version[0].title
    assert result.document == public.document


def test_rerun_result_carries_new_revision_for_saving(jeju_run) -> None:
    """664: 새 차수로 다시 만든 결과의 객체가 모두 그 차수라 저장 행을 만들 수 있다.

    파이프라인은 조항·주택만 차수를 달고 나머지는 기본값 0이라 `RowBuildError`로 저장이 막혔다.
    """
    from oinkoink_ai.store.rows import build_result_rows

    run, deps = jeju_run
    llm = RecordedLLM(load_record=lambda bundle_id: read_record(deps.store, NV, 0, bundle_id))

    result, _ = rerun_notice(run.result, _rerun_deps(deps.store, llm), rule_revision=2)

    rows = build_result_rows(result)
    assert rows.rule_revision == 2
    stamped = [
        obj
        for name in type(result).model_fields
        if name not in ("notice_version", "document", "clause", "change_summary")
        for obj in getattr(result, name)
    ]
    assert stamped and {obj.rule_revision for obj in stamped} == {2}


def _docs_llm(store):
    """서류 묶음 기록만 돌려주고, 부른 묶음 id를 남긴다."""
    from oinkoink_ai.worker.llm_cache import find_bundle_id

    llm = RecordedLLM(load_record=lambda bundle_id: read_record(store, NV, 0, bundle_id))
    called: list[str] = []
    parse = llm.parse

    def capture(**kwargs):
        called.append(find_bundle_id(kwargs["messages"][0]["content"]))
        return parse(**kwargs)

    llm.parse = capture
    return llm, called


def _without_revision(objects) -> list[dict]:
    return [o.model_dump(mode="json", exclude={"rule_revision"}) for o in objects]


def test_rerun_docs_calls_only_doc_bundles_and_keeps_other_objects(jeju_run) -> None:
    """652: 서류 묶음만 부르고 규칙·일정·모집단위 등은 공개 차수 그대로, 차수는 새 값이다."""
    from oinkoink_ai.store.rows import build_result_rows
    from oinkoink_ai.worker.reextract_docs import rerun_docs

    run, deps = jeju_run
    public = run.result
    llm, called = _docs_llm(deps.store)

    result, report = rerun_docs(public, _rerun_deps(deps.store, llm), rule_revision=2)

    assert called and all(bundle_id.startswith("DOC-") for bundle_id in called)
    assert [b["bundle_id"] for b in report["bundles"]] == called
    for name in ("rule", "schedule_item", "recruit_unit", "conversion_rule", "apply_track"):
        assert _without_revision(getattr(result, name)) == _without_revision(getattr(public, name))
    assert _without_revision(result.doc_requirement) == _without_revision(public.doc_requirement)
    assert result.document == public.document
    assert build_result_rows(result).rule_revision == 2
    doc_ids = {d.doc_requirement_id for d in result.doc_requirement}
    linked = {i for a in result.notice_action for i in a.doc_requirement_ids or []}
    assert linked <= doc_ids


def test_rerun_docs_dry_run_lists_doc_bundles_without_calling(jeju_run) -> None:
    from oinkoink_ai.worker.reextract_docs import rerun_docs

    run, deps = jeju_run
    llm, called = _docs_llm(deps.store)
    dry = replace(_rerun_deps(deps.store, llm), dry_run=True)

    result, report = rerun_docs(run.result, dry, rule_revision=0)

    assert called == [] and result is run.result
    ids = [b["bundle_id"] for b in report["bundles"]]
    assert ids and all(i.startswith("DOC-") for i in ids)
    assert all(b["chars"] > 0 for b in report["bundles"])


def test_rerun_docs_keeps_saved_clause_text(jeju_run) -> None:
    """652: 이미 저장된 조항은 공개 차수 원문을 쓴다.

    GH 839: 지금 코드로 다시 파싱한 표 행 글이 저장된 같은 id 조항과 달라 저장이 막혔다
    (`조항 …의 원문이 이전 차수와 다릅니다`). 새 조항만 다시 파싱한 것을 쓴다.
    """
    from oinkoink_ai.worker.reextract_docs import rerun_docs

    run, deps = jeju_run
    saved = run.result.clause[0].model_copy(update={"text": "저장된 원문", "text_hash": "s" * 64})
    public = run.result.model_copy(update={"clause": [saved, *run.result.clause[2:]]})
    llm, _ = _docs_llm(deps.store)

    result, _ = rerun_docs(public, _rerun_deps(deps.store, llm), rule_revision=2)

    by_id = {c.clause_id: c for c in result.clause}
    assert by_id[saved.clause_id].text == "저장된 원문"
    assert run.result.clause[1].clause_id in by_id  # 공개 차수에 없던 조항은 새로 파싱한 것


def test_rerun_docs_stops_when_tracks_differ(jeju_run) -> None:
    """다시 만든 신청 경로 id가 공개 차수와 다르면 서류 경로가 다른 경로에 붙으니 멈춘다."""
    from oinkoink_ai.worker.reextract_docs import TrackMismatchError, rerun_docs

    run, deps = jeju_run
    track = run.result.apply_track[0].model_copy(update={"apply_track_id": "AT-other-01"})
    public = run.result.model_copy(update={"apply_track": [track, *run.result.apply_track[1:]]})
    llm, called = _docs_llm(deps.store)

    with pytest.raises(TrackMismatchError):
        rerun_docs(public, _rerun_deps(deps.store, llm), rule_revision=2)
    assert called == []


def test_rerun_reports_bundles_whose_text_changed(jeju_run) -> None:
    run, deps = jeju_run
    records = {"B04": read_record(deps.store, NV, 0, "B04")}
    dry = _rerun_deps(deps.store, RecordedLLM(load_record=lambda _: None))
    _, report = rerun_notice(run.result, replace(dry, dry_run=True), rule_revision=0)

    assert list_changed_bundles(report, records) == []
    records["B04"] = records["B04"] | {"text_sha256": "0" * 64}
    assert list_changed_bundles(report, records) == ["B04"]
    assert list_changed_bundles(report, {"B04": {"attempts": []}}) == []  # 해시 없는 옛 기록


def test_plan_finds_shape_bundles_with_records_and_credits(jeju_run) -> None:
    run, deps = jeju_run
    rule = next(
        r for r in run.result.rule if read_bundle_id(r.rule_id) == "B07" and r.method == "ENGINE"
    )
    house = {"cmp": "==", "left": {"user": "owns_house"}, "right": {"const": False}}
    dumped = rule.model_dump(mode="json", by_alias=True)
    unsupported = Rule.model_validate(dumped | {"method": "UNSUPPORTED", "condition": house})
    result = run.result.model_copy(update={"rule": [unsupported]})

    planned = plan_notice(result, deps.store)

    assert planned is not None and planned.bundles == ["B07"] and planned.has_records
    record = read_record(deps.store, NV, 0, "B07")
    assert planned.est_credits == estimate_record_credits(record) > 0
    assert plan_notice(result, MemoryObjectStore()).missing_records == ["B07"]
    assert plan_notice(run.result.model_copy(update={"rule": []}), deps.store) is None


def test_estimate_record_credits_uses_last_attempt() -> None:
    record = {
        "attempts": [
            {"usage": {"input_tokens": 1, "output_tokens": 1}},
            {"usage": {"input_tokens": 30_000, "output_tokens": 10_000}},
        ]
    }
    # (30k × 20 + 10k × 100) / 1k = 1,600, 잘림 여유 1.5배
    assert estimate_record_credits(record) == 2400
    # 토큰이 없는 기록(배치 회차·캐시 재사용)은 묶음 하나 기본값
    assert estimate_record_credits({"attempts": []}) == 2500
    zero = {"attempts": [{"usage": {"input_tokens": 0, "output_tokens": 0}}]}
    assert estimate_record_credits(zero) == 2500
