"""평면도 찾기의 입력·결과(623). 기관·출처와 무관한 모양이다."""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import StrEnum

from oinkoink_ai.schema.codes import Agency


class FloorPlanSource(StrEnum):
    """평면도를 찾은 곳."""

    LH_NOTICE = "LH_NOTICE"  # LH청약플러스 공고 상세 화면
    GH_NOTICE = "GH_NOTICE"  # GH주택청약센터 공고 상세 화면
    MYHOME = "MYHOME"  # 마이홈포털 전국 임대주택(기존 LH 단지)
    SH_HOUSEINFO = "SH_HOUSEINFO"  # SH주택정보(SH 단지)


@dataclass(frozen=True)
class FloorPlanRef:
    """찾은 평면도 한 장. 아직 받지 않았다."""

    source: FloorPlanSource
    image_url: str
    file_name: str  # 원문 파일명이나 이미지 이름
    house_type: str | None  # 주택형 기관 원값. 한 장에 모든 형이 있으면 None
    # 평면도가 속한 단지 이름 원값(SH 모집단위·우리 단지·GH 지구명). 모르면 None(628)
    complex_name: str | None = None


@dataclass(frozen=True)
class NoticeComplex:
    """공고에 저장한 단지(`notice_complex`). 주소는 원문과 도로명주소 검색 결과다."""

    name: str
    source_address: str
    road_address: str | None = None


@dataclass(frozen=True)
class RecruitComplex:
    """추출한 모집단위 중 단지(`recruit_unit`, COMPLEX)의 이름과 시군구."""

    name: str
    sigungu: str | None


@dataclass(frozen=True)
class FloorPlanTarget:
    """평면도를 찾을 공고 버전 하나."""

    notice_version_id: str  # 계약 id NV-…
    agency: Agency
    source_url: str | None  # 공고 상세 화면 주소
    complexes: list[NoticeComplex] = field(default_factory=list)
    recruit_complexes: list[RecruitComplex] = field(default_factory=list)
