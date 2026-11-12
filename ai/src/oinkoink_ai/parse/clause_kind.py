"""조항 종류 임시 분류(P3 ①, 코드 규칙). 확정 전 단계다.

분류 단위는 원래 묶음이고, 걸러 올리기(금지 문형·저가 모델, P3 ②)는 추출(226)이 묶음 단위로 해서
이 값을 덮어쓴다. 여기서는 Clause의 필수 칸을 채우려고 제목 경로 낱말만 본다.
조건·데이터 낱말이 둘 다 있으면 조건으로 둔다(애매하면 조건 쪽, 파이프라인 P3).
"""

import re

from oinkoink_ai.schema.codes import ClauseKind

# 낱말은 빈칸 없이 적고, 제목도 빈칸을 지우고 본다(613). SH·GH 공고는 「2 . 입 주 자 격 및 순 위」·
# 「1 공 급 개 요」처럼 글자 사이를 띄운다. 띄운 자격 장이 금지 문형으로만 조건이 되어 걸린 문장만
# 보냈다(SH 311965 B04: 703자, 자격 규칙 1개). 제목끼리는 이어 붙이지 않는다
_CONDITION_WORDS = (
    "자격",
    "소득",
    "자산",
    "주택소유",
    "무주택",
    # 640: LH 무주택 요건 표준 제목 「[주택 및 분양권등]」. 장 제목이 빠져 「공급대상」 장 아래로
    # 들어가면 DATA가 되어 무주택 규칙이 어느 묶음에서도 안 나왔다(LH 10년 평택·안성). 대괄호까지
    # 본다. 「￭ 주택 및 분양권등의 소유 기준일」(안내, 개발셋 54건)은 올리지 않는다
    "[주택및분양권",
    "배점",
    "선정기준",
    "입주자선정",
    "선정방법",
    "순위",
)
# 「모집개요」: SH 수요자맞춤형은 일정·공급·임대가격을 「1. 모집개요」에 둔다(596)
_DATA_WORDS = (
    "임대대상",
    "임대조건",
    "금액",
    "임대료",
    "보증금",
    "공급현황",
    "공급개요",
    "공급대상",
    "일정",
    "제출서류",
    "구비서류",
    "별표",
    "모집개요",
)
_BLANK = re.compile(r"\s+")


def classify_clause_kind(section_path: list[str]) -> ClauseKind:
    titles = "|".join(_BLANK.sub("", title) for title in section_path)
    if any(word in titles for word in _CONDITION_WORDS):
        return ClauseKind.CONDITION
    if any(word in titles for word in _DATA_WORDS):
        return ClauseKind.DATA
    return ClauseKind.GUIDE
