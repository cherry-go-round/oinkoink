"""제목 기호로 섹션 경로 세우기(P2 ③, 151 B6).

Upstage의 heading 분류는 같은 기호라도 들쭉날쭉해서 쓰지 않는다. 기호 순서로 단계를 정한다:
`4-2`·`3-1.` > ○·■ > ▷·▶ (> heading1으로 온 •). 기호 없는 heading1은 맨 위 단계(0)다.
"""

import re

from oinkoink_ai.parse.blocks import Block

# (기호 패턴, 단계, 이 Upstage 종류로 온 요소만 제목으로 볼 때 그 종류)
# "•"는 목록 줄에도 흔해서 heading1으로 온 것만 제목으로 본다
_HEADING_LEVELS: list[tuple[re.Pattern[str], int, str | None]] = [
    (re.compile(r"^\s*\d+-\d+\.?\s+\S"), 1, None),  # "4-2 대학생 계층"(SH), "3-2. 청년 계층"(LH)
    (re.compile(r"^\s*[○◯■]\s*\S"), 2, None),  # "○ 일반공급"(SH), "■ 일반공급대상자"(LH)
    (re.compile(r"^\s*[▷▶]\s*\S"), 3, None),  # "▷ 일반공급 순위", "▶ 소득기준"
    (re.compile(r"^\s*•\s*\S"), 3, "heading1"),  # "• 순위"(LH)
]
_HEADING_MAX_LEN = 40
_NOTE_MARK = re.compile(r"^\s*[*＊※]")
_NOT_HEADING = frozenset({"table", "header", "footer"})


def find_heading_level(block: Block) -> int | None:
    """기호 제목이면 단계(1~3), 기호 없는 heading1이면 0, 제목이 아니면 None."""
    first = _first_line(block.text)
    if not first or len(first) > _HEADING_MAX_LEN or block.category in _NOT_HEADING:
        return None
    for pattern, level, category in _HEADING_LEVELS:
        if pattern.match(first) and category in (None, block.category):
            return level
    if block.category == "heading1" and not _NOTE_MARK.match(first):
        return 0  # "임대 대상 및 금액 [재공급]" 같은 기호 없는 큰 제목
    return None


def find_title_level(title: str) -> int:
    """section_path에 든 제목 글의 단계. 기호가 없으면 0(기호 없는 heading1으로 들어온 제목)."""
    for pattern, level, _ in _HEADING_LEVELS:
        if pattern.match(title):
            return level
    return 0


def fill_section_paths(blocks: list[Block]) -> None:
    """읽기 순서대로 제목 단계를 쌓아 section_path를 채운다. 제목 블록은 자기 제목까지 담는다."""
    stack: dict[int, str] = {}
    for block in blocks:
        if block.is_page_furniture:
            block.section_path = []
            continue
        level = find_heading_level(block)
        block.is_heading = level is not None
        if level is not None:
            stack = {k: v for k, v in stack.items() if k < level}
            stack[level] = _first_line(block.text)
        block.section_path = [stack[k] for k in sorted(stack)]


def _first_line(text: str) -> str:
    stripped = text.strip()
    return stripped.splitlines()[0].strip() if stripped else ""
