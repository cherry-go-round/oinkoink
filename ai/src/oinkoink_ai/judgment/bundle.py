"""판정에 쓰는 공고 한 버전 `NoticeBundle`(설계 4절). 지금은 샘플 JSON으로, 나중에 DB 로더(-276)가
같은 모양으로 만든다.

스키마 모델은 아는 버전(`SCHEMA_VERSION`)만 읽는다. 모르는 버전 공고도 0단계 걸러내기(D17)가
경로마다 NEEDS_REVIEW를 내야 해서, 버전과 상관없이 읽을 수 있는 공고 머리 정보(`NoticeHead`)를
따로 둔다.
"""

from __future__ import annotations

from dataclasses import dataclass

from oinkoink_ai.judgment.legacy_fields import replace_legacy_rule_fields
from oinkoink_ai.schema import ExtractionResult


@dataclass(frozen=True)
class NoticeHead:
    """스키마 버전과 상관없이 로더가 먼저 읽는 공고 버전 행·경로 id."""

    notice_version_id: str
    rule_revision: int
    schema_version: str
    apply_track_ids: tuple[str, ...]


@dataclass(frozen=True)
class NoticeBundle:
    """`extraction`은 아는 스키마 버전일 때만 채운다. 판정 미지원·규칙 미공개면 비워도 된다.
    옛 칸 이름 규칙은 `replace_legacy_rule_fields`로 바꾼 뒤 넣는다(`create`가 바꾼다). 판정마다
    추출 결과 전체를 다시 훑지 않게 번들을 만들 때 한 번만 바꾼다(-364).

    `judgment_enabled`(매핑표)와 `has_published_revision`(공개된 규칙 차수)은 0단계 걸러내기가
    읽는다(-273). 최종 판단은 Python이 하고, Java(-236)는 재사용 판단에만 읽는다.
    """

    head: NoticeHead
    extraction: ExtractionResult | None = None
    judgment_enabled: bool = True
    has_published_revision: bool = True

    @classmethod
    def create(
        cls,
        extraction: ExtractionResult,
        judgment_enabled: bool = True,
        has_published_revision: bool = True,
    ) -> NoticeBundle:
        """아는 스키마 버전의 추출 결과로 만든다. 머리 정보는 추출 결과에서 꺼낸다."""
        notice_version = extraction.notice_version[0]
        head = NoticeHead(
            notice_version_id=notice_version.notice_version_id,
            rule_revision=notice_version.rule_revision,
            schema_version=notice_version.schema_version,
            apply_track_ids=tuple(t.apply_track_id for t in extraction.apply_track),
        )
        converted = replace_legacy_rule_fields(extraction)
        return cls(head, converted, judgment_enabled, has_published_revision)
