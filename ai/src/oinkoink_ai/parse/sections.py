"""제목 기호로 섹션 경로 세우기(P2 ③, 151 B6).

Upstage의 heading 분류는 같은 기호라도 들쭉날쭉해서 쓰지 않는다. 기호 순서로 단계를 정한다:
번호 장 `3.` > 기호 없는 큰 제목 > `4-2`·`3-1.` > `가.`·`①` > `(1)` > ○·■ > ▷·▶
(> heading1으로 온 •).

번호 장은 번호 차례로 가른다(408). "5. 실종선고 절차가 진행 중인 사람"처럼 번호가 붙은 본문이
많아서다. heading1은 앞 장 번호보다 작지 않으면, paragraph는 바로 다음 번호일 때만 장이다.
번호 장의 길이는 뒤 괄호를 빼고 잰다.
"""

import re

from oinkoink_ai.parse.blocks import Block

_CHAPTER_LEVEL = 0
_PLAIN_LEVEL = 1
BOUNDARY_LEVEL = 5  # ○·■ 단계

# (기호 패턴, 단계, 이 Upstage 종류로 온 요소만 제목으로 볼 때 그 종류)
# "•"·가.·①·(1)은 목록 줄에도 흔해서 heading1으로 온 것만 제목으로 본다
_HEADING_LEVELS: list[tuple[re.Pattern[str], int, str | None]] = [
    (re.compile(r"^\s*\d+-\d+\.?\s+\S"), 2, None),  # "4-2 대학생 계층"(SH), "3-2. 청년 계층"(LH)
    # "가. 일반공급(일반)"
    (re.compile(r"^\s*[가나다라마바사아자차카타파하]\s*\.\s*\S"), 3, "heading1"),
    (re.compile(r"^\s*[①-⑳]\s*\S"), 3, "heading1"),  # "① 철거민 등"(GH)
    (re.compile(r"^\s*\(\d+\)\s*\S"), 4, "heading1"),  # "(1) 다음의 어느 하나에 해당"
    # "○ 일반공급"(SH), "■ 일반공급대상자"(LH)
    (re.compile(r"^\s*[○◯■]\s*\S"), BOUNDARY_LEVEL, None),
    (re.compile(r"^\s*[▷▶]\s*\S"), 6, None),  # "▷ 일반공급 순위", "▶ 소득기준"
    (re.compile(r"^\s*•\s*\S"), 6, "heading1"),  # "• 순위"(LH)
]
_HEADING_MAX_LEN = 40
_NOTE_MARK = re.compile(r"^\s*[*＊※]")
_NOT_HEADING = frozenset({"table", "header", "footer"})
_CHAPTER_NUMBER = re.compile(r"^\s*(\d{1,2})\s*\.\s+\S")
_TRAILING_PAREN = re.compile(r"\s*[(（].*$")


def find_heading_level(block: Block) -> int | None:
    """기호 제목이면 그 단계, 기호 없는 heading1이면 큰 제목 단계, 제목이 아니면 None.

    번호 장은 앞 장 번호를 알아야 하므로 `fill_section_paths`가 가른다.
    """
    first = _first_line(block.text)
    if not first or len(first) > _HEADING_MAX_LEN or block.category in _NOT_HEADING:
        return None
    for pattern, level, category in _HEADING_LEVELS:
        if pattern.match(first) and category in (None, block.category):
            return level
    if block.category == "heading1" and not _NOTE_MARK.match(first):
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
    stack: dict[int, str] = {}
    chapter = 0
    for block in blocks:
        if block.is_page_furniture:
            block.section_path = []
            continue
        level = find_heading_level(block)
        number = _find_chapter_number(block, chapter)
        if number is not None:
            level, chapter = _CHAPTER_LEVEL, number
        block.is_heading = level is not None
        if level is not None:
            stack = {k: v for k, v in stack.items() if k < level}
            stack[level] = _first_line(block.text)
        block.section_path = [stack[k] for k in sorted(stack)]


def _find_chapter_number(block: Block, chapter: int) -> int | None:
    first = _first_line(block.text)
    match = _CHAPTER_NUMBER.match(first)
    # 793 "8. 신청서류 제출안내 ( 입주자모집공고일 … 서류에 한함 )"처럼 뒤 괄호가 긴 장이 있다
    if match is None or len(_TRAILING_PAREN.sub("", first)) > _HEADING_MAX_LEN:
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
