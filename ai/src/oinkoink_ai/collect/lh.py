"""LH 어댑터. 목록·상세 API 응답을 공통 타입으로 바꾸고, LH 라벨로 첨부 쓰임을 정한다.

- 첨부(`dsAhflInfo`): "카탈로그"·"정정카탈로그"(홍보 팸플릿)는 받지 않고 URL만 남긴다.
  "공고문(hwp)"·"정정공고문(HWP)"은 공고문 PDF가 없을 때만 받는다. 나머지는 받는다.
- 단지 이미지(`dsSbdAhfl`, 주소 `lhImageView2.do`): 표시용으로 받는다. 주소가 HTML 뷰어라
  뷰어의 첫 `<img src>`로 한 번 더 요청한다(11/01 시험: 라벨 6종 모두 jpg).
- 단지 정보(`dsSbd`): 단지명·주소·세대수·입주 예정월을 단지 목록으로 남긴다(504). 칸 이름이
  공급정보 유형마다 다르다(대부분 `LGDN_ADR`·`LCC_NT_NM`, 분양전환 060은 `LCT_ARA_ADR`·`BZDT_NM`).
  매입·전세임대 상세에는 이 블록이 없다.
- 상세 요청에는 목록 행의 식별 코드를 그대로 넘긴다(`SPL_INF_TP_CD`가 비면 빈 응답).
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from datetime import date, datetime
from typing import Any
from urllib.parse import urljoin

from oinkoink_ai.collect.lh_client import SERVICE, LHNoticeClient
from oinkoink_ai.collect.models import (
    AttachmentRef,
    AttachmentUse,
    ComplexInfo,
    ListedNotice,
    NoticeDetail,
)
from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.schema.codes import Agency

DEFAULT_UPP_TYPES = ("06", "13")  # 06 임대주택, 13 주거복지(전세임대 등)
_DETAIL_KEYS = ("SPL_INF_TP_CD", "CCR_CNNT_SYS_DS_CD", "PAN_ID", "UPP_AIS_TP_CD", "AIS_TP_CD")
_CATALOG_WORDS = ("카탈로그", "카다로그")
# 첫 src만. 뒤에 onerror="this.src='…/noImg.gif'"가 붙어 있다(11/01 실제 응답)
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
        attachments = [_to_attachment(item) for item in _list_block_rows(blocks, "dsAhflInfo")] + [
            _to_image(item) for item in _list_block_rows(blocks, "dsSbdAhfl")
        ]
        complexes = [_to_complex(row) for row in _list_block_rows(blocks, "dsSbd")]
        return NoticeDetail(
            attachments=[a for a in attachments if a is not None],
            complexes=[c for c in complexes if c is not None],
        )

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
    label = item.get("LS_SPL_INF_UPL_FL_DS_CD_NM") or None
    # 단지 첨부에 카탈로그 PDF가 섞여 올 때가 있다(녹화 응답 1건 "카다로그")
    use = AttachmentUse.LINK_ONLY if _is_catalog(label) else AttachmentUse.DISPLAY
    return AttachmentRef(
        source_label=str(item.get("CMN_AHFL_NM") or ""),
        category_label=label,
        source_url=str(url),
        use=use,
    )


def _to_complex(row: dict[str, Any]) -> ComplexInfo | None:
    def text(*keys: str) -> str:
        return next((str(row[k]).strip() for k in keys if str(row.get(k) or "").strip()), "")

    complex_info = ComplexInfo(
        name=text("LCC_NT_NM", "BZDT_NM"),
        address=text("LGDN_ADR", "LCT_ARA_ADR"),
        detail_address=text("LGDN_DTL_ADR", "LCT_ARA_DTL_ADR"),
        household_count=text("HSH_CNT", "SUM_TOT_HSH_CNT"),
        move_in_month=text("MVIN_XPC_YM"),
    )
    return complex_info if complex_info.name or complex_info.address else None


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
