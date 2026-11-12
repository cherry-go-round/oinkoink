"""판정 API가 공고 버전 id로 `NoticeBundle`을 찾는 곳.

기본은 housing DB(`store/bundle_store.py`, -276)다. 요청 하나에 연결 1개를 열어 상세 1건·묶음
최대 100건을 그 연결로 읽고 닫는다. 연결은 라우트의 계산 스레드 안에서 열고 닫아서, 시간 상한으로
응답을 먼저 보내도 아직 읽는 중인 연결을 다른 쪽이 닫지 않는다. 공개 차수 추출 결과는 워커
프로세스마다 캐시 하나에 담는다(`JUDGMENT_BUNDLE_CACHE_SIZE`, -364).

`JUDGMENT_SAMPLE_DIR`를 정하면 DB 대신 샘플 추출 JSON을 읽는다(로컬 확인·테스트용). 폴더의
`bundles.json`이 공고 버전 id → 샘플 파일(폴더 기준 상대 경로)·`judgment_enabled`·
`has_published_revision`을 적는다.
"""

from __future__ import annotations

import json
from collections.abc import Callable, Iterator
from contextlib import AbstractContextManager, contextmanager, nullcontext
from functools import lru_cache, partial
from pathlib import Path
from typing import Annotated, Any

from fastapi import Depends

from oinkoink_ai.core.config import Settings, get_settings
from oinkoink_ai.judgment import NoticeBundle, NoticeHead
from oinkoink_ai.judgment.legacy_fields import replace_legacy_rule_fields
from oinkoink_ai.schema import SCHEMA_VERSION, ExtractionResult
from oinkoink_ai.store.bundle_store import ExtractionCache, find_notice_bundle
from oinkoink_ai.store.db import open_connection

INDEX_FILE = "bundles.json"

# 공고 버전 id → 번들. 찾지 못하면 None(판정 API는 NOT_READY로 낸다)
BundleFinder = Callable[[str], NoticeBundle | None]
# 요청 하나 동안 쓸 찾기 함수를 연다. 블록이 끝나면 연결 등을 닫는다
BundleSource = Callable[[], AbstractContextManager[BundleFinder]]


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
        # 모르는 스키마 버전은 모델로 읽을 수 없다. 머리 정보만으로 걸러내기가 답한다(D17).
        # 옛 칸 이름 샘플은 여기서 한 번 카탈로그 이름으로 바꾼다(-414 D1, -364)
        extraction = (
            replace_legacy_rule_fields(ExtractionResult.model_validate(raw))
            if head.schema_version == SCHEMA_VERSION
            else None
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


@lru_cache
def get_extraction_cache(max_items: int) -> ExtractionCache | None:
    return ExtractionCache(max_items) if max_items > 0 else None


@contextmanager
def open_db_bundle_finder(settings: Settings) -> Iterator[BundleFinder]:
    """연결 1개를 열고 그 연결로 찾는 함수를 준다. 읽기만 하니 블록이 끝나면 그냥 닫힌다."""
    cache = get_extraction_cache(settings.judgment_bundle_cache_size)
    with open_connection(settings) as conn:
        yield partial(find_notice_bundle, conn, cache=cache)


def get_bundle_source(settings: Annotated[Settings, Depends(get_settings)]) -> BundleSource:
    if settings.judgment_sample_dir is not None:
        find = get_sample_bundle_store(settings.judgment_sample_dir).find_bundle
        return lambda: nullcontext(find)
    return partial(open_db_bundle_finder, settings)
