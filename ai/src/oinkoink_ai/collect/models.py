"""수집 결과 데이터. 기관과 무관하다(LH·SH·GH 어댑터가 같은 모양을 돌려준다).

DB에는 쓰지 않는다. 공고·버전·문서 행 저장과 파이프라인 연결은 배치 흐름(`worker/batch.py`,
294)이 한다.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import asdict, dataclass, field
from datetime import date, datetime
from enum import StrEnum
from typing import Any

from oinkoink_ai.schema.codes import Agency, CollectStatus, DocumentKind, FileFormat
from oinkoink_ai.store.collect_store import CollectAttempt


class AttachmentUse(StrEnum):
    """첨부를 어떻게 다룰지. 어댑터가 기관 라벨을 보고 정한다."""

    ANALYZE = "ANALYZE"  # 받아서 파이프라인이 파싱한다(공고문·별표·Q&A·주택목록·양식)
    DISPLAY = "DISPLAY"  # 받되 파싱하지 않는다(단지 이미지)
    LINK_ONLY = "LINK_ONLY"  # 받지 않고 원본 URL만 남긴다(카탈로그, 1차 MVP 아님)
    # 공고문 HWP·HWPX. 같은 공고의 공고문 PDF를 못 받았을 때만 받는다(같은 글을 두 번 파싱 안 함)
    NOTICE_FALLBACK = "NOTICE_FALLBACK"


@dataclass(frozen=True)
class ListedNotice:
    """기관 목록의 게시글 한 건."""

    agency: Agency
    source_notice_id: str  # 기관 게시글 식별값(LH PAN_ID)
    title: str
    post_url: str | None
    posted_on: date | None
    listing: Mapping[str, Any] = field(default_factory=dict)  # 목록 행 원값(기관 필드 그대로)
    # 목록에 적힌 접수 마감일과 「마감」 상태(518 처리 순서). 목록에 없으면(SH) None·False
    closes_on: date | None = None
    is_closed: bool = False


@dataclass(frozen=True)
class AttachmentRef:
    """상세에서 찾은 첨부 하나. 아직 받지 않았다."""

    source_label: str  # 원문 파일명
    category_label: str | None  # 기관 첨부 분류 라벨(LH "공고문(PDF)" 등)
    source_url: str
    use: AttachmentUse = AttachmentUse.ANALYZE
    # 단지 이미지가 속한 단지명 원값(LH `dsSbdAhfl`, 783). `ComplexInfo.name`과 같은 글자다
    complex_name: str | None = None


@dataclass(frozen=True)
class ComplexHouseType:
    """단지의 주택형 한 줄(LH 공급정보 `dsList01`·`dsList02`, 783). 숫자로 못 읽은 칸은 None."""

    house_type: str  # 기관 원값("16A형(대학생, 청년)", "74.9300A")
    exclusive_area: float | None  # 전용면적(㎡)
    supply_area: float | None  # 공급면적(㎡)
    total_household_count: int | None  # 단지의 그 주택형 총세대
    supply_household_count: int | None  # 이번 공고 공급 세대(LH NOW_HSH_CNT, 060은 없음)
    deposit_amount: int | None  # 임대보증금(원). 060만 숫자, 나머지는 "공고문 참조"라 None
    monthly_rent: int | None  # 월임대료(원). 보증금과 같다
    source_row: Mapping[str, Any] = field(default_factory=dict)  # 행 원값


@dataclass(frozen=True)
class ComplexSchedule:
    """단지별 공급 일정 한 줄(LH 상세 `dsSplScdl`, 783). 날짜는 YYYY-MM-DD, 없으면 None."""

    application_start: date | None  # 청약 접수 시작
    application_end: date | None  # 청약 접수 마감
    application_period: str | None  # 접수 일시 원문("2026.11.10 10:00 ~ 2026.11.12 17:10")
    document_target_announcement: date | None  # 서류제출 대상자 발표
    document_start: date | None  # 서류 접수 시작
    document_end: date | None  # 서류 접수 마감
    winner_announcement: date | None  # 당첨자 발표
    contract_start: date | None
    contract_end: date | None
    source_row: Mapping[str, Any] = field(default_factory=dict)  # 행 원값


@dataclass(frozen=True)
class ComplexInfo:
    """기관 상세의 단지 한 곳(LH `dsSbd`, 504). 값은 기관 원값 그대로이고 좌표는 없다.

    LH는 한 공고 안에서 단지명을 단지·이미지·일정·공급 블록에 같은 글자로 준다. 그래서 단지명으로
    주택형·일정을 이 단지에 붙인다(783).
    """

    name: str
    address: str
    detail_address: str  # 주소가 동까지만이면 번지·도로명이 여기 온다("갈매중앙로25 (갈매6단지)")
    household_count: str
    move_in_month: str  # 입주 예정월. 형식이 공고마다 다르다("2018.06", "2018년 11월")
    source_row: Mapping[str, Any] = field(default_factory=dict)  # `dsSbd` 행 원값(783)
    house_types: list[ComplexHouseType] = field(default_factory=list)
    schedules: list[ComplexSchedule] = field(default_factory=list)


class SourceResponseKind(StrEnum):
    """기관 API 응답 원본 종류(DB `notice_source_response.source_kind`, 783)."""

    LH_DETAIL = "LH_DETAIL"
    LH_SUPPLY = "LH_SUPPLY"


@dataclass(frozen=True)
class NoticeDetail:
    attachments: list[AttachmentRef]
    complexes: list[ComplexInfo] = field(default_factory=list)
    # 기관 API 응답 원본(블록 목록 그대로). 받지 못한 종류는 없다
    source_responses: Mapping[SourceResponseKind, list[dict[str, Any]]] = field(
        default_factory=dict
    )


@dataclass(frozen=True)
class CollectedFile:
    """첨부 하나의 수집 결과. 받지 않았거나 실패했으면 해시·S3 키가 비어 있다."""

    source_label: str
    category_label: str | None
    source_url: str
    use: AttachmentUse
    document_kind: DocumentKind
    file_format: FileFormat | None = None  # 앞 바이트로 판정한 실제 형식. 못 받았으면 None
    extension: str | None = None  # S3 키의 확장자(이미지는 jpg·png·bmp·gif)
    content_hash: str | None = None
    s3_key: str | None = None
    size: int | None = None
    failure_reason: str | None = None
    complex_name: str | None = None  # 단지 이미지가 속한 단지명 원값(783)

    @property
    def display_only(self) -> bool:
        """파싱하지 않는 첨부(단지 이미지·카탈로그)."""
        return self.use in (AttachmentUse.DISPLAY, AttachmentUse.LINK_ONLY)

    @property
    def is_downloaded(self) -> bool:
        return self.s3_key is not None


@dataclass(frozen=True)
class CollectedNotice:
    agency: Agency
    source_notice_id: str
    title: str
    post_url: str | None
    posted_on: date | None
    collected_at: datetime
    collect_status: CollectStatus
    files: list[CollectedFile]
    listing: Mapping[str, Any] = field(default_factory=dict)
    complexes: list[ComplexInfo] = field(default_factory=list)  # 기관 상세의 단지 목록(LH·GH)
    source_responses: Mapping[SourceResponseKind, list[dict[str, Any]]] = field(
        default_factory=dict
    )  # 기관 API 응답 원본(783)


@dataclass(frozen=True)
class CollectResult:
    notices: list[CollectedNotice]
    attempts: list[CollectAttempt]
    # 목록에는 있지만 이미 저장해서 상세·첨부를 받지 않은 게시글(배치 흐름 294)
    skipped_notice_ids: list[str] = field(default_factory=list)

    @property
    def is_list_failed(self) -> bool:
        return any(a.target == "LIST" and a.result == "FAILED" for a in self.attempts)

    def to_json_dict(self) -> dict[str, Any]:
        """`--out` 파일용 JSON 모양. 날짜·코드값은 문자열."""
        return {
            "notices": [
                {
                    **asdict(notice),
                    "files": [{**asdict(f), "display_only": f.display_only} for f in notice.files],
                }
                for notice in self.notices
            ],
            "attempts": [asdict(a) for a in self.attempts],
            "skipped_notice_ids": self.skipped_notice_ids,
        }
