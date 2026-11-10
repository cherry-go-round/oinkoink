"""GH 어댑터. 청약센터 임대주택 공고 HTML을 공통 타입으로 바꾸고, 파일명으로 첨부 쓰임을 정한다.

- 목록에 날짜 필터가 없다. 쪽을 넘기며 기간으로 거르고, 게시일 내림차순이므로 쪽 전체가 시작일보다
  오래되면 멈춘다(11/02 확인). 유형 이름은 행에 있어(`listing["bizTyNm"]`) 분류별로 나눠 받지
  않는다.
- 제목의 "[정정공고]"·"(수정)" 표기는 원값 그대로 둔다(묶기는 정정 감지 티켓).
- 첨부는 상세의 "공고문" 칸 하나에 모두 있고 기관 분류 라벨이 없다. 파일명에 "공고"나 "모집"이
  있고 제외 낱말이 없으면 공고문으로 보고 공통 분류가 알아보도록 라벨을 붙인다. 옛 글은 공고문
  이름에 "공고" 없이 "추가모집"만 있다(141). "정정공고 신구대조표"는 공고문이 아니며, 라벨 없이
  두면 공통 분류가 CHANGE_NOTE로 정한다(185). 카탈로그는 받지 않고 이미지는 파싱하지 않는다.
- 단지(507): 상세의 지구 묶음마다 「지구명」·「소재지」·「입주예정월」 칸이 있다. 지구명 바로 뒤의
  소재지만 단지 주소다(뒤쪽 접수처 칸에도 「소재지」가 있다). 소재지 끝의 「지도보기」 버튼 글과
  지번 뒤 건물 이름(「진안동 938 화성진안1 행복주택 1동」)은 떼고 주소로 쓴다.
"""

from __future__ import annotations

import re
from collections.abc import Mapping, Sequence
from datetime import date
from html import unescape
from typing import Any

from oinkoink_ai.collect.gh_client import SERVICE, GHNoticeClient
from oinkoink_ai.collect.models import (
    AttachmentRef,
    AttachmentUse,
    ComplexInfo,
    ListedNotice,
    NoticeDetail,
)
from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.geo.houses import split_building_address
from oinkoink_ai.schema.codes import Agency

_ROW = re.compile(r"<tr[^>]*>.*?</tr>", re.S)
# 닫히지 않은 <td>가 섞여 있어(지역·마감일·상태) </td>로 자르지 않고 시작점으로 나눈다
_CELL_START = re.compile(r"<td[^>]*>", re.I)
_NOTICE_LINK = re.compile(r"<a\b[^>]*data-pbancNo=[^>]*>", re.I)
_TOTAL = re.compile(r"총게시물\s*:\s*<b[^>]*>\s*([\d,]+)")
_DETAIL_TITLE = re.compile(r"<th[^>]*>\s*공고명\s*</th>")
_FILE_LINK = re.compile(r'<a[^>]*href="[^"]*selectFileDown\.do\?([^"]*)"[^>]*>(.*?)</a>', re.S)
_FILE_SIZE = re.compile(r"\s*\(\s*\d+\s*Byte\s*\)\s*$")
_DATE = re.compile(r"(\d{4})-(\d{2})-(\d{2})")
_TAG = re.compile(r"<[^>]+>")
_FIELD = re.compile(r"<th[^>]*>(.*?)</th>\s*<td[^>]*>(.*?)</td>", re.S)
_MAP_BUTTON = re.compile(r"지도\s*보기")

_IMAGE_EXTENSIONS = ("jpg", "jpeg", "png", "bmp", "gif")
# 같은 홍보물을 글마다 다르게 적는다(793 팸플릿, 688 카달로그, 148 카다록, 670 카다로그)
_CATALOG_WORDS = re.compile(
    r"카탈로그|카달로그|카타로그|카다록|카다로그|팸플릿|팸플렛|팜플렛|리플렛"
)
_NOTICE_WORDS = re.compile(r"공고|모집")
# 공고문이 아닌 첨부 낱말: 양식·별첨·주택목록·Q&A·결과 명단·요약본·정정 대조 문서
_NOT_NOTICE_WORDS = re.compile(
    r"위임장|동의서|신청서|양식|서식|확인서|요구서|각서|별첨|별표|붙임|목록|질의|q\s*&\s*a|qna|"
    r"도면|사진|명단|결과|발표|당첨|요약|주택안내|현황|"
    r"신구\s*대조|대조표|전후표|변경\s*사항|변경\s*내역|변경\s*안내|정정\s*사항",
    re.IGNORECASE,
)


class GHCollector:
    """`AgencyCollector` GH 구현."""

    agency = Agency.GH

    def __init__(self, client: GHNoticeClient, *, categories: Sequence[str] = ()):
        self._client = client
        self._categories = tuple(categories) or ("",)  # 비우면 전체를 한 번에 받는다
        self.list_url = client.list_url

    def fetch_notices(self, start: date, end: date) -> list[ListedNotice]:
        """쪽을 넘기며 기간 안 게시글만 남긴다. 같은 게시글(pbancNo)은 한 번만."""
        notices: dict[str, ListedNotice] = {}
        for category in self._categories:
            page = 1
            received = 0
            while True:
                html = self._client.fetch_notice_list(page, category)
                total = parse_total(html)
                rows = [self._to_listed_notice(row) for row in parse_notice_rows(html)]
                if not rows and received == 0 and total != 0:
                    raise ExternalServiceError(
                        SERVICE, "목록에서 게시글 행을 읽지 못함", status_code=200, retryable=False
                    )
                for notice in rows:
                    if notice.posted_on is None or start <= notice.posted_on <= end:
                        notices.setdefault(notice.source_notice_id, notice)
                received += len(rows)
                if not rows or (total is not None and received >= total):
                    break
                if all(n.posted_on is not None and n.posted_on < start for n in rows):
                    break
                page += 1
        return list(notices.values())

    def fetch_detail(self, notice: ListedNotice) -> NoticeDetail:
        html = self._client.fetch_notice_detail(_detail_params(notice.listing))
        if _DETAIL_TITLE.search(html) is None:
            raise ExternalServiceError(
                SERVICE, "상세에 공고명 칸이 없음", status_code=200, retryable=False
            )
        return NoticeDetail(
            attachments=[self._to_attachment(item) for item in parse_attachments(html)],
            complexes=parse_gh_complexes(html),
        )

    def fetch_attachment(self, ref: AttachmentRef) -> bytes:
        return self._client.fetch_attachment(ref.source_url)

    def _to_listed_notice(self, row: dict[str, str]) -> ListedNotice:
        listing = {key: row[key] for key in row if key not in ("title", "date")}
        return ListedNotice(
            agency=Agency.GH,
            source_notice_id=row["pbancNo"],
            title=row["title"],
            post_url=self._client.detail_url_of(_detail_params(listing)),
            posted_on=_parse_date(row["date"]),
            listing=listing,
            closes_on=_parse_date(row.get("deadline") or ""),
            is_closed="마감" in (row.get("state") or ""),  # 「접수마감」·「마감」
        )

    def _to_attachment(self, item: dict[str, str]) -> AttachmentRef:
        label, use = decide_attachment_use(item["name"])
        return AttachmentRef(
            source_label=item["name"],
            category_label=label,
            source_url=f"{self._client.download_url}?{item['query']}",
            use=use,
        )


def parse_notice_rows(html: str) -> list[dict[str, str]]:
    """목록 HTML의 게시글 행: 링크 속성(pbancNo 등)과 유형을 뺀 칸(제목·지역·게시일·마감일·상태)."""
    rows = []
    for tr in _ROW.findall(html):
        link = _NOTICE_LINK.search(tr)
        if link is None:
            continue
        # 번호·유형·공고명·지역·첨부·게시일·마감일·상태·경쟁률·조회수
        cells = [_clean(c) for c in _CELL_START.split(tr)[1:]]
        if len(cells) < 8:
            continue
        rows.append(
            {
                "pbancNo": _get_attr(link.group(0), "pbancNo"),
                "pbancKndCd": _get_attr(link.group(0), "pbancKndCd"),
                "bizTyNm": _get_attr(link.group(0), "bizTyNm"),
                "previewYn": _get_attr(link.group(0), "previewYn") or "N",
                "title": cells[2],
                "region": cells[3],
                "date": cells[5],
                "deadline": cells[6],
                "state": cells[7],
            }
        )
    return rows


def parse_total(html: str) -> int | None:
    """목록 머리의 "총게시물"(이 조건에 맞는 전체 건수). 없으면 None."""
    match = _TOTAL.search(html)
    return int(match.group(1).replace(",", "")) if match else None


def parse_attachments(html: str) -> list[dict[str, str]]:
    """상세 HTML의 첨부 링크: 파일명("이름 (N Byte)"에서 크기를 뗀 것)과 다운로드 쿼리."""
    return [
        {"name": _FILE_SIZE.sub("", _clean(text)), "query": unescape(query)}
        for query, text in _FILE_LINK.findall(html)
    ]


def parse_gh_complexes(html: str) -> list[ComplexInfo]:
    """상세 HTML의 지구 묶음 → 단지(이름=지구명). 소재지가 없는 지구는 뺀다."""
    complexes: list[ComplexInfo] = []
    name: str | None = None
    address = move_in = ""
    for label_html, value_html in [*_FIELD.findall(html), ("지구명", "")]:
        label = _clean(label_html)
        value = _clean(value_html)
        if label == "지구명":
            if name is not None and address:
                complexes.append(ComplexInfo(name, address, "", "", move_in))
            name, address, move_in = value, "", ""
        elif name is not None and label == "소재지" and not address:
            address, _ = split_building_address(_MAP_BUTTON.sub(" ", value))
        elif name is not None and label == "입주예정월":
            move_in = value
    return complexes


def decide_attachment_use(file_name: str) -> tuple[str | None, AttachmentUse]:
    """파일명 → (공통 분류용 라벨, 쓰임). 공고문만 라벨을 붙이고 나머지는 공통 분류에 맡긴다."""
    extension = file_name.rsplit(".", 1)[-1].lower() if "." in file_name else ""
    if extension in _IMAGE_EXTENSIONS:
        return None, AttachmentUse.DISPLAY
    if _CATALOG_WORDS.search(file_name):
        return None, AttachmentUse.LINK_ONLY
    is_notice = _NOTICE_WORDS.search(file_name) and not _NOT_NOTICE_WORDS.search(file_name)
    if is_notice and extension == "pdf":
        return "공고문(PDF)", AttachmentUse.ANALYZE
    if is_notice and extension in ("hwp", "hwpx"):
        return "공고문(HWP)", AttachmentUse.NOTICE_FALLBACK
    return None, AttachmentUse.ANALYZE


def _detail_params(listing: Mapping[str, Any]) -> dict[str, str]:
    return {key: str(listing[key]) for key in ("previewYn", "pbancNo", "pbancKndCd", "bizTyNm")}


def _get_attr(tag: str, name: str) -> str:
    match = re.search(rf'data-{name}="([^"]*)"', tag, re.I)
    return unescape(match.group(1)) if match else ""


def _clean(cell: str) -> str:
    return re.sub(r"\s+", " ", unescape(_TAG.sub(" ", cell))).strip()


def _parse_date(value: str) -> date | None:
    match = _DATE.search(value)
    return date(*map(int, match.groups())) if match else None
