"""SH주택정보(i-sh.co.kr/houseinfo)의 공급형별 평면도(623). SH 공고문이 「SH주택정보 → 단지명
검색 → 세대별 평면도」로 안내하는 곳이다.

- 단지 검색: `POST /houseinfo/main/selectSearchList.do`(`keyword`, 공백 뺀 이름). `result5`가
  단지(`biznsCd`·`nm`·`etc1` 구·`addr`)다.
- 공급형: `POST /houseinfo/map/selectSplyTyInfo.do`(`biznsCd`)의 `result[].splyTy`. 공고문 공급형
  코드와 같다(예: `36`, `29S`).
- 평면도: `POST /houseinfo/map/selectSplyTyImgInfo.do`(`biznsCd`·`splyTy`)의 `result[]`
  (`imgNm`·`imgPath`·`imgNewFileNm`). 화면은 `../` + `imgPath`(`/upload/lease/`) + 파일명으로 쓰므로
  주소는 `/houseinfo/upload/lease/…`다. `robots.txt`가 막는 사이트 맨 앞 `/upload`로는 받지 않는다.

모집단위 이름(괄호·「_서울리츠」·구 이름을 뺀 것)으로 찾고, 구가 같은 단지가 하나일 때만 고른다.
둘 이상이면 이름이 똑같은 단지 하나만 고르고, 그래도 아니면 고르지 않는다.
"""

from __future__ import annotations

from dataclasses import replace
from typing import Any

from oinkoink_ai.floor_plan.client import FloorPlanClient
from oinkoink_ai.floor_plan.models import FloorPlanRef, FloorPlanSource, RecruitComplex
from oinkoink_ai.floor_plan.names import clean_complex_name

SEARCH_PATH = "/houseinfo/main/selectSearchList.do"
SUPPLY_TYPE_PATH = "/houseinfo/map/selectSplyTyInfo.do"
SUPPLY_IMAGE_PATH = "/houseinfo/map/selectSplyTyImgInfo.do"
IMAGE_ROOT = "/houseinfo"


class SHHouseInfoFinder:
    def __init__(self, client: FloorPlanClient, base_url: str):
        self._client = client
        self._base_url = base_url.rstrip("/")

    def fetch_floor_plans(self, unit: RecruitComplex) -> list[FloorPlanRef]:
        complex_code = self.find_complex_code(unit)
        if complex_code is None:
            return []
        refs = self.fetch_complex_floor_plans(complex_code)
        return [replace(ref, complex_name=unit.name) for ref in refs]

    def find_complex_code(self, unit: RecruitComplex) -> str | None:
        found = self.find_complex(unit)
        return None if found is None else str(found["biznsCd"])

    def find_complex(self, unit: RecruitComplex) -> dict[str, Any] | None:
        """모집단위에 맞는 SH주택정보 단지 행(`biznsCd`·`nm`·`etc1`·`addr`) 하나. 없으면 None.

        단지 주소(`addr`)는 단지 위치(507)에 쓴다.
        """
        keyword = clean_complex_name(unit.name, drop_words=(unit.sigungu or "",))
        if len(keyword) < 2:
            return None
        response = self._client.fetch_json(self._base_url + SEARCH_PATH, {"keyword": keyword})
        rows = response.get("result5") if isinstance(response, dict) else None
        candidates = [
            row
            for row in (rows if isinstance(rows, list) else [])
            if isinstance(row, dict)
            and row.get("biznsCd")
            and (unit.sigungu is None or str(row.get("etc1") or "").strip() == unit.sigungu)
        ]
        if len(candidates) > 1:
            candidates = [
                row for row in candidates if clean_complex_name(str(row.get("nm") or "")) == keyword
            ]
        if len(candidates) != 1:
            return None
        return candidates[0]

    def fetch_complex_floor_plans(self, complex_code: str) -> list[FloorPlanRef]:
        types = self._fetch_rows(SUPPLY_TYPE_PATH, {"biznsCd": complex_code})
        refs: dict[str, FloorPlanRef] = {}
        for supply_type in dict.fromkeys(str(t.get("splyTy") or "").strip() for t in types):
            if not supply_type:
                continue
            images = self._fetch_rows(
                SUPPLY_IMAGE_PATH, {"biznsCd": complex_code, "splyTy": supply_type}
            )
            for image in images:
                path = str(image.get("imgPath") or "")
                name = str(image.get("imgNewFileNm") or "")
                if not path.startswith("/") or not name:
                    continue
                url = f"{self._base_url}{IMAGE_ROOT}{path}{name}"
                refs.setdefault(
                    url,
                    FloorPlanRef(
                        source=FloorPlanSource.SH_HOUSEINFO,
                        image_url=url,
                        file_name=str(image.get("imgNm") or name),
                        house_type=supply_type,
                    ),
                )
        return list(refs.values())

    def _fetch_rows(self, path: str, data: dict[str, str]) -> list[dict[str, Any]]:
        response = self._client.fetch_json(self._base_url + path, data)
        rows = response.get("result") if isinstance(response, dict) else None
        return [r for r in rows if isinstance(r, dict)] if isinstance(rows, list) else []
