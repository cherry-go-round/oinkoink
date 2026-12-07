"""범용 LLM 모델별 판정 비교(546). 공고 글 + 사람 정보를 범용 LLM에 주고 판정을 받아 채점한다.

모델마다 같은 사례·같은 칸으로 견준다. 평가셋(`ai/eval/cases/`)의 사례마다
공고 글(파싱한 조항, `<글 폴더>/<공고 버전>.md`)·사람 정보·판정일·경로 목록을 주고, 구조화 출력으로
경로별 결과·순위·물을 칸을 받는다. 채점 칸은 평가 실행기(171)와 같고 집계는 `summarize_scores`를
그대로 쓴다. 우리 쪽 값은 평가 보고서(`--ours`)에서 같은 사례만 골라 나란히 둔다.

    cd ai
    uv run --env-file .env python -m oinkoink_ai.evaluation.direct_judge \\
        --texts-dir <글 폴더> --out-dir <기록 폴더> --model gpt-6.1-sol [--dry-run]

- GMS OpenAI 호환 주소(`GMS_BASE_URL` + `/api.openai.com/v1/chat/completions`)를 부른다. 키는
  `GMS_API_KEY`이고 출력하지 않는다. 재시도하지 않는다(중복 과금 방지).
- 응답은 `<기록 폴더>/<모델>/<사례>.json`에 남긴다. 같은 모델·지시·입력이면 다시 부르지 않는다.
- `--max-calls`·`--max-credits`: 새로 부른 호출 수·실제 크레딧 합이 닿으면 멈춘다.
- 크레딧은 GMS 요율(1k 토큰당, `--rate-in`·`--rate-out`)로 계산한 추정값이다.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
import time
import urllib.error
import urllib.request
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from oinkoink_ai.evaluation.runner import DEFAULT_EVAL_DIR, ORDER, list_cases, summarize_scores

CATALOG_PATH = Path(__file__).parents[1] / "catalog" / "column_catalog.json"
# 지시문 본문. 줄이 길어 파일로 둔다({member_fields}·{column_lines}를 채운다)
SYSTEM_PROMPT_PATH = Path(__file__).with_name("direct_judge_system.md")
RESULTS = ["ELIGIBLE", "INELIGIBLE", "NEEDS_INPUT", "NEEDS_REVIEW"]
REASONS = [
    "FIELD_MISSING",
    "USER_UNKNOWN",
    "HISTORY_NOT_SET",
    "CLAUSE_CONFLICT",
    "REF_UNRESOLVED",
    "NO_EVIDENCE",
    "BASE_DATE_UNKNOWN",
    "UNSUPPORTED",
    "EXTERNAL_DEPENDENCY",
]
APPLICANT_LABELS = {
    "YOUTH": "청년",
    "STUDENT": "대학생",
    "JOB_SEEKER": "취업준비생",
    "NEWLYWED": "신혼부부(예비신혼부부 포함)",
    "SINGLE_PARENT": "한부모가족",
    "ELDERLY": "고령자",
    "GENERAL": "일반(계층 구분 없는 일반 신청자)",
    "OTHER": "그 밖(공고가 정한 대상 계층, 이름 없는 경우)",
}
SUPPLY_LABELS = {
    "GENERAL": "일반공급",
    "PRIORITY": "우선공급",
    "VULNERABLE": "주거약자용",
    "OTHER": "그 밖 공급",
}
MEMBER_FIELDS = (
    "birth_date(생년월일), is_resident_together(신청자와 같은 주민등록등본에 함께 삶), "
    "monthly_income(월평균소득, 원), total_assets(총자산, 원), car_value(자동차가액, 원), "
    "owns_house(주택 소유), is_adopted(입양), adoption_date(입양일)"
)
DEFAULT_CHARS_PER_TOKEN = 1.3  # 한국어 공고 글. 첫 호출 뒤 실측으로 다시 본다
DEFAULT_OUTPUT_TOKENS = 3000  # 추론 포함


@dataclass(frozen=True)
class ModelRate:
    """GMS 크레딧 요율(1k 토큰당)."""

    input_per_1k: float
    output_per_1k: float

    def compute_credits(self, usage: dict[str, Any]) -> float:
        prompt = usage.get("prompt_tokens") or 0
        completion = usage.get("completion_tokens") or 0
        return round((prompt * self.input_per_1k + completion * self.output_per_1k) / 1000, 1)


type CallModel = Callable[[str, str, str, dict[str, Any]], dict[str, Any]]


# ---- 표본 --------------------------------------------------------------------


def select_cases(
    cases: Sequence[dict[str, Any]],
    *,
    per_product: int | None = None,
    case_ids: Sequence[str] | None = None,
) -> list[dict[str, Any]]:
    """표본. `case_ids`면 그 사례들(사례 순서), 아니면 상품마다 첫 공고에서 함정 → 지원 가능 순으로
    번갈아 `per_product`건. `per_product`도 없으면 전체."""
    if case_ids:
        wanted = set(case_ids)
        return [c for c in cases if c["case_id"] in wanted]
    if per_product is None:
        return list(cases)
    by_product: dict[str, list[dict[str, Any]]] = {}
    for case in cases:
        by_product.setdefault(case["product_key"], []).append(case)
    picked: list[dict[str, Any]] = []
    for product_cases in by_product.values():
        first_notice = product_cases[0]["notice_version_id"]
        pool = [c for c in product_cases if c["notice_version_id"] == first_notice]
        traps = [c for c in pool if c.get("trap")]
        eligible = [
            c for c in pool if not c.get("trap") and c["expected"]["notice"]["result"] == "ELIGIBLE"
        ]
        rest = [c for c in pool if c not in traps and c not in eligible]
        queues = [traps, eligible, rest]
        chosen: list[dict[str, Any]] = []
        while len(chosen) < per_product and any(queues):
            for queue in queues:
                if queue and len(chosen) < per_product:
                    chosen.append(queue.pop(0))
        picked.extend(chosen)
    return picked


# ---- 지시문 ------------------------------------------------------------------


def build_track_key(expected_track: dict[str, Any]) -> str:
    return f"{expected_track['applicant_type']}/{expected_track['supply_class'] or '*'}"


def load_column_labels(path: Path = CATALOG_PATH) -> dict[str, str]:
    """카탈로그 칸 이름 → 「한국어 이름 (값 형식·선택지)」."""
    data = json.loads(path.read_text(encoding="utf-8"))
    labels: dict[str, str] = {}
    for column in data["columns"]:
        value = column.get("value") or {}
        kind = value.get("type")
        options = value.get("option_labels") or {}
        detail = ", ".join(f"{k}={v}" for k, v in options.items()) if options else ""
        parts = [p for p in (kind, detail) if p]
        name = column.get("name") or ""
        labels[column["key"]] = f"{name} ({'; '.join(parts)})" if parts else name
    return labels


def build_system_prompt(columns: dict[str, str]) -> str:
    column_lines = "\n".join(f"- {key}: {label}" for key, label in columns.items())
    template = SYSTEM_PROMPT_PATH.read_text(encoding="utf-8")
    return template.format(member_fields=MEMBER_FIELDS, column_lines=column_lines)


def build_user_prompt(case: dict[str, Any], notice_text: str) -> str:
    tracks = [
        f"- {build_track_key(t)}: 신청 계층 "
        + APPLICANT_LABELS.get(t["applicant_type"], t["applicant_type"])
        + (
            f", {SUPPLY_LABELS.get(t['supply_class'], t['supply_class'])}"
            if t["supply_class"]
            else ", 공급 구분 상관없음(공고의 해당 공급)"
        )
        for t in case["expected"]["tracks"]
    ]
    person = {
        k: v
        for k, v in case["person"].items()
        if k in ("facts", "unknown_fields", "not_applicable_fields", "members", "history")
    }
    return "\n".join(
        [
            f"사례: {case['case_id']}",
            f"판정하는 날: {case['judge_date']}",
            "판정할 경로:",
            *tracks,
            "사람 정보:",
            json.dumps(person, ensure_ascii=False, indent=1),
            "",
            "공고 원문:",
            notice_text,
        ]
    )


def build_messages(
    case: dict[str, Any], notice_text: str, columns: dict[str, str] | None = None
) -> tuple[str, str]:
    return (
        build_system_prompt(load_column_labels() if columns is None else columns),
        build_user_prompt(case, notice_text),
    )


def build_response_schema(case: dict[str, Any]) -> dict[str, Any]:
    nullable_int = {"type": ["integer", "null"]}
    reason = {"type": ["string", "null"], "enum": [*REASONS, None]}
    track = {
        "type": "object",
        "additionalProperties": False,
        "required": [
            "track_key",
            "result",
            "best_rank",
            "rank_groups",
            "expected_rank",
            "main_reason",
            "fields_to_ask",
            "evidence_pages",
            "why",
        ],
        "properties": {
            "track_key": {
                "type": "string",
                "enum": [build_track_key(t) for t in case["expected"]["tracks"]],
            },
            "result": {"type": "string", "enum": RESULTS},
            "best_rank": nullable_int,
            "rank_groups": {
                "type": "array",
                "items": {
                    "type": "object",
                    "additionalProperties": False,
                    "required": ["rank", "result"],
                    "properties": {
                        "rank": {"type": "integer"},
                        "result": {"type": "string", "enum": RESULTS},
                    },
                },
            },
            "expected_rank": nullable_int,
            "main_reason": reason,
            "fields_to_ask": {
                "type": "array",
                "items": {
                    "type": "object",
                    "additionalProperties": False,
                    "required": ["who", "field"],
                    "properties": {"who": {"type": "string"}, "field": {"type": "string"}},
                },
            },
            "evidence_pages": {"type": "array", "items": {"type": "integer"}},
            "why": {"type": "string"},
        },
    }
    return {
        "type": "object",
        "additionalProperties": False,
        "required": ["tracks", "summary"],
        "properties": {"tracks": {"type": "array", "items": track}, "summary": {"type": "string"}},
    }


# ---- 채점 --------------------------------------------------------------------


def score_direct_case(case: dict[str, Any], output: dict[str, Any] | None) -> dict[str, Any]:
    """LLM 답을 평가 실행기 `score_case`와 같은 모양의 행으로 채점한다."""
    row: dict[str, Any] = {"case_id": case["case_id"], "trap": case.get("trap"), "diffs": []}
    if output is None:
        row["failed"] = "응답 없음"
        return row
    expected = case["expected"]
    answers = {t.get("track_key"): t for t in output.get("tracks") or []}
    members = {m["member_id"]: m["relation"] for m in case["person"]["members"]}
    row["tracks"] = [
        _score_direct_track(exp, answers.get(build_track_key(exp)), members, row["diffs"])
        for exp in expected["tracks"]
    ]
    actual = [t["actual_result"] for t in row["tracks"] if t["matched"]]
    notice_result = min(actual, key=ORDER.__getitem__) if actual else None
    row["notice"] = {"expected": expected["notice"]["result"], "actual": notice_result}
    if notice_result != expected["notice"]["result"]:
        row["diffs"].append(f"공고 대표 {expected['notice']['result']} ≠ {notice_result}")
    row["wrong_eligible_notice"] = (
        notice_result == "ELIGIBLE" and expected["notice"]["result"] != "ELIGIBLE"
    )
    return row


def _score_direct_track(
    exp: dict[str, Any],
    answer: dict[str, Any] | None,
    members: dict[str, str],
    diffs: list[str],
) -> dict[str, Any]:
    label = build_track_key(exp)
    out: dict[str, Any] = {"label": label, "candidates": int(answer is not None)}
    if answer is None:
        diffs.append(f"{label}: 맞는 경로 없음")
        out["matched"] = False
        return out
    result = answer.get("result")
    out.update(matched=True, expected_result=exp["result"], actual_result=result)
    actual_ranks = {str(g["rank"]): g["result"] for g in answer.get("rank_groups") or []}
    best_rank = answer.get("best_rank") if result != "INELIGIBLE" else None
    checks = {
        "result": (exp["result"], result),
        "best_rank": (exp["best_rank"], best_rank) if exp["ranks"] is not None else None,
        "main_reason": (exp["main_reason"], answer.get("main_reason"))
        if exp["main_reason"]
        else None,
        "expected_rank": (exp["expected_rank"], answer.get("expected_rank"))
        if exp["expected_rank"] is not None
        else None,
        "fields_to_ask": (sorted(exp["fields_to_ask"]), _list_asked_fields(answer, members))
        if exp["fields_to_ask"] is not None
        else None,
    }
    for name, pair in checks.items():
        if pair is None:
            continue
        out[name] = pair[0] == pair[1]
        if not out[name]:
            diffs.append(f"{label} {name}: {pair[0]} ≠ {pair[1]}")
    if exp["ranks"] is not None:
        rank_ok = all(actual_ranks.get(k) == v for k, v in exp["ranks"].items())
        out["ranks"] = rank_ok
        if not rank_ok:
            diffs.append(f"{label} ranks: {exp['ranks']} ≠ {actual_ranks}")
        out["wrong_eligible_rank"] = any(
            actual_ranks.get(k) == "ELIGIBLE" and v != "ELIGIBLE" for k, v in exp["ranks"].items()
        )
    out["wrong_eligible_track"] = result == "ELIGIBLE" and exp["result"] != "ELIGIBLE"
    out["wrong_no_match_track"] = False  # 식별 단계가 없다
    out["exact"] = out["result"] and out.get("best_rank", True)
    return out


def _list_asked_fields(answer: dict[str, Any], members: dict[str, str]) -> list[str]:
    asked = set()
    for ask in answer.get("fields_to_ask") or []:
        who, field = ask.get("who"), ask.get("field")
        asked.add(field if who in (None, "SELF") else f"{members.get(who, who)}.{field}")
    return sorted(asked)


# ---- 실행 --------------------------------------------------------------------


def estimate_credits(
    chars: int,
    rate: ModelRate,
    *,
    chars_per_token: float = DEFAULT_CHARS_PER_TOKEN,
    output_tokens: int = DEFAULT_OUTPUT_TOKENS,
) -> float:
    return round(
        (chars / chars_per_token * rate.input_per_1k + output_tokens * rate.output_per_1k) / 1000,
        1,
    )


def run_direct_judge(
    cases: Sequence[dict[str, Any]],
    texts_dir: Path,
    out_dir: Path,
    model: str,
    rate: ModelRate,
    *,
    call: CallModel,
    dry_run: bool = False,
    max_calls: int | None = None,
    max_credits: float | None = None,
    chars_per_token: float = DEFAULT_CHARS_PER_TOKEN,
    columns: dict[str, str] | None = None,
) -> dict[str, Any]:
    """사례마다 지시문을 만들어 부르고(기록이 있으면 재사용) 채점한다. 보고서 dict를 돌려준다."""
    labels = load_column_labels() if columns is None else columns
    record_dir = out_dir / model
    rows: list[dict[str, Any]] = []
    scored_cases: list[dict[str, Any]] = []
    inputs: list[dict[str, Any]] = []
    calls = reused = 0
    credits = 0.0
    seconds = 0.0
    stopped: str | None = None
    for case in cases:
        text = (texts_dir / f"{case['notice_version_id']}.md").read_text(encoding="utf-8")
        system, user = build_messages(case, text, labels)
        schema = build_response_schema(case)
        chars = len(system) + len(user)
        estimate = estimate_credits(chars, rate, chars_per_token=chars_per_token)
        inputs.append({"case_id": case["case_id"], "chars": chars, "estimated_credits": estimate})
        if dry_run:
            continue
        key = hashlib.sha256(
            json.dumps([model, system, user, schema], ensure_ascii=False).encode()
        ).hexdigest()
        path = record_dir / f"{case['case_id']}.json"
        record = json.loads(path.read_text(encoding="utf-8")) if path.exists() else None
        if record is None or record.get("key") != key:
            if max_calls is not None and calls >= max_calls:
                stopped = "max_calls"
                break
            if max_credits is not None and credits >= max_credits:
                stopped = "max_credits"
                break
            response = call(model, system, user, schema)
            record = {
                "case_id": case["case_id"],
                "model": model,
                "key": key,
                "chars": chars,
                "estimated_credits": estimate,
                "credits": rate.compute_credits(response.get("usage") or {}),
                **response,
            }
            record_dir.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")
            calls += 1
            credits += record["credits"]
        else:
            reused += 1
        seconds += record.get("seconds") or 0
        row = score_direct_case(case, record.get("output"))
        row["credits"] = record["credits"]
        row["seconds"] = record.get("seconds")
        rows.append(row)
        scored_cases.append(case)
    return {
        "model": model,
        "cases": [c["case_id"] for c in cases],
        "inputs": inputs,
        "estimated_credits": round(sum(i["estimated_credits"] for i in inputs), 1),
        "calls": calls,
        "reused": reused,
        "credits": round(credits, 1),
        "credits_all": round(sum(r["credits"] for r in rows), 1),
        "seconds_all": round(seconds, 1),
        "stopped": stopped,
        "stats": summarize_scores(scored_cases, rows) if rows else {},
        "rows": rows,
    }


def summarize_ours(
    cases: Sequence[dict[str, Any]], eval_report: dict[str, Any]
) -> dict[str, dict[str, int]]:
    """평가 보고서(우리 파이프라인)에서 같은 사례만 골라 같은 표로 센다."""
    rows = {row["case_id"]: row for row in eval_report["cases"]}
    picked = [c for c in cases if c["case_id"] in rows]
    return summarize_scores(picked, [rows[c["case_id"]] for c in picked])


def call_gms_chat(
    base_url: str, api_key: str, timeout: float = 900.0
) -> CallModel:  # pragma: no cover - 네트워크
    """GMS OpenAI 호환 chat completions를 부르는 함수. 재시도하지 않는다."""
    url = base_url.rstrip("/") + "/api.openai.com/v1/chat/completions"

    def call(model: str, system: str, user: str, schema: dict[str, Any]) -> dict[str, Any]:
        body = {
            "model": model,
            "messages": [
                {"role": "developer", "content": system},
                {"role": "user", "content": user},
            ],
            "response_format": {
                "type": "json_schema",
                "json_schema": {"name": "judgment", "strict": True, "schema": schema},
            },
        }
        request = urllib.request.Request(
            url,
            data=json.dumps(body).encode("utf-8"),
            headers={"Content-Type": "application/json", "Authorization": f"Bearer {api_key}"},
        )
        started = time.monotonic()
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                data = json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as error:
            detail = error.read().decode("utf-8", "replace")[:500]
            return {"error": f"HTTP {error.code}: {detail}", "seconds": time.monotonic() - started}
        elapsed = round(time.monotonic() - started, 1)
        choice = data["choices"][0]
        output = None
        error_text = None
        try:
            output = json.loads(choice["message"].get("content") or "")
        except json.JSONDecodeError as error:
            error_text = f"JSON: {error}"
        return {
            "output": output,
            "error": error_text,
            "usage": data.get("usage") or {},
            "finish_reason": choice.get("finish_reason"),
            "seconds": elapsed,
        }

    return call


def call_gms_gemini(
    base_url: str, api_key: str, timeout: float = 900.0
) -> CallModel:  # pragma: no cover - 네트워크
    """GMS Gemini generateContent를 부르는 함수(JSON Schema 구조화 출력). 재시도하지 않는다.

    GMS는 Gemini를 OpenAI 호환 주소로 받지 않고(401), 모델 목록도 주지 않는다. 키는 `key` 쿼리다.
    출력 토큰은 답(`candidatesTokenCount`)과 생각(`thoughtsTokenCount`)을 더한다.
    """
    root = base_url.rstrip("/") + "/generativelanguage.googleapis.com/v1beta/models"

    def call(model: str, system: str, user: str, schema: dict[str, Any]) -> dict[str, Any]:
        body = {
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": [{"role": "user", "parts": [{"text": user}]}],
            "generationConfig": {
                "responseMimeType": "application/json",
                "responseJsonSchema": schema,
            },
        }
        request = urllib.request.Request(
            f"{root}/{model}:generateContent?key={api_key}",
            data=json.dumps(body).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        started = time.monotonic()
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                data = json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as error:
            detail = error.read().decode("utf-8", "replace")[:500].replace(api_key, "***")
            return {"error": f"HTTP {error.code}: {detail}", "seconds": time.monotonic() - started}
        elapsed = round(time.monotonic() - started, 1)
        meta = data.get("usageMetadata") or {}
        usage = {
            "prompt_tokens": meta.get("promptTokenCount") or 0,
            "completion_tokens": (meta.get("candidatesTokenCount") or 0)
            + (meta.get("thoughtsTokenCount") or 0),
        }
        candidate = (data.get("candidates") or [{}])[0]
        text = "".join(p.get("text", "") for p in (candidate.get("content") or {}).get("parts", []))
        output = None
        error_text = None
        try:
            output = json.loads(text)
        except json.JSONDecodeError as error:
            error_text = f"JSON: {error}"
        return {
            "output": output,
            "error": error_text,
            "usage": usage,
            "finish_reason": candidate.get("finishReason"),
            "seconds": elapsed,
        }

    return call


def main(argv: list[str] | None = None) -> int:  # pragma: no cover - 실행 진입점
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--texts-dir", type=Path, required=True, help="<공고 버전>.md 폴더")
    parser.add_argument("--out-dir", type=Path, required=True)
    parser.add_argument("--model", required=True)
    parser.add_argument("--eval-dir", type=Path, default=DEFAULT_EVAL_DIR)
    parser.add_argument("--per-product", type=int, default=2)
    parser.add_argument("--cases", nargs="*", help="이 사례들만(표본 대신)")
    parser.add_argument("--all", action="store_true", help="평가셋 전체")
    parser.add_argument("--dry-run", action="store_true", help="부르지 않고 입력 크기·예상 크레딧")
    parser.add_argument("--max-calls", type=int)
    parser.add_argument("--max-credits", type=float)
    parser.add_argument("--rate-in", type=float, default=20.0, help="입력 1k 토큰당 크레딧")
    parser.add_argument("--rate-out", type=float, default=100.0, help="출력 1k 토큰당 크레딧")
    parser.add_argument("--chars-per-token", type=float, default=DEFAULT_CHARS_PER_TOKEN)
    parser.add_argument("--ours", type=Path, help="같은 사례를 나란히 둘 평가 보고서 JSON")
    args = parser.parse_args(argv)

    cases = select_cases(
        list_cases(args.eval_dir),
        per_product=None if args.all else args.per_product,
        case_ids=args.cases,
    )
    call: CallModel
    if args.dry_run:

        def call(*_: Any) -> dict[str, Any]:
            raise AssertionError("dry-run은 부르지 않는다")
    else:
        from oinkoink_ai.core.config import get_settings

        settings = get_settings()
        if settings.gms_api_key is None:
            print("GMS_API_KEY가 없습니다", file=sys.stderr)
            return 1
        base_url = (settings.gms_base_url or "").strip()
        if not base_url:
            print("GMS_BASE_URL이 없습니다", file=sys.stderr)
            return 1
        make_call = call_gms_gemini if args.model.startswith("gemini") else call_gms_chat
        call = make_call(base_url, settings.gms_api_key.get_secret_value())
    report = run_direct_judge(
        cases,
        args.texts_dir,
        args.out_dir,
        args.model,
        ModelRate(args.rate_in, args.rate_out),
        call=call,
        dry_run=args.dry_run,
        max_calls=args.max_calls,
        max_credits=args.max_credits,
        chars_per_token=args.chars_per_token,
    )
    if args.ours:
        report["ours"] = summarize_ours(cases, json.loads(args.ours.read_text(encoding="utf-8")))
    suffix = "dry-run" if args.dry_run else "report"
    path = args.out_dir / f"{args.model}.{suffix}.json"
    args.out_dir.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(
        json.dumps(
            {k: report[k] for k in ("model", "calls", "reused", "credits", "stopped")}
            | {"estimated_credits": report["estimated_credits"], "cases": len(cases)},
            ensure_ascii=False,
        )
    )
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
