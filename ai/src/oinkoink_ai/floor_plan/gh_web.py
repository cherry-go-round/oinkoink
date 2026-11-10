"""GH주택청약센터 공고 상세 화면의 평면도(623).

상세 HTML(`selectPbancDetailView.do`, `notice.source_url`)의 단지 이미지 탭에서 이름에
「평면도」가 든 탭만 고른다. 탭 버튼의 `data-show`(예: `img6tab1`)와 같은 id의 `<div>` 안
첫 `<img src>`가 이미지다(`apply-cdn.gh.or.kr/…/selectAtchImage.do?…`). 탭 이름
「평면도(참고 이미지 49A)」의 괄호 안 끝 낱말이 주택형이다.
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
_HOUSE_TYPE = re.compile(r"\(([^()]*)\)\s*$")


def parse_gh_floor_plans(html: str) -> list[FloorPlanRef]:
    """상세 HTML → 평면도. 같은 이미지는 한 번만."""
    refs: dict[str, FloorPlanRef] = {}
    for show_id, label_html in _TAB_BUTTON.findall(html):
        label = re.sub(r"\s+", " ", unescape(_TAG.sub(" ", label_html))).strip()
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
                house_type=_parse_house_type(label),
            ),
        )
    return list(refs.values())


def fetch_gh_floor_plans(client: FloorPlanClient, notice_url: str) -> list[FloorPlanRef]:
    return parse_gh_floor_plans(client.fetch_text(notice_url))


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


def _parse_house_type(label: str) -> str | None:
    """「평면도(참고 이미지 49A)」 → 49A. 괄호가 없으면 None."""
    match = _HOUSE_TYPE.search(label)
    if match is None:
        return None
    words = match.group(1).split()
    return words[-1] if words else None
