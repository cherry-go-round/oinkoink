"""조항 종류 임시 분류(P3 ①, 코드 규칙). 확정 전 단계다.

분류 단위는 원래 묶음이고, 걸러 올리기(금지 문형·저가 모델, P3 ②)는 추출(226)이 묶음 단위로 해서
이 값을 덮어쓴다. 여기서는 Clause의 필수 칸을 채우려고 제목 경로 낱말만 본다.
조건·데이터 낱말이 둘 다 있으면 조건으로 둔다(애매하면 조건 쪽, 파이프라인 P3).
"""

import re

from oinkoink_ai.schema.codes import ClauseKind

_CONDITION_WORDS = (
    "자격",
    "소득",
    "자산",
    "주택소유",
    "주택 소유",
    "무주택",
    "배점",
    "선정기준",
    "선정 기준",
    "입주자 선정",
    "입주자선정",
    "선정방법",
    "선정 방법",
    "순위",
)
_DATA_WORDS = (
    "임대대상",
    "임대 대상",
    "임대조건",
    "임대 조건",
    "금액",
    "임대료",
    "보증금",
    "공급현황",
    "공급 현황",
    "공급개요",
    "공급 개요",
    "공급대상",
    "공급 대상",
    "일정",
    "제출서류",
    "제출 서류",
    "구비서류",
    "별표",
)
# 빈칸을 지운 제목으로 보는 데이터 낱말(596). SH 수요자맞춤형은 일정·공급·임대가격을
# 「1. 모집개요」에 두고, 「1 . 모 집 개 요」처럼 글자 사이가 떨어지기도 한다. 다른 낱말까지
# 빈칸 없이 보면 조건 분류가 바뀌어(「2 . 입 주 자 격」) 재추출 범위가 커지므로 이 낱말만 본다
_COMPACT_DATA_WORDS = ("모집개요",)
_BLANK = re.compile(r"\s+")


def classify_clause_kind(section_path: list[str]) -> ClauseKind:
    joined = " ".join(section_path)
    if any(word in joined for word in _CONDITION_WORDS):
        return ClauseKind.CONDITION
    compact = _BLANK.sub("", joined)
    if any(word in joined for word in _DATA_WORDS) or any(
        word in compact for word in _COMPACT_DATA_WORDS
    ):
        return ClauseKind.DATA
    return ClauseKind.GUIDE
