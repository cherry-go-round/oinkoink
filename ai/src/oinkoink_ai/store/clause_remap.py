"""재적재 때 조항 id 다시 매기기(S15P31A303-525).

한 공고 버전의 조항(`source_evidence`)은 모든 차수가 같이 쓴다. 저장 코드는 같은 id의 글이 바뀌면
막는다(`notice_store._save_clauses`, 이전 차수 근거 보호). 파싱 후처리가 바뀐 뒤 다시 뽑은 결과는
조항 번호가 밀려 같은 id에 다른 글이 온다. 그래서 적재 전에 결과의 조항 id를 DB에 맞춰 다시 매긴다.

1. 같은 id, 같은 글(해시) → 그대로
2. 1에서 남지 않았고 DB에 같은 글이 하나뿐이며 그 DB id를 1에서 쓰지 않았으면 → 그 DB id(밀린 번호)
3. 나머지 → 새 id `<원래 id>-n<차수>`(문서 해시 칸을 지킨다)

같은 차수로 이미 적재한 뒤 다시 돌리면(verify) 0단계로 그때 붙인 새 id를 먼저 쓴다. 적재로 같은 글이
DB에 두 번(원래 id·새 id) 생겨도 적재 때와 같은 결과가 나온다(526).

결과 JSON 안에서 바뀐 id와 정확히 같은 문자열 값을 모두 바꾼다(근거 목록·부모 id·표 출처 등).
조항 원문 글은 문자열 비교 대상이 아니라 바뀌지 않는다. DB는 읽기만 하는 쪽이 넘긴다.
`reextract`는 저장·비교 전에 `remap_result_clause_ids`로 거친다(683).
"""

from __future__ import annotations

from collections import Counter
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any

from oinkoink_ai.schema.result import ExtractionResult


@dataclass
class RemapReport:
    """다시 매기기 결과. `mapping`은 바뀐 id만(원래 id → 새 id)."""

    kept: int = 0
    reused: int = 0
    added: int = 0
    mapping: dict[str, str] = field(default_factory=dict)


def remap_clause_ids(
    result: Mapping[str, Any], existing: Mapping[str, str], revision: int
) -> tuple[dict[str, Any], RemapReport]:
    """`existing`은 DB의 이 공고 버전 조항 {조항 id: text_hash}다. (새 결과, 보고)를 돌려준다."""
    clauses = result.get("clause") or []
    # 0단계: 이 차수로 이미 적재했으면 새 id(`-n<차수>`)가 같은 글로 DB에 있다. 그 id를 먼저 쓰고,
    # 「DB에 하나뿐」을 셀 때는 빼서 적재 전과 같은 결과가 나오게 한다(526, 적재 뒤 verify)
    loaded = {}
    for clause in clauses:
        cid, text_hash = clause["clause_id"], clause["text_hash"]
        fresh = f"{cid}-n{revision}"
        if existing.get(cid) != text_hash and existing.get(fresh) == text_hash:
            loaded[cid] = fresh
    loaded_ids = set(loaded.values())
    by_hash = Counter(h for cid, h in existing.items() if cid not in loaded_ids)
    unique_ids = {
        h: cid for cid, h in existing.items() if cid not in loaded_ids and by_hash[h] == 1
    }
    report = RemapReport()
    # 1단계: 같은 id·같은 글은 그대로 두고, 그 id는 다른 조항이 가져가지 못하게 잡아 둔다
    taken = {c["clause_id"] for c in clauses if existing.get(c["clause_id"]) == c["text_hash"]}
    taken |= loaded_ids
    new_ids = {c["clause_id"] for c in clauses}
    for clause in clauses:
        cid, text_hash = clause["clause_id"], clause["text_hash"]
        if existing.get(cid) == text_hash:
            report.kept += 1
            continue
        if cid in loaded:
            report.mapping[cid] = loaded[cid]
            report.added += 1
            continue
        target = unique_ids.get(text_hash)
        # 1단계에서 남지 않은 결과 조항은 모두 다른 id로 옮겨 가므로
        # 그 id를 다른 조항이 가져가도 겹치지 않는다
        if target is not None and target not in taken:
            taken.add(target)
            report.mapping[cid] = target
            report.reused += 1
            continue
        fresh = f"{cid}-n{revision}"
        if fresh in existing or fresh in new_ids:
            raise ValueError(f"새 조항 id {fresh}가 이미 있다")
        report.mapping[cid] = fresh
        report.added += 1
    return replace_clause_ids(result, report.mapping), report


def remap_result_clause_ids(
    result: ExtractionResult, existing: Mapping[str, str], revision: int
) -> tuple[ExtractionResult, RemapReport]:
    """`remap_clause_ids`를 추출 결과 모델에 쓴다. 객체의 차수는 바꾸지 않는다."""
    data, report = remap_clause_ids(result.model_dump(mode="json"), existing, revision)
    if not report.mapping:
        return result, report
    return ExtractionResult.model_validate(data), report


def replace_clause_ids(node: Any, mapping: Mapping[str, str]) -> Any:
    """`node` 안에서 `mapping`의 옛 id와 정확히 같은 문자열 값을 모두 새 id로 바꾼다."""
    if isinstance(node, dict):
        return {key: replace_clause_ids(value, mapping) for key, value in node.items()}
    if isinstance(node, list):
        return [replace_clause_ids(value, mapping) for value in node]
    if isinstance(node, str):
        return mapping.get(node, node)
    return node
