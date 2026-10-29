"""판정 API가 공고 버전 id로 `NoticeBundle`을 찾는 곳. DB 로더(-276) 전까지는 샘플 추출 JSON을
읽는다.

샘플 폴더(`JUDGMENT_SAMPLE_DIR`)의 `bundles.json`이 공고 버전 id → 샘플 파일(폴더 기준 상대 경로)·
`judgment_enabled`·`has_published_revision`을 적는다. 라우트는 `get_bundle_finder` 의존성으로 받으니
-276은 이 의존성만 바꾼다.
"""

from __future__ import annotations

import json
from collections.abc import Callable
from functools import lru_cache
from pathlib import Path
from typing import Annotated, Any

from fastapi import Depends

from oinkoink_ai.core.config import Settings, get_settings
from oinkoink_ai.judgment import NoticeBundle, NoticeHead
from oinkoink_ai.schema import SCHEMA_VERSION, ExtractionResult

INDEX_FILE = "bundles.json"

# 공고 버전 id → 번들. 찾지 못하면 None(판정 API는 NOT_READY로 낸다)
BundleFinder = Callable[[str], NoticeBundle | None]


class SampleBundleStore:
    """샘플 폴더 하나. 같은 파일을 요청마다 다시 읽지 않게 읽은 번들을 담아 둔다."""

    def __init__(self, sample_dir: Path):
        self._sample_dir = sample_dir
        self._index: dict[str, dict[str, Any]] = json.loads(
            (sample_dir / INDEX_FILE).read_text(encoding="utf-8")
        )
        self._bundles: dict[str, NoticeBundle] = {}

    def find_bundle(self, notice_version_id: str) -> NoticeBundle | None:
        entry = self._index.get(notice_version_id)
        if entry is None:
            return None
        if notice_version_id not in self._bundles:
            self._bundles[notice_version_id] = self._read_bundle(entry)
        return self._bundles[notice_version_id]

    def _read_bundle(self, entry: dict[str, Any]) -> NoticeBundle:
        raw = json.loads((self._sample_dir / entry["file"]).read_text(encoding="utf-8"))
        notice_version = raw["notice_version"][0]
        head = NoticeHead(
            notice_version_id=notice_version["notice_version_id"],
            rule_revision=notice_version["rule_revision"],
            schema_version=notice_version["schema_version"],
            apply_track_ids=tuple(t["apply_track_id"] for t in raw["apply_track"]),
        )
        # 모르는 스키마 버전은 모델로 읽을 수 없다. 머리 정보만으로 걸러내기가 답한다(D17)
        extraction = (
            ExtractionResult.model_validate(raw) if head.schema_version == SCHEMA_VERSION else None
        )
        return NoticeBundle(
            head=head,
            extraction=extraction,
            judgment_enabled=entry["judgment_enabled"],
            has_published_revision=entry["has_published_revision"],
        )


@lru_cache
def get_sample_bundle_store(sample_dir: str) -> SampleBundleStore:
    return SampleBundleStore(Path(sample_dir))


def find_no_bundle(_: str) -> NoticeBundle | None:
    """샘플 폴더를 정하지 않았을 때. 모든 공고가 NOT_READY다."""
    return None


def get_bundle_finder(settings: Annotated[Settings, Depends(get_settings)]) -> BundleFinder:
    if settings.judgment_sample_dir is None:
        return find_no_bundle
    return get_sample_bundle_store(settings.judgment_sample_dir).find_bundle
