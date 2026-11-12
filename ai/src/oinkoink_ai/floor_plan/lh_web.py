"""LH청약플러스 공고 상세 화면의 평면도(623).

상세 API의 단지 이미지(`dsSbdAhfl`)에는 평면도가 오지 않는다. 화면 HTML(`selectWrtancInfo.do`,
`notice.source_url`)의 `var wrtancFloorplan = JSON.parse('…')`에 탭별 평면도가 있다. 항목마다
주택형(`htyNna`), 첨부 분류 코드(`lsSplInfUplFlDsCd`, `09` 평면도), 파일 번호(`cmnAhflSn`)가 있다.
같은 이름의 주석 줄(`// var wrtancFloorplan`)이 앞에 있어 줄 처음이 `var`인 것만 읽는다.

이미지 주소는 화면과 같이 `POST /lhapply/getFilePath.do`(`cmnAhflSn`)로 경로를 받아 `/upload` +
`cmnAhflPth` + `cmnPhyAhflNm`으로 만든다. `robots.txt`가 막는 `/lhapply/lhFile.do`는 쓰지 않는다.
기존 단지 예비입주자 모집 공고는 배열이 비어 있는 일이 많다(11/09 표본 45건 중 14건만 있음).

배열 바깥 칸이 단지 탭이다. 탭 수가 우리 단지(`notice_complex`, 상세 API `dsSbd` 순서) 수와
같으면 같은 순서로 보고 단지 이름을 붙인다(628). 다르면 비운다.
"""

from __future__ import annotations

import json
import re
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

from oinkoink_ai.floor_plan.client import FloorPlanClient
from oinkoink_ai.floor_plan.models import FloorPlanRef, FloorPlanSource

FILE_PATH_PATH = "/lhapply/getFilePath.do"
_FLOOR_PLAN_CODE = "09"
_FLOOR_PLAN_VAR = re.compile(r"^[ \t]*var wrtancFloorplan = JSON\.parse\('(.*?)'\);", re.MULTILINE)


@dataclass(frozen=True)
class LHFloorPlanItem:
    """화면 변수의 평면도 항목 하나."""

    file_sn: str
    file_name: str
    house_type: str | None
    tab_index: int = 0  # 단지 탭 순번


def parse_lh_floor_plans(html: str) -> tuple[list[LHFloorPlanItem], int]:
    """화면 HTML → (평면도 항목, 단지 탭 수). 변수가 없거나 JSON이 깨졌으면 빈 목록.

    같은 파일은 한 번만 넣는다.
    """
    match = _FLOOR_PLAN_VAR.search(html)
    if match is None:
        return [], 0
    try:
        tabs = json.loads(match.group(1))
    except json.JSONDecodeError:
        return [], 0
    if not isinstance(tabs, list):
        return [], 0
    items: dict[str, LHFloorPlanItem] = {}
    for tab_index, tab in enumerate(tabs):
        for row in tab if isinstance(tab, list) else []:
            item = _to_item(row, tab_index)
            if item is not None:
                items.setdefault(item.file_sn, item)
    return list(items.values()), len(tabs)


def fetch_lh_floor_plans(
    client: FloorPlanClient,
    base_url: str,
    notice_url: str,
    complex_names: Sequence[str] = (),
) -> list[FloorPlanRef]:
    """공고 상세 화면의 평면도. 항목마다 이미지 주소를 한 번 더 묻는다."""
    items, tab_count = parse_lh_floor_plans(client.fetch_text(notice_url))
    names = list(complex_names) if len(complex_names) == tab_count else []
    refs = []
    for item in items:
        info = client.fetch_json(base_url.rstrip("/") + FILE_PATH_PATH, {"cmnAhflSn": item.file_sn})
        image_url = build_lh_image_url(base_url, info)
        if image_url is None:
            continue
        refs.append(
            FloorPlanRef(
                source=FloorPlanSource.LH_NOTICE,
                image_url=image_url,
                file_name=item.file_name,
                house_type=item.house_type,
                complex_name=names[item.tab_index] if names else None,
            )
        )
    return refs


def build_lh_image_url(base_url: str, info: Any) -> str | None:
    """`getFilePath.do` 응답 → 이미지 주소. 경로나 파일명이 없으면 None."""
    if not isinstance(info, dict):
        return None
    path = str(info.get("cmnAhflPth") or "")
    name = str(info.get("cmnPhyAhflNm") or "")
    if not path.startswith("/") or not name:
        return None
    return f"{base_url.rstrip('/')}/upload{path}{name}"


def _to_item(row: Any, tab_index: int) -> LHFloorPlanItem | None:
    if not isinstance(row, dict) or str(row.get("lsSplInfUplFlDsCd")) != _FLOOR_PLAN_CODE:
        return None
    file_sn = str(row.get("cmnAhflSn") or "").strip()
    if not file_sn:
        return None
    house_type = str(row.get("htyNna") or "").strip() or None
    file_name = str(row.get("cmnAhflNm") or row.get("lccNtFlNm") or "").strip()
    return LHFloorPlanItem(
        file_sn, file_name or f"평면도 {house_type or file_sn}", house_type, tab_index
    )
