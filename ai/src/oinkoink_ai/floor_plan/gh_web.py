"""GH주택청약센터 공고 상세 화면의 평면도(623·628).

상세 HTML(`selectPbancDetailView.do`, `notice.source_url`)의 단지 이미지 탭에서 이름에
「평면도」가 든 탭만 고른다. 탭 버튼의 `data-show`(예: `img6tab1`)와 같은 id의 `<div>` 안
첫 `<img src>`가 이미지다(`apply-cdn.gh.or.kr/…/selectAtchImage.do?…`, jpg·gif).

- 단지: 여러 단지 공고(839, 지구 24곳)는 단지마다 `<div id="tabN">` 묶음이 있고 그 안의
  「지구명」 칸이 단지 이름이다. 탭 id 끝의 `tabN`으로 묶음을 찾는다. 지구가 하나뿐인 공고는
  비운다. 지구명이 모집단위 이름과 다를 수 있어서다(845 「재건축 매입임대(의정부 송산) 49형」 ↔
  「탑석센트럴자이」). 단지 하나 공고는 평면도를 모두 그 단지에 보인다.
- 주택형: 탭 이름 표기가 여럿이다. 「평면도(참고 이미지 49A)」, 「평면도[16A 대학/청년]」,
  「세대평면도[16A1 기숙사]」(괄호 안 끝·첫 낱말), 「17타입 평면도」(17), 「36ABC평면도」(36ABC).
  「평면도[26A2, B, 청년]」처럼 낱말 끝에 붙은 쉼표는 뗀다.
"""

from __future__ import annotations

import re
from html import unescape

from oinkoink_ai.floor_plan.client import FloorPlanClient
from oinkoink_ai.floor_plan.models import FloorPlanRef, FloorPlanSource

_TAB_BUTTON = re.compile(
    r"<button\b[^>]*\bdata-show=\"([^\"]+)\"[^>]*>(.*?)</button>", re.IGNORECASE | re.DOTALL
)
_TAG = re.compile(r"<[^>]+>")
_GROUP = re.compile(r"tab(\d+)$")
_COMPLEX_NAME = re.compile(r"지구명\s*</th>\s*<td[^>]*>(.*?)</td>", re.DOTALL)
_PAREN = re.compile(r"\(([^()]*)\)\s*$")
_BRACKET = re.compile(r"\[([^\[\]]*)\]")
_TYPE_WORD = re.compile(r"(\d+[A-Za-z0-9]*)\s*타입")
_BEFORE_PLAN = re.compile(r"^\s*(\d+[A-Za-z0-9]*)\s*(?:세대)?평면도")


def parse_gh_floor_plans(html: str) -> list[FloorPlanRef]:
    """상세 HTML → 평면도. 같은 이미지는 한 번만."""
    refs: dict[str, FloorPlanRef] = {}
    has_many_complexes = len(set(_COMPLEX_NAME.findall(html))) > 1
    for show_id, label_html in _TAB_BUTTON.findall(html):
        label = _clean(label_html)
        if "평면도" not in label:
            continue
        image_url = _find_image_url(html, show_id)
        if image_url is None:
            continue
        refs.setdefault(
            image_url,
            FloorPlanRef(
                source=FloorPlanSource.GH_NOTICE,
                image_url=image_url,
                file_name=label,
                house_type=parse_gh_house_type(label),
                complex_name=_find_complex_name(html, show_id) if has_many_complexes else None,
            ),
        )
    return list(refs.values())


def fetch_gh_floor_plans(client: FloorPlanClient, notice_url: str) -> list[FloorPlanRef]:
    return parse_gh_floor_plans(client.fetch_text(notice_url))


def parse_gh_house_type(label: str) -> str | None:
    """탭 이름 → 주택형. 못 읽으면 None."""
    bracket = _BRACKET.search(label)
    if bracket is not None:
        words = bracket.group(1).replace(",", " ").split()
        return words[0] if words else None
    paren = _PAREN.search(label)
    if paren is not None:
        words = paren.group(1).split()
        return words[-1] if words else None
    for pattern in (_TYPE_WORD, _BEFORE_PLAN):
        match = pattern.search(label)
        if match is not None:
            return match.group(1)
    return None


def _find_image_url(html: str, show_id: str) -> str | None:
    block = re.search(
        rf"<div\b[^>]*\bid=\"{re.escape(show_id)}\"[^>]*>(.*?)</div>", html, re.DOTALL
    )
    if block is None:
        return None
    image = re.search(r"<img\b[^>]*\bsrc=\"([^\"]+)\"", block.group(1), re.IGNORECASE)
    if image is None:
        return None
    url = unescape(image.group(1)).strip()
    return url if url.startswith("http") else None


def _find_complex_name(html: str, show_id: str) -> str | None:
    """탭 id 끝 `tabN` → `<div id="tabN">` 묶음의 「지구명」. 없으면 None."""
    group = _GROUP.search(show_id)
    if group is None:
        return None
    start = re.search(rf"<div\b[^>]*\bid=\"tab{group.group(1)}\"", html)
    if start is None:
        return None
    name = _COMPLEX_NAME.search(html, start.end())
    if name is None:
        return None
    return _clean(name.group(1)) or None


def _clean(fragment: str) -> str:
    return re.sub(r"\s+", " ", unescape(_TAG.sub(" ", fragment))).strip()
