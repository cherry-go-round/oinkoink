"""마이홈포털(국토교통부·LH) 전국 임대주택의 단지 평면도(623). 기존 LH 단지용이다.

- 시도·시군구 코드: `GET /hws/com/cde/selectBrtcSisngn.do`(`com_searchType` BRTC_CODE·SIGNGU_CODE).
  응답 `result`의 `code`·`value`(시군구는 「고양시 덕양구」처럼 두 낱말일 수 있다).
- 단지 목록: `POST /hws/portal/sch/selectRentalHouseInfoList.do`(`brtcCode`·`signguCode`·`hsmpNm`,
  쪽당 5행). 행마다 `hsmpSn`·`atchFileId`(이미지 묶음, 없으면 `XXX`)·`rnAdres`(도로명주소)가 있다.
- 이미지 목록: `POST /hws/portal/sch/selectImageList.do`(`atchFileId`·`hsmpSn`)의 `imgList`.
  `fileSe` `04`가 평면도이고 설명(`fileCn`) 끝에 형이 있다(「…_36L평면도」, 「…-11A평면도」,
  「형별평면도」).
- 이미지: `GET /jfile/preview.do?fileId=…&fileSeq=…`.

단지는 우리 단지 이름에서 뽑은 낱말로 찾고, 도로명·건물번호가 우리 주소와 같은 단지가 하나일
때만 고른다. 없거나 둘 이상이면 고르지 않는다(잘못된 평면도보다 없는 편이 낫다).
이름으로 못 찾으면 주소 괄호의 건물 이름에서 뽑은 낱말로 한 번 더 찾는다. 옛 영구임대는
마이홈포털에 「주공3차아파트」·「주공 2단지 아파트」처럼 지명 없이 올라 있다(광주우산3·두암2).
"""

from __future__ import annotations

import json
import re
from dataclasses import replace
from typing import Any

from oinkoink_ai.floor_plan.client import FloorPlanClient
from oinkoink_ai.floor_plan.models import FloorPlanRef, FloorPlanSource, NoticeComplex
from oinkoink_ai.floor_plan.names import (
    build_road_key,
    clean_complex_name,
    split_region,
    strip_region_suffix,
)

REGION_PATH = "/hws/com/cde/selectBrtcSisngn.do"
LIST_PATH = "/hws/portal/sch/selectRentalHouseInfoList.do"
IMAGE_LIST_PATH = "/hws/portal/sch/selectImageList.do"
PREVIEW_PATH = "/jfile/preview.do"
_FLOOR_PLAN_KIND = "04"
_NO_IMAGES = "XXX"
_ADDRESS_PARENS = re.compile(r"\(([^()]*)\)\s*$")
_MAX_PAGES = 4  # 쪽당 5행. 이름 낱말로 좁힌 목록이라 20행이면 충분하다
_WHOLE_PLAN_WORDS = frozenset({"형별", "세대별", "타입별", "주택형별", "단위", "단위세대", ""})
# 단지 이름 앞에 붙는 시도 줄임말(「광주오치」, 「인천논현」)
SIDO_SHORT_NAMES = (
    "서울", "부산", "대구", "인천", "광주", "대전", "울산", "세종", "경기", "강원", "충북",
    "충남", "전북", "전남", "경북", "경남", "제주",
)  # fmt: skip


class MyHomeFinder:
    """단지 하나의 평면도를 찾는다. 시도·시군구 코드는 한 번 받아 둔다."""

    def __init__(self, client: FloorPlanClient, base_url: str):
        self._client = client
        self._base_url = base_url.rstrip("/")
        self._sido_codes: dict[str, str] | None = None
        self._sigungu_codes: dict[str, dict[str, str]] = {}

    def fetch_floor_plans(self, complex_info: NoticeComplex) -> list[FloorPlanRef]:
        house = self.find_house(complex_info)
        if house is None:
            return []
        refs = self.fetch_house_floor_plans(house["hsmpSn"], house["atchFileId"])
        return [replace(ref, complex_name=complex_info.name or None) for ref in refs]

    def find_house(self, complex_info: NoticeComplex) -> dict[str, str] | None:
        """주소가 같은 마이홈포털 단지 하나(`hsmpSn`·`atchFileId`). 이미지가 없으면 None."""
        address = complex_info.road_address or complex_info.source_address
        road_key = build_road_key(complex_info.road_address) or build_road_key(
            complex_info.source_address
        )
        region = split_region(address)
        if road_key is None or region is None:
            return None
        codes = self._find_region_codes(*region)
        if codes is None:
            return None
        keywords = [
            *build_keywords(complex_info.name, *region),
            *build_building_keywords(complex_info.source_address),
        ]
        for keyword in dict.fromkeys(keywords):
            rows = [
                row
                for row in self._list_houses(codes, keyword)
                if build_road_key(str(row.get("rnAdres") or "")) == road_key
            ]
            if not rows:
                continue
            # 같은 단지가 공급유형마다 한 행씩 나오고, 이미지 묶음은 그중 한 행에만 있기도 하다
            houses = {
                (str(row.get("hsmpSn")), str(row.get("atchFileId") or ""))
                for row in rows
                if str(row.get("atchFileId") or "") not in ("", _NO_IMAGES)
            }
            if len(houses) != 1:
                return None  # 주소가 같은데 이미지가 없거나 단지가 둘 이상
            house_sn, file_id = houses.pop()
            return {"hsmpSn": house_sn, "atchFileId": file_id}
        return None

    def fetch_house_floor_plans(self, house_sn: str, file_id: str) -> list[FloorPlanRef]:
        response = self._client.fetch_json(
            self._base_url + IMAGE_LIST_PATH, {"atchFileId": file_id, "hsmpSn": house_sn}
        )
        rows = response.get("imgList") if isinstance(response, dict) else None
        refs = []
        for row in rows if isinstance(rows, list) else []:
            if not isinstance(row, dict) or str(row.get("fileSe")) != _FLOOR_PLAN_KIND:
                continue
            file_sn = str(row.get("fileSn") or "").strip()
            if not file_sn:
                continue
            description = str(row.get("fileCn") or row.get("orginlFileNm") or "")
            refs.append(
                FloorPlanRef(
                    source=FloorPlanSource.MYHOME,
                    image_url=(
                        f"{self._base_url}{PREVIEW_PATH}?fileId={file_id}&fileSeq={file_sn}"
                        "&beanId=null&uploadPathKey="
                    ),
                    file_name=str(row.get("orginlFileNm") or description),
                    house_type=parse_myhome_house_type(description),
                )
            )
        return refs

    def _list_houses(self, codes: tuple[str, str], keyword: str) -> list[dict[str, Any]]:
        rows: list[dict[str, Any]] = []
        for page in range(1, _MAX_PAGES + 1):
            response = self._client.fetch_json(
                self._base_url + LIST_PATH,
                {
                    "pageIndex": str(page),
                    "brtcCode": codes[0],
                    "signguCode": codes[1],
                    "hsmpNm": keyword,
                },
            )
            page_rows = response.get("resultList") if isinstance(response, dict) else None
            if not isinstance(page_rows, list) or not page_rows:
                break
            rows.extend(r for r in page_rows if isinstance(r, dict))
            total = response.get("resultCnt")
            if not isinstance(total, int) or len(rows) >= total:
                break
        return rows

    def _find_region_codes(self, sido: str, words: list[str]) -> tuple[str, str] | None:
        if self._sido_codes is None:
            self._sido_codes = self._fetch_codes("BRTC_CODE", "")
        sido_code = self._sido_codes.get(sido)
        if sido_code is None:
            return None
        if sido_code not in self._sigungu_codes:
            self._sigungu_codes[sido_code] = self._fetch_codes("SIGNGU_CODE", sido_code)
        sigungu_codes = self._sigungu_codes[sido_code]
        for name in (" ".join(words[:2]), words[0]):
            if name in sigungu_codes:
                return sido_code, sigungu_codes[name]
        return None

    def _fetch_codes(self, search_type: str, sido_code: str) -> dict[str, str]:
        text = self._client.fetch_text(
            self._base_url + REGION_PATH,
            {"com_searchType": search_type, "com_brtcCode": sido_code},
        )
        try:
            rows = json.loads(text).get("result")
        except (ValueError, AttributeError):
            return {}
        if not isinstance(rows, list):
            return {}
        return {
            str(r["value"]).strip(): str(r["code"]).strip()
            for r in rows
            if isinstance(r, dict) and r.get("code") and r.get("value")
        }


def build_keywords(name: str, sido: str, words: list[str]) -> list[str]:
    """검색 낱말 후보. 다듬은 이름 → 앞의 지역 이름을 뗀 이름 → 그 앞 두 글자 순서."""
    region_words = [
        strip_region_suffix(sido),
        *(strip_region_suffix(w) for w in words[:2]),
        *(short for short in SIDO_SHORT_NAMES if short in sido),  # 「전남광주통합특별시」→ 광주
    ]
    cleaned = clean_complex_name(name, drop_noise=True)
    cleaned = re.sub(r"\d+$", "", cleaned)
    stripped = cleaned
    for word in region_words:
        if len(word) >= 2 and stripped.startswith(word) and len(stripped) > len(word) + 1:
            stripped = stripped[len(word) :]
    keywords = [cleaned, stripped, stripped[:2]]
    return [k for k in dict.fromkeys(keywords) if len(k) >= 2]


def build_building_keywords(address: str) -> list[str]:
    """주소 괄호의 건물 이름 → 검색 낱말. 동 이름·「아파트」·「N차」·「N단지」를 뗀다.

    「…중문로 55(우산동,우산주공3차아파트)」→ [주공],
    「(두암동,율곡타운아파트,두암주공2단지아파트)」→ [율곡타운, 주공].
    """
    match = _ADDRESS_PARENS.search(address or "")
    if match is None:
        return []
    items = [item.strip() for item in match.group(1).split(",") if item.strip()]
    dong = next((item[:-1] for item in items if re.fullmatch(r"\S+[동가리]", item)), "")
    keywords = []
    for item in items:
        if re.fullmatch(r"\S+[동가리]", item):
            continue
        word = item.replace(" ", "")
        if len(dong) >= 2 and word.startswith(dong):
            word = word[len(dong) :]
        word = re.sub(r"아파트|\d+(?:차|단지)?", "", word)
        if len(word) >= 2:
            keywords.append(word)
    return list(dict.fromkeys(keywords))


def parse_myhome_house_type(description: str) -> str | None:
    """「서울시 강남구_LH강남3단지_국민임대_36L평면도」→ 36L. 한 장에 모든 형이면 None."""
    last = re.split(r"[_\-]", description.strip())[-1]
    last = re.sub(r"\.(jpe?g|png|gif|bmp)$", "", last, flags=re.IGNORECASE)
    house_type = last.replace("평면도", "").strip()
    words = house_type.split()
    if len(words) >= 3:  # 「광주광역시 북구 광주오치1 43.92」처럼 지역·단지 이름이 앞에 붙은 설명
        house_type = words[-1]
    # 설명 없이 저장 파일 번호만 있으면(「2020040739543465」) 형이 아니다. 「102동」은 동 평면도다
    if house_type in _WHOLE_PLAN_WORDS or re.fullmatch(r"\d{8,}|\d+동", house_type):
        return None
    return house_type
