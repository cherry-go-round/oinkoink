"""SH 어댑터. 청약 게시판 HTML을 공통 타입으로 바꾸고, 파일명으로 첨부 쓰임을 정한다.

- 목록에는 공급유형 칸이 없다. 주택임대 종류 코드(splyTy)마다 따로 받고, 그 코드를 목록 칸
  (`listing["splyTy"]`)으로 남긴다. 상품 분류(`collect/products.py`)가 이 코드로 매핑을 찾는다.
- 제목의 "[수정공고]"·"[정정]" 표기는 원값 그대로 둔다(묶기는 정정 감지 티켓).
- 첨부에는 기관 분류 라벨이 없고 파일명만 있다(11/01 확인). 파일명에 "공고"가 있고 양식·별첨·
  주택목록 낱말이 없으면 공고문으로 보고 공통 분류가 알아보도록 라벨 "공고문(PDF)"·"공고문(HWP)"을
  붙인다. 공고문 HWP·HWPX는 공고문 PDF를 못 받았을 때만 받는다. "공고"가 없는 PDF를 공고문으로
  고르지 않는다(185: 공고문이 HWP뿐인 옛 글에서 위임장 PDF를 공고문으로 고른 오류). 변경사항·
  신구대조표는 공고문에서 빼서 공통 분류가 CHANGE_NOTE로 정하게 한다. "붙임"이 든 이름은 "공고문"도
  있을 때만 공고문이다("[붙임1] … 모집 공고문.pdf", 373).
"""

from __future__ import annotations

import json
import re
from collections.abc import Sequence
from datetime import date, timedelta
from html import unescape
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlsplit

from oinkoink_ai.collect.models import AttachmentRef, AttachmentUse, ListedNotice, NoticeDetail
from oinkoink_ai.collect.sh_client import SERVICE, SHNoticeClient
from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.schema.codes import Agency

# 주택임대 종류 코드 전체(11/01 목록 필터). 처리 여부는 공급 유형 매핑이 정한다(294·307)
DEFAULT_SUPPLY_TYPES = (
    "02", "03", "04", "05", "06", "07", "10", "11", "12", "13", "14", "20", "22", "23",
)  # fmt: skip
_PAGE_SIZE = 10  # 게시판 한 쪽 건수(고정)
# 게시판 날짜 검색(srchFr·srchTo)은 화면 게시일이 아니라 그보다 이른 숨은 날짜(작성일로 보임)로
# 거른다. 11/08 표본에서 1~7일 일렀다. 시작일을 넉넉히 앞당겨 묻고 게시일로 다시 거른다(540)
_SEARCH_LEAD_DAYS = 30

_ROW = re.compile(r"<tr[^>]*>.*?</tr>", re.S)
_CELL = re.compile(r"<td[^>]*>(.*?)</td>", re.S)
_SEQ = re.compile(r"getDetailView\('(\d+)'")
_TOTAL = re.compile(r"총\s*<strong[^>]*>\s*([\d,]+)")
_DOWN_LIST = re.compile(r"initParam\.downList\s*=\s*(\[.*?\])\s*;", re.S)
_DATE = re.compile(r"(\d{4})-(\d{2})-(\d{2})")
_TAG = re.compile(r"<[^>]+>")

_NOTICE_WORD = "공고"
# 공고문이 아닌 첨부 낱말(양식·별첨·주택목록·Q&A·도면·결과 명단·요약본·정정 대조 문서).
# "…공고 입주 대상자 명단", "…모집공고 신청서", "공고 변경사항" 같은 이름을 거른다(11/01·11/03)
_NOT_NOTICE_WORDS = re.compile(
    r"위임장|동의서|신청서|양식|서식|확인서|요구서|각서|별첨|별표|목록|질의|q\s*&\s*a|qna|"
    r"도면|사진|명단|결과|발표|당첨|요약|주택안내|"
    r"신구\s*대조|대조표|전후표|변경\s*사항|변경\s*내역|변경\s*안내|정정\s*사항",
    re.IGNORECASE,
)
_ATTACHED_WORD = "붙임"
_NOTICE_FILE_WORD = "공고문"


class SHCollector:
    """`AgencyCollector` SH 구현."""

    agency = Agency.SH

    def __init__(
        self, client: SHNoticeClient, *, supply_types: Sequence[str] = DEFAULT_SUPPLY_TYPES
    ):
        self._client = client
        self._supply_types = tuple(supply_types)
        self.list_url = client.list_url

    def fetch_notices(self, start: date, end: date) -> list[ListedNotice]:
        """유형마다 쪽을 넘기며 "총 N"건만큼 받는다. 같은 게시글(seq)은 한 번만.

        게시판 날짜 검색은 게시일보다 이른 숨은 날짜로 걸러서, 시작일을 `_SEARCH_LEAD_DAYS`일
        앞당겨 묻고 화면 게시일이 [start, end]인 글만 남긴다. 게시일을 못 읽은 글은 남긴다(540).
        """
        notices: dict[str, ListedNotice] = {}
        search_start = start - timedelta(days=_SEARCH_LEAD_DAYS)
        for supply_type in self._supply_types:
            page = 1
            received = 0
            while True:
                html = self._client.fetch_notice_list(search_start, end, supply_type, page)
                rows = parse_notice_rows(html)
                for row in rows:
                    notice = self._to_listed_notice(row, supply_type)
                    notices.setdefault(notice.source_notice_id, notice)
                received += len(rows)
                if not rows or received >= parse_total(html) or len(rows) < _PAGE_SIZE:
                    break
                page += 1
        return [
            notice
            for notice in notices.values()
            if notice.posted_on is None or start <= notice.posted_on <= end
        ]

    def fetch_detail(self, notice: ListedNotice) -> NoticeDetail:
        html = self._client.fetch_notice_detail(notice.source_notice_id)
        items = parse_down_list(html)
        if items is None:
            raise ExternalServiceError(
                SERVICE, "상세에 첨부 목록(downList)이 없음", status_code=200, retryable=False
            )
        return NoticeDetail(attachments=[self._to_attachment(item) for item in items])

    def fetch_attachment(self, ref: AttachmentRef) -> bytes:
        seq = dict(parse_qsl(urlsplit(ref.source_url).query)).get("seq", "")
        return self._client.fetch_attachment(ref.source_url, self._client.view_url_of(seq))

    def _to_listed_notice(self, row: dict[str, str], supply_type: str) -> ListedNotice:
        return ListedNotice(
            agency=Agency.SH,
            source_notice_id=row["seq"],
            title=row["title"],
            post_url=self._client.view_url_of(row["seq"]),
            posted_on=_parse_date(row["date"]),
            listing={"splyTy": supply_type, "dept": row["dept"], "seq": row["seq"]},
        )

    def _to_attachment(self, item: dict[str, Any]) -> AttachmentRef:
        name = str(item.get("oriFileNm") or "")
        query = urlencode(
            {key: str(item.get(key) or "") for key in ("brdId", "seq", "fileTp", "fileSeq")}
        )
        label, use = decide_attachment_use(name)
        return AttachmentRef(
            source_label=name,
            category_label=label,
            source_url=f"{self._client.download_url}?{query}",
            use=use,
        )


def parse_notice_rows(html: str) -> list[dict[str, str]]:
    """목록 HTML의 게시글 행: seq·제목·담당부서·등록일. 검색 폼 표의 행은 건너뛴다."""
    rows = []
    for tr in _ROW.findall(html):
        seq = _SEQ.search(tr)
        if seq is None:
            continue
        cells = [_clean(c) for c in _CELL.findall(tr)]
        if len(cells) < 4:
            continue
        rows.append({"seq": seq.group(1), "title": cells[1], "dept": cells[2], "date": cells[3]})
    return rows


def parse_total(html: str) -> int:
    """목록 머리의 "총 N"(이 조건에 맞는 전체 건수). 없으면 0."""
    match = _TOTAL.search(html)
    return int(match.group(1).replace(",", "")) if match else 0


def parse_down_list(html: str) -> list[dict[str, Any]] | None:
    """상세 페이지 스크립트의 첨부 목록. 스크립트가 없으면 None(첨부 없는 글은 빈 목록)."""
    match = _DOWN_LIST.search(html)
    if match is None:
        return None
    try:
        items = json.loads(match.group(1))
    except json.JSONDecodeError:
        return None
    return [item for item in items if isinstance(item, dict)]


def decide_attachment_use(file_name: str) -> tuple[str | None, AttachmentUse]:
    """파일명 → (공통 분류용 라벨, 쓰임). 공고문만 라벨을 붙이고 나머지는 공통 분류에 맡긴다."""
    is_notice = (
        _NOTICE_WORD in file_name
        and not _NOT_NOTICE_WORDS.search(file_name)
        and (_ATTACHED_WORD not in file_name or _NOTICE_FILE_WORD in file_name)
    )
    extension = file_name.rsplit(".", 1)[-1].lower() if "." in file_name else ""
    if is_notice and extension == "pdf":
        return "공고문(PDF)", AttachmentUse.ANALYZE
    if is_notice and extension in ("hwp", "hwpx"):
        return "공고문(HWP)", AttachmentUse.NOTICE_FALLBACK
    return None, AttachmentUse.ANALYZE


def _clean(cell: str) -> str:
    return re.sub(r"\s+", " ", unescape(_TAG.sub(" ", cell))).strip()


def _parse_date(value: str) -> date | None:
    match = _DATE.search(value)
    return date(*map(int, match.groups())) if match else None
