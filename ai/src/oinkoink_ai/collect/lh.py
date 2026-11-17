"""LH 어댑터. 목록·상세 API 응답을 공통 타입으로 바꾸고, LH 라벨로 첨부 쓰임을 정한다.

- 첨부(`dsAhflInfo`): "카탈로그"·"정정카탈로그"(홍보 팸플릿)는 받지 않고 URL만 남긴다.
  "공고문(hwp)"·"정정공고문(HWP)"은 공고문 PDF가 없을 때만 받는다. 나머지는 받는다.
- 단지 이미지(`dsSbdAhfl`, 주소 `lhImageView2.do`): 표시용으로 받는다. 주소가 HTML 뷰어라
  뷰어의 첫 `<img src>`로 한 번 더 요청한다(시험: 라벨 6종 모두 jpg).
- 단지 정보(`dsSbd`): 단지명·주소·세대수·입주 예정월을 단지 목록으로 남긴다(504). 칸 이름이
  공급정보 유형마다 다르다(대부분 `LGDN_ADR`·`LCC_NT_NM`, 분양전환 060은 `LCT_ARA_ADR`·`BZDT_NM`).
  매입·전세임대 상세에는 이 블록이 없다.
- 상세 요청에는 목록 행의 식별 코드를 그대로 넘긴다(`SPL_INF_TP_CD`가 비면 빈 응답).
- 공급정보(783): 상세와 같은 식별 코드로 부른다. 단지형은 `dsList01`(060은 `dsList02`)에 단지명·
  주택형·면적·세대수가 온다. 매입·전세는 주택(호수) 단위 행이라 주택형이 없다. 실패해도 공고 수집은
  계속한다(공급 행 없이).
- 단지 키(783): 한 공고 안에서 단지명은 `dsSbd`·`dsSbdAhfl`·`dsSplScdl`·공급 블록에 같은 글자로 온다
  (11/13 12건 확인). 그래서 이미지·일정·주택형을 단지명으로 단지에 붙인다. 단지명이 없는 일정(060)과
  주택 행은 붙이지 않고 응답 원본에만 남는다.
"""

from __future__ import annotations

import logging
import re
from collections.abc import Mapping, Sequence
from dataclasses import replace
from datetime import date, datetime
from typing import Any
from urllib.parse import urljoin

from oinkoink_ai.collect.lh_client import SERVICE, LHNoticeClient
from oinkoink_ai.collect.models import (
    AttachmentRef,
    AttachmentUse,
    ComplexHouseType,
    ComplexInfo,
    ComplexSchedule,
    ListedNotice,
    NoticeDetail,
    SourceResponseKind,
)
from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.schema.codes import Agency

logger = logging.getLogger(__name__)

DEFAULT_UPP_TYPES = ("06", "13")  # 06 임대주택, 13 주거복지(전세임대 등)
_DETAIL_KEYS = ("SPL_INF_TP_CD", "CCR_CNNT_SYS_DS_CD", "PAN_ID", "UPP_AIS_TP_CD", "AIS_TP_CD")
_CATALOG_WORDS = ("카탈로그", "카다로그")
# 첫 src만. 뒤에 onerror="this.src='…/noImg.gif'"가 붙어 있다(실제 응답)
_IMAGE_SRC = re.compile(r"<img\s[^>]*?\bsrc\s*=\s*[\"']([^\"']+)[\"']", re.IGNORECASE)


class LHCollector:
    """`AgencyCollector` LH 구현."""

    agency = Agency.LH

    def __init__(
        self,
        client: LHNoticeClient,
        *,
        upp_types: Sequence[str] = DEFAULT_UPP_TYPES,
        page_size: int = 100,
    ):
        self._client = client
        self._upp_types = tuple(upp_types)
        self._page_size = page_size
        self.list_url = client.list_url

    def fetch_notices(self, start: date, end: date) -> list[ListedNotice]:
        """유형마다 쪽을 넘기며 전체 건수(ALL_CNT)만큼 받는다. 같은 PAN_ID는 한 번만."""
        notices: dict[str, ListedNotice] = {}
        for upp_type in self._upp_types:
            page = 1
            received = 0
            while True:
                result = self._client.fetch_notice_list(start, end, upp_type, page, self._page_size)
                for row in result.rows:
                    notice = _to_listed_notice(row)
                    notices.setdefault(notice.source_notice_id, notice)
                received += len(result.rows)
                if not result.rows or received >= result.all_count:
                    break
                page += 1
        return list(notices.values())

    def fetch_detail(self, notice: ListedNotice) -> NoticeDetail:
        params = {key: str(notice.listing[key]) for key in _DETAIL_KEYS if notice.listing.get(key)}
        blocks = self._client.fetch_notice_detail(params)
        responses = {SourceResponseKind.LH_DETAIL: blocks}
        supply_blocks = self._fetch_supply(notice, params)
        if supply_blocks is not None:
            responses[SourceResponseKind.LH_SUPPLY] = supply_blocks
        attachments = [_to_attachment(item) for item in _list_block_rows(blocks, "dsAhflInfo")] + [
            _to_image(item) for item in _list_block_rows(blocks, "dsSbdAhfl")
        ]
        complexes = [_to_complex(row) for row in _list_block_rows(blocks, "dsSbd")]
        return NoticeDetail(
            attachments=[a for a in attachments if a is not None],
            complexes=attach_complex_rows(
                [c for c in complexes if c is not None],
                _list_block_rows(blocks, "dsSplScdl"),
                _list_supply_rows(supply_blocks or []),
                notice.source_notice_id,
            ),
            source_responses=responses,
        )

    def _fetch_supply(
        self, notice: ListedNotice, params: Mapping[str, str]
    ) -> list[dict[str, Any]] | None:
        try:
            return self._client.fetch_notice_supply(params)
        except ExternalServiceError as error:
            logger.warning(
                "LH %s 공급정보 실패(공급 행 없이 계속): %s", notice.source_notice_id, error
            )
            return None

    def fetch_attachment(self, ref: AttachmentRef) -> bytes:
        if ref.use is AttachmentUse.DISPLAY and "lhImageView" in ref.source_url:
            return self._fetch_viewer_image(ref.source_url)
        return self._client.fetch_attachment(ref.source_url)

    def _fetch_viewer_image(self, viewer_url: str) -> bytes:
        page = self._client.fetch_attachment(viewer_url)
        match = _IMAGE_SRC.search(page.decode("utf-8", errors="replace"))
        if match is None:
            raise ExternalServiceError(
                SERVICE, "이미지 뷰어에 이미지 주소가 없음", status_code=200, retryable=False
            )
        return self._client.fetch_attachment(urljoin(viewer_url, match.group(1)))


def _to_listed_notice(row: dict[str, Any]) -> ListedNotice:
    return ListedNotice(
        agency=Agency.LH,
        source_notice_id=str(row["PAN_ID"]),
        title=str(row.get("PAN_NM") or ""),
        post_url=row.get("DTL_URL") or None,
        posted_on=_parse_dotted_date(row.get("PAN_NT_ST_DT")),
        listing=row,
        closes_on=_parse_dotted_date(row.get("CLSG_DT")),
        is_closed="마감" in str(row.get("PAN_SS") or ""),  # 「접수마감」
    )


def _to_attachment(item: dict[str, Any]) -> AttachmentRef | None:
    url = item.get("AHFL_URL")
    if not url:
        return None
    label = item.get("SL_PAN_AHFL_DS_CD_NM") or None
    return AttachmentRef(
        source_label=str(item.get("CMN_AHFL_NM") or ""),
        category_label=label,
        source_url=str(url),
        use=_decide_use(label),
    )


def _to_image(item: dict[str, Any]) -> AttachmentRef | None:
    url = item.get("AHFL_URL")
    if not url:
        return None
    # 분양전환형(060)은 라벨 칸 이름이 다르다(SL_PAN_AHFL_DS_CD_NM)
    label = _text(item, "LS_SPL_INF_UPL_FL_DS_CD_NM", "SL_PAN_AHFL_DS_CD_NM") or None
    # 단지 첨부에 카탈로그 PDF가 섞여 올 때가 있다(녹화 응답 1건 "카다로그")
    use = AttachmentUse.LINK_ONLY if _is_catalog(label) else AttachmentUse.DISPLAY
    return AttachmentRef(
        source_label=str(item.get("CMN_AHFL_NM") or ""),
        category_label=label,
        source_url=str(url),
        use=use,
        complex_name=_text(item, "LCC_NT_NM", "BZDT_NM") or None,
    )


def _to_complex(row: dict[str, Any]) -> ComplexInfo | None:
    complex_info = ComplexInfo(
        name=_text(row, "LCC_NT_NM", "BZDT_NM"),
        address=_text(row, "LGDN_ADR", "LCT_ARA_ADR"),
        detail_address=_text(row, "LGDN_DTL_ADR", "LCT_ARA_DTL_ADR"),
        household_count=_text(row, "HSH_CNT", "SUM_TOT_HSH_CNT"),
        move_in_month=_text(row, "MVIN_XPC_YM"),
        source_row=dict(row),
    )
    return complex_info if complex_info.name or complex_info.address else None


def attach_complex_rows(
    complexes: Sequence[ComplexInfo],
    schedule_rows: Sequence[Mapping[str, Any]],
    supply_rows: Sequence[Mapping[str, Any]],
    notice_id: str = "",
) -> list[ComplexInfo]:
    """일정·공급 행을 단지명이 같은 단지에 붙인다(11/13 LH 128건 확인).

    - 단지명이 없는 일정 행은 공고 전체 일정이라 모든 단지에 붙인다(062·063·060의 한 줄 일정).
    - 단지가 하나뿐이면 단지명이 다르거나 없는 공급 행도 그 단지 것이다(064 「…(신혼희망타운)」).
    - 같은 단지명이 두 줄이면(061 제천장락1) 첫 단지에만 붙여 주택형이 두 번 들어가지 않게 한다.
    - 그 밖에 맞는 단지가 없는 공급 행은 경고만 남기고 버린다(응답 원본에는 남는다).
    """
    shared_schedules: list[ComplexSchedule] = []
    schedules: dict[str, list[ComplexSchedule]] = {}
    for row in schedule_rows:
        if name := _text(row, "SBD_LGO_NM", "BZDT_NM"):
            schedules.setdefault(name, []).append(_to_schedule(row))
        else:
            shared_schedules.append(_to_schedule(row))
    only = complexes[0].name if len(complexes) == 1 else None
    house_types: dict[str, list[ComplexHouseType]] = {}
    for row in supply_rows:
        house_type = _to_house_type(row)
        if house_type is None:
            continue
        name = _text(row, "SBD_LGO_NM", "BZDT_NM")
        house_types.setdefault(only if only is not None else name, []).append(house_type)
    names = [c.name for c in complexes]
    unmatched = sorted(set(house_types) - set(names))
    if unmatched:
        logger.warning("LH %s 단지 목록에 없는 공급 행 단지: %s", notice_id, unmatched)
    duplicated = sorted({n for n in names if names.count(n) > 1})
    if duplicated:
        logger.warning(
            "LH %s 같은 단지명이 여러 줄이라 첫 단지에만 붙임: %s", notice_id, duplicated
        )
    linked: list[ComplexInfo] = []
    seen: set[str] = set()
    for c in complexes:
        first = c.name not in seen
        seen.add(c.name)
        linked.append(
            replace(
                c,
                house_types=house_types.get(c.name, []) if first else [],
                schedules=[*(schedules.get(c.name, []) if first else []), *shared_schedules],
            )
        )
    return linked


def _to_house_type(row: Mapping[str, Any]) -> ComplexHouseType | None:
    """공급 행 하나. 주택형 칸이 없으면(매입·전세의 주택 행) None."""
    house_type = _text(row, "HTY_NNA", "HTY_NM")
    if not house_type:
        return None
    return ComplexHouseType(
        house_type=house_type,
        exclusive_area=_to_float(_text(row, "DDO_AR", "RSDN_DDO_AR")),
        supply_area=_to_float(_text(row, "SPL_AR")),
        total_household_count=_to_int(_text(row, "HSH_CNT", "TOT_HSH_CNT")),
        supply_household_count=_to_int(_text(row, "NOW_HSH_CNT")),
        deposit_amount=_to_int(_text(row, "LS_GMY")),
        monthly_rent=_to_int(_text(row, "RFE", "MM_RFE")),
        source_row=dict(row),
    )


def _to_schedule(row: Mapping[str, Any]) -> ComplexSchedule:
    return ComplexSchedule(
        application_start=_parse_compact_date(_text(row, "SBSC_ACP_ST_DT")),
        application_end=_parse_compact_date(_text(row, "SBSC_ACP_CLSG_DT")),
        application_period=_text(row, "ACP_DTTM") or None,
        document_target_announcement=_parse_compact_date(_text(row, "PPR_SBM_OPE_ANC_DT")),
        document_start=_parse_compact_date(_text(row, "PPR_ACP_ST_DT", "PZWR_PPR_SBM_ST_DT")),
        document_end=_parse_compact_date(_text(row, "PPR_ACP_CLSG_DT", "PZWR_PPR_SBM_ED_DT")),
        winner_announcement=_parse_compact_date(_text(row, "PZWR_ANC_DT")),
        contract_start=_parse_compact_date(_text(row, "CTRT_ST_DT")),
        contract_end=_parse_compact_date(_text(row, "CTRT_ED_DT")),
        source_row=dict(row),
    )


def _list_supply_rows(blocks: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """공급 블록(`dsList01`~`dsList05`)의 행. 칸 이름 설명 블록(`…Nm`)은 뺀다."""
    return [
        row
        for block in blocks
        for name, rows in block.items()
        if name.startswith("dsList") and not name.endswith("Nm") and isinstance(rows, list)
        for row in rows
    ]


def _text(row: Mapping[str, Any], *keys: str) -> str:
    return next((str(row[k]).strip() for k in keys if str(row.get(k) or "").strip()), "")


_NUMBER = re.compile(r"\d[\d,]*(?:\.\d+)?")


def _to_float(value: str) -> float | None:
    """숫자만 있는 칸("21.92", "1,350")만 읽는다. "공고문 참조"·"16.3~44.98"은 None."""
    return float(value.replace(",", "")) if _NUMBER.fullmatch(value) else None


def _to_int(value: str) -> int | None:
    number = _to_float(value)
    return int(number) if number is not None and number.is_integer() else None


def _parse_compact_date(value: str) -> date | None:
    """ "2026.11.10"·"20261123"을 날짜로. 빈 칸·다른 모양은 None."""
    for pattern in ("%Y.%m.%d", "%Y%m%d"):
        try:
            return datetime.strptime(value, pattern).date()
        except ValueError:
            continue
    return None


def _decide_use(label: str | None) -> AttachmentUse:
    if _is_catalog(label):
        return AttachmentUse.LINK_ONLY
    if label and "공고문" in label and "hwp" in label.lower():
        return AttachmentUse.NOTICE_FALLBACK
    return AttachmentUse.ANALYZE


def _is_catalog(label: str | None) -> bool:
    return bool(label) and any(word in label for word in _CATALOG_WORDS)  # type: ignore[operator]


def _list_block_rows(blocks: list[dict[str, Any]], name: str) -> list[dict[str, Any]]:
    # 같은 이름 + "Nm" 블록은 칸 이름 설명이라 쓰지 않는다
    return [row for block in blocks for row in block.get(name, []) or []]


def _parse_dotted_date(value: object) -> date | None:
    if not value:
        return None
    try:
        return datetime.strptime(str(value), "%Y.%m.%d").date()
    except ValueError:
        return None
