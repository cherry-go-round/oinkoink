"""제목 기호로 섹션 경로 세우기(P2 ③, 151 B6).

Upstage의 heading 분류는 같은 기호라도 들쭉날쭉해서 쓰지 않는다. 기호 순서로 단계를 정한다:
번호 장 `3.` > 기호 없는 큰 제목 > `4-2`·`3-1.`·`3-2-1.` > `가.`·`①`·`➜` > `(1)` > ○·■·￭·ㅇ·◎
> ▷·▶·【…】(> heading1으로 온 •).

번호 장은 번호 차례로 가른다(408). "5. 실종선고 절차가 진행 중인 사람"처럼 번호가 붙은 본문이
많아서다. heading1은 앞 장 번호보다 작지 않으면, paragraph는 바로 다음 번호일 때만 장이다.
번호 장의 길이는 뒤 괄호·콜론 뒤를 빼고 잰다. 점 없는 번호("4 신청자격", "04 | 공급 일정")와
로마숫자("Ⅱ 신청자격")도 장이다(511). 0으로 채운 번호의 0이 글자 O로 읽힌 "O5 신청접수 안내"(SH 2차
행복)와 paragraph로 온 "04 신청자격…"도 장이다(550). 앞 장을 점 없는 번호(heading1 "6 배점기준표")로
잡은 문서에서는 paragraph로 온 점 없는 번호 줄("7 신 청 절 차 및 신 청 방 법", GH 국민임대)도 바로
다음 번호면 장이다(656).

원문자 제목(①)이 열린 뒤 목록으로 온 다음 번호 줄(②)은 형제다(668). 제목 모양이면 제목으로 올리고,
정의·문장 줄("④ 고령자 : 65세 이상…")이면 그 줄만 형제 절로 두고 앞 절을 닫는다. 계층 목록 뒤의
공고 전체 안내·일정 그림이 마지막 계층 절에 묻히지 않는다(LH 과천 S12).

글머리 줄("- 분양권등의 경우"), 문장("… 신청할 수 없습니다."), 날짜, 서식 낱말("위 임 장"), 법령
조문, "것·:·%"가 든 항목 줄은 heading으로 와도 제목이 아니다(511). 기호 없는 큰 제목은 앞
제목에 따라 단계를 바꾼다(`_find_plain_level`).
"""

import re

from oinkoink_ai.parse.blocks import Block

_CHAPTER_LEVEL = 0
_PLAIN_LEVEL = 1
BOUNDARY_LEVEL = 5  # ○·■ 단계

# (기호 패턴, 단계, 이 Upstage 종류로 온 요소만 제목으로 볼 때 그 종류)
# "•"·가.·①·(1)은 목록 줄에도 흔해서 heading1으로 온 것만 제목으로 본다
_HEADING_LEVELS: list[tuple[re.Pattern[str], int, str | None]] = [
    (re.compile(r"^\s*\d+\s*-\s*\d+(?:\s*-\s*\d+)?\.?\s+\S"), 2, None),  # "4-2", "3-2-1."
    (re.compile(r"^\s*➜\s*\S"), 3, None),  # "➜ 소득기준 및 신청순위"(SH 장기전세 요약 절)
    # "가. 일반공급(일반)"
    (re.compile(r"^\s*[가나다라마바사아자차카타파하]\s*\.\s*\S"), 3, "heading1"),
    (re.compile(r"^\s*[①-⑳]\s*\S"), 3, "heading1"),  # "① 철거민 등"(GH)
    (re.compile(r"^\s*\(\d+\)\s*\S"), 4, "heading1"),  # "(1) 다음의 어느 하나에 해당"
    # "○ 일반공급"(SH), "■ 일반공급대상자"(LH), "￭ 주택의 범위"(LH 부록), "◎ 자산기준 가산 내용"
    (re.compile(r"^\s*[○◯■￭▪ㅇ◎]\s*\S"), BOUNDARY_LEVEL, None),
    (re.compile(r"^\s*[▷▶]\s*\S"), 6, None),  # "▷ 일반공급 순위", "▶ 소득기준"
    (re.compile(r"^\s*•\s*\S"), 6, "heading1"),  # "• 순위"(LH)
    (re.compile(r"^\s*【[^】]{1,20}】"), 6, None),  # "【46A】 구간별 임대조건"(992)
]
# 제목이 아닌 heading(511): 글머리 줄, 문장, 날짜, 서식 낱말, 법령 조문
_NOT_TITLE = re.compile(
    r"^\s*(?:[-–‑·ㆍ]|\(\s*\*\s*\)|•\s*$)"
    r"|(?:다|니다|함|음)\s*\.?\s*$"
    r"|^\s*\d{4}\s*[.년]\s*\d{1,2}\s*[.월]\s*\d{1,2}\s*[.일]?\s*$"
    r"|^\s*(?:위\s+임\s+장|각\s+서|[년월일\s]+)$"
    r"|^\s*\d{0,4}\s*년\s*\d{0,2}\s*월\s*\d{0,2}\s*일"  # 서식 날짜 칸 "20 년 월 일"(익산)
    r"|제\s*\d+\s*조"
    # 출력 시각·쪽 번호 꼴(863): 쪽마다 찍힌 「2026-11-18 14:44:24」, 「14:44」, 「- 12 -」
    r"|^\s*\d{4}\s*-\s*\d{1,2}\s*-\s*\d{1,2}(?!\d)"
    r"|^\s*\d{1,2}\s*:\s*\d{2}(?:\s*:\s*\d{2})?\s*$"
    r"|^\s*[-–—]\s*\d{1,3}\s*[-–—]\s*$|^\s*\d{1,3}\s*/\s*\d{1,3}\s*$"
)
# 항목 줄의 요건 문장·표 설명: "(3) 혼인 중이 아닐 것", "① 신혼부부 맞벌이 우대비율 : 30%p"
_ITEM_SENTENCE = re.compile(r"^\s*(?:[가-하]\s*\.|[①-⑳]|\(\d+\)).*(?:것|[:：%])")
# 기호 없는 큰 제목이 이 길이를 넘고 "~자·~것"으로 끝나면 요건 문장이다("…소득 근거지인 자", 960).
# "~경우"로 끝나는 소제목("2. 위 순위 내에서 경쟁이 있을 경우")은 제목이다
_PLAIN_SENTENCE = re.compile(r"(?:자|것)\s*$")
_PLAIN_SENTENCE_MIN = 12
_TIER_NUMBER = re.compile(r"^\s*\d+\s*-\s*\d+")
# 공급구분 큰 제목. 바로 뒤의 기호 없는 대상 제목("청년")은 그 아래 단계다(992)
_AXIS_TITLE = re.compile(r"^\s*(?:우선\s*공급|일반\s*공급|주거\s*약자)")
_HEADING_MAX_LEN = 40
_NOTE_MARK = re.compile(r"^\s*[*＊※]")
_NOT_HEADING = frozenset({"table", "header", "footer"})
_CHAPTER_NUMBER = re.compile(r"^\s*(\d{1,2})\s*\.\s+\S")
# 점 없는 번호 장: "4 신청자격"(SH 행복), "04 | 공급 일정"(SH 장기전세)
_CHAPTER_BARE = re.compile(r"^\s*(\d{1,2})\s*(?:\||\s)\s*[가-힣]")
# 0으로 채운 장 번호: "04 신청자격", 0이 O로 읽힌 "O5 신청접수 안내"(550 SH 2차 행복)
_CHAPTER_ZERO = re.compile(r"^\s*[0OＯ](\d)\s*(?:\||\s)\s*[가-힣]")
_ROMAN_CHAPTER = re.compile(r"^\s*([ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ])\s*\.?\s*\S")
_ROMANS = "ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ"
_CASE_TITLE = re.compile(r"인\s*경우\s*$")
_TRAILING_PAREN = re.compile(r"\s*(?:[(（].*|[:：].*)$")
# 원문자 제목 단계와 차례. 목록으로 온 다음 번호 줄도 형제로 본다(668)
_CIRCLED_LEVEL = 3
_CIRCLED = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳"
# 쪽 위·아래 여백(863). 이 안에서 여러 쪽에 되풀이되는 글은 머리·바닥글이라 제목이 아니다.
# Upstage가 몇 쪽만 footer가 아닌 paragraph로 보낸다(LH 서울삼전 출력 시각, 35쪽 중 5쪽)
_TOP_MARGIN, _BOTTOM_MARGIN = 0.08, 0.92
# 숫자를 지우지 않고 같은 글만 본다. 쪽마다 번호가 다른 서식 제목(「<제출서류 양식2-공통>」)은
# 제목이다
MIN_REPEAT_PAGES = 3


def find_heading_level(block: Block) -> int | None:
    """기호 제목이면 그 단계, 기호 없는 heading1이면 큰 제목 단계, 제목이 아니면 None.

    번호 장은 앞 장 번호를 알아야 하므로 `fill_section_paths`가 가른다.
    """
    first = _first_line(block.text)
    # 계층 제목만 뒤 괄호(단지 목록)를 빼고 잰다(788 "3-1. 대학 생 ( 수원영통 , … )")
    short = _TRAILING_PAREN.sub("", first) if _TIER_NUMBER.match(first) else first
    if not first or len(short) > _HEADING_MAX_LEN or block.category in _NOT_HEADING:
        return None
    if _NOT_TITLE.search(first) or _ITEM_SENTENCE.match(first):
        return None
    for pattern, level, category in _HEADING_LEVELS:
        if pattern.match(first) and category in (None, block.category):
            return level
    if block.category == "heading1" and not _NOTE_MARK.match(first):
        if _PLAIN_SENTENCE.search(short) and len(short.replace(" ", "")) > _PLAIN_SENTENCE_MIN:
            return None
        return _PLAIN_LEVEL  # "임대 대상 및 금액 [재공급]" 같은 기호 없는 큰 제목
    return None


def find_title_level(title: str) -> int:
    """section_path에 든 제목 글의 단계. 기호가 없으면 큰 제목 단계다."""
    for pattern, level, _ in _HEADING_LEVELS:
        if pattern.match(title):
            return level
    return _PLAIN_LEVEL


def fill_section_paths(blocks: list[Block]) -> None:
    """읽기 순서대로 제목 단계를 쌓아 section_path를 채운다. 제목 블록은 자기 제목까지 담는다."""
    repeated = _list_margin_repeats(blocks)
    stack: dict[int, str] = {}
    chapter = 0
    bare_style = False  # 앞 장을 점 없는 번호로 잡았는지(656)
    next_circled: int | None = None  # 열린 원문자 제목의 다음 번호(668)
    for block in blocks:
        if block.is_page_furniture:
            block.section_path = []
            continue
        first = _first_line(block.text)
        if block.seq in repeated:
            block.is_heading = False  # 쪽 머리·바닥 되풀이 글(863)
            block.section_path = [stack[k] for k in sorted(stack)]
            continue
        level = find_heading_level(block)
        number = _find_chapter_number(block, chapter, bare_style=bare_style)
        if number is not None:
            level, chapter = _CHAPTER_LEVEL, number
            bare_style = bool(_CHAPTER_BARE.match(first)) and not _CHAPTER_NUMBER.match(first)
        elif level == _PLAIN_LEVEL:
            level = _find_plain_level(first, stack)
        elif level is None and first.startswith(_CIRCLED[0]):
            next_circled = None  # 본문에서 ①부터 새 번호 목록이 시작됐다(SH 305517)
        elif level is None and _is_next_circled(first, next_circled):
            title = _find_sibling_title(first)
            if title is None:
                # 정의·문장 줄("④ 고령자 : 65세 이상…")은 그 줄만 형제 절이고 앞 절을 닫는다.
                # 짧은 제목이 없는 긴 문장 줄은 앞 절만 닫는다
                stack = {k: v for k, v in stack.items() if k < _CIRCLED_LEVEL}
                short = _short_title(first)
                own = [short] if len(short) <= _HEADING_MAX_LEN else []
                block.is_heading = False
                block.section_path = [*(stack[k] for k in sorted(stack)), *own]
                next_circled = (next_circled or 0) + 1
                continue
            level = _CIRCLED_LEVEL  # 목록으로 온 형제 제목("③ 인터넷신청")
        block.is_heading = level is not None
        if level is not None:
            stack = {k: v for k, v in stack.items() if k < level}
            stack[level] = first
            if level <= _CIRCLED_LEVEL:
                circled = _CIRCLED.find(first[:1]) if level == _CIRCLED_LEVEL else -1
                next_circled = circled + 1 if circled >= 0 else None
        block.section_path = [stack[k] for k in sorted(stack)]


def _list_margin_repeats(blocks: list[Block]) -> set[int]:
    """쪽 위·아래 여백에서 같은 첫 줄이 `MIN_REPEAT_PAGES`쪽 이상 나오는 블록(863)."""
    pages: dict[str, set[int]] = {}
    found: dict[str, list[int]] = {}
    for block in blocks:
        if block.bbox is None or block.page_index is None:
            continue
        if _TOP_MARGIN < block.bbox[1] and block.bbox[3] < _BOTTOM_MARGIN:
            continue
        key = "".join(_first_line(block.text).split())
        if not key:
            continue
        pages.setdefault(key, set()).add(block.page_index)
        found.setdefault(key, []).append(block.seq)
    return {
        seq for key, seqs in found.items() if len(pages[key]) >= MIN_REPEAT_PAGES for seq in seqs
    }


def _is_next_circled(first: str, next_circled: int | None) -> bool:
    return next_circled is not None and first[:1] != "" and _CIRCLED.find(first[:1]) == next_circled


def _find_sibling_title(first: str) -> str | None:
    """형제 원문자 줄이 제목 모양이면 그 글, 정의·문장 줄이면 None(668).

    제목 모양: 뒤 괄호·콜론을 빼고 40자 이하이고 문장·「것·:·%」 항목 줄이 아니다.
    """
    if _NOT_TITLE.search(first) or _ITEM_SENTENCE.match(first):
        return None
    return first if len(_short_title(first)) <= _HEADING_MAX_LEN else None


def _short_title(first: str) -> str:
    """「④ 고령자 : 65세 이상의 사람」 → 「④ 고령자」. 괄호뿐인 줄(「② (기간요건 완화)」)은
    그대로."""
    short = _TRAILING_PAREN.sub("", first).strip()
    return short if len(short) > 1 else first


def _find_plain_level(title: str, stack: dict[int, str]) -> int:
    """기호 없는 큰 제목의 단계. 공급구분 제목("우선공급")은 큰 제목, 그 아래 대상 제목("청년")은
    계층 단계(992), 계층 제목이 열린 뒤의 다른 큰 제목은 가장 아래 단계다(960 "◎ …", 지역요건)."""
    if _AXIS_TITLE.match(title):
        return _PLAIN_LEVEL
    if _AXIS_TITLE.match(stack.get(_PLAIN_LEVEL, "")):
        return 2
    return 6 if 2 in stack else _PLAIN_LEVEL


def _find_chapter_number(block: Block, chapter: int, *, bare_style: bool = False) -> int | None:
    first = _first_line(block.text)
    if len(_TRAILING_PAREN.sub("", first)) > _HEADING_MAX_LEN or _NOT_TITLE.search(first):
        return None
    if _CASE_TITLE.search(first):
        return None  # "2. 서울리츠1호 또는 … 행복주택인 경우"는 장이 아니다(SH 행복)
    match = _CHAPTER_NUMBER.match(first)
    if match is None and block.category in ("heading1", "paragraph"):
        match = _CHAPTER_ZERO.match(first)
    if match is None and block.category == "heading1":
        match = _CHAPTER_BARE.match(first)
        roman = None if match else _ROMAN_CHAPTER.match(first)
        if roman is not None:  # "Ⅱ 신청자격 및 예비입주자 선정방법"(LH 10년)
            number = _ROMANS.index(roman.group(1)) + 1
            return number if number >= chapter else None
    if match is None and block.category == "paragraph" and ("|" in first or bare_style):
        # "04 | 신청자격"이 paragraph로 온 장, 점 없는 번호 장 문서의 paragraph 장(656)
        match = _CHAPTER_BARE.match(first)
    if match is None:
        return None
    number = int(match.group(1))
    if block.category == "heading1" and number >= chapter:
        return number
    if block.category == "paragraph" and number == chapter + 1:
        return number
    return None


def _first_line(text: str) -> str:
    stripped = text.strip()
    return stripped.splitlines()[0].strip() if stripped else ""
