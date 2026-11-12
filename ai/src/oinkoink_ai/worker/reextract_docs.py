"""서류만 다시 부르기(S15P31A303-652).

공개 차수의 규칙·일정·모집단위·공고 행동은 그대로 두고 서류 묶음(`DOC-`)만 GMS로 부른다.
손으로 적재한 공개 차수는 S3 처리 기록이 없어 `reextract`(500)로 일부 묶음만 다시 부를 수 없다.
서류는 서류 묶음에서만 나오므로, 공개 차수의 나머지 객체를 그대로 두면 처리 기록이 필요 없다.

- 입력: 공개 차수의 문서 행과 S3 원본·파싱(`build_source_from_revision`). 파싱·준비·묶기는
  파이프라인과 같다(`prepare_notice`). Upstage는 부르지 않는다.
- 서류 호출: 배점·순위 항목은 공개 차수 규칙에서 만든다(398·652).
- 마무리: 공개 차수의 일정·모집단위·선정방식과 규칙으로 `finish_notice_docs`를 돈다(단계 옮기기·
  순위 연결·양식 연결). 공고 행동은 공개 차수 것을 두고 서류 잇기만 새 서류로 다시 한다.
- 안전장치: 다시 만든 신청 경로 id가 공개 차수와 다르면 멈춘다(서류 경로가 다른 경로에 붙는다).
"""

from __future__ import annotations

from dataclasses import replace
from typing import Any

from oinkoink_ai.extract import extract_documents, relabel_clause_kinds
from oinkoink_ai.extract.bundles import DOC_BUNDLE_PREFIX
from oinkoink_ai.extract.schedule_pattern import build_schedule_pattern
from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.validate.checks import create_doc_validator
from oinkoink_ai.validate.notice_data import NoticeData
from oinkoink_ai.validate.notice_docs import finish_notice_docs, set_action_doc_ids
from oinkoink_ai.worker.pipeline import (
    CreditLimitExceededError,
    NoticeRunResult,
    PipelineDeps,
    list_points_lines,
    list_rank_lines,
    prepare_notice,
)
from oinkoink_ai.worker.reextract import build_source_from_revision, keep_public_fields


class TrackMismatchError(RuntimeError):
    """다시 만든 신청 경로가 공개 차수와 다르다. 서류 경로를 맞출 수 없어 멈춘다."""


def rerun_docs(
    public: ExtractionResult, deps: PipelineDeps, *, rule_revision: int
) -> tuple[ExtractionResult, dict[str, Any]]:
    """서류 묶음만 다시 불러 서류를 바꾼 차수를 만든다. `deps.dry_run`이면 서류 묶음표만 낸다.

    결과는 공개 차수에서 서류·공고 행동의 서류 잇기·절차 유형·조항만 바뀌고 차수는 `rule_revision`
    이다. dry-run이면 공개 차수 그대로와 보고를 돌려준다(GMS 0).
    """
    source = replace(build_source_from_revision(public, deps.store), rule_revision=rule_revision)
    prepared = prepare_notice(source, deps)
    if isinstance(prepared, NoticeRunResult):
        raise RuntimeError(f"{source.notice_version_id} 준비 실패: {prepared.reason}")
    _check_tracks(prepared.prep.apply_tracks, public)
    bundles = [
        b
        for b in prepared.bundles
        if b.bundle_id.startswith(DOC_BUNDLE_PREFIX) and b.is_extract_target
    ]
    report = prepared.report
    report["bundles"] = [
        {"bundle_id": b.bundle_id, "section_path": b.section_path, "chars": len(b.text or "")}
        for b in bundles
    ]
    if deps.dry_run:
        return public, report

    rules = public.rule
    validate_docs = create_doc_validator(prepared.sources)
    results = []
    spent = 0
    for bundle in bundles:
        if spent >= prepared.credit_limit:
            raise CreditLimitExceededError(
                f"{spent}/{prepared.credit_limit} (다음 묶음 {bundle.bundle_id})", spent
            )
        docs = extract_documents(
            bundle,
            llm=deps.llm,
            model=deps.model,
            notice_version_id=source.notice_version_id,
            validate=validate_docs,
            track_lines=prepared.track_lines,
            points_lines=list_points_lines(rules),
            rank_lines=list_rank_lines(rules),
            max_attempts=deps.max_attempts,
        )
        spent += docs.est_credits
        results.append(docs)

    data = NoticeData(
        recruit_units=list(public.recruit_unit),
        schedule_items=list(public.schedule_item),
        selection_methods=list(public.selection_method),
    )
    clauses = [clause for _, parsed in prepared.parsed for clause in parsed.clauses]
    finish_notice_docs(
        results,
        data,
        rules=rules,
        documents=[*prepared.documents, *source.extra_documents],
        clauses=clauses,
        prep=prepared.prep,
    )
    pattern = build_schedule_pattern(
        source.supply_frame,
        public.schedule_item,
        data.doc_requirements,
        [clause.text for clause in clauses],
    )
    version = public.notice_version[0].model_copy(update={"rule_revision": rule_revision})
    # 조항은 「처음 생긴 차수」다. 저장이 이미 있는 조항은 다시 넣지 않으므로 지금 차수를 단다.
    # 이미 저장된 id는 공개 차수 원문을 쓴다. 그 뒤 파싱·표 렌더링이 바뀌면 같은 id라도 글이 달라
    # 저장이 막힌다(GH 839 「조항 …의 원문이 이전 차수와 다릅니다」). 새 id만 다시 파싱한 것을 쓴다
    saved = {c.clause_id: c for c in public.clause}
    fresh = [
        saved.get(c.clause_id, c).model_copy(update={"rule_revision": rule_revision})
        for c in relabel_clause_kinds(clauses, prepared.bundles)
    ]
    made = public.model_copy(
        update={
            "notice_version": [version],
            "clause": fresh,
            "doc_requirement": data.doc_requirements,
            "notice_action": set_action_doc_ids(public.notice_action, data.doc_requirements),
        }
    )
    result = keep_public_fields(made, public)
    # 절차 유형은 서류 단계를 본다(REVIEW 서류가 생기면 바뀔 수 있다)
    stamped = result.notice_version[0].model_copy(
        update={"schedule_pattern": pattern.schedule_pattern}
    )
    report.update(est_credits=spent, notice_marks=[*data.marks, *pattern.marks])
    return result.model_copy(update={"notice_version": [stamped]}), report


def _check_tracks(tracks: list[Any], public: ExtractionResult) -> None:
    made = sorted(t.apply_track_id for t in tracks)
    expected = sorted(t.apply_track_id for t in public.apply_track)
    if made != expected:
        raise TrackMismatchError(f"신청 경로가 공개 차수와 다름: {made} ≠ {expected}")
