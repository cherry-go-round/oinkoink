"""판정용 추출 결과 캐시(`ExtractionCache`, S15P31A303-364). DB 없이 돈다."""

import json
import threading
from pathlib import Path

from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.store.bundle_store import CacheKey, ExtractionCache

JEJU = Path(__file__).parents[1] / "fixtures" / "extraction_samples" / "jeju-youth-purchase.json"
EXTRACTION = ExtractionResult.model_validate(json.loads(JEJU.read_text(encoding="utf-8")))


def key(name: str, revision: int = 0) -> CacheKey:
    return (name, revision, "digest", 1, "2026-11-07 07:00:00+09")


def test_finds_saved_and_misses_other_key() -> None:
    cache = ExtractionCache(2)
    cache.save(key("NV-A-1"), EXTRACTION)

    assert cache.find(key("NV-A-1")) is EXTRACTION
    assert cache.find(key("NV-A-1", revision=1)) is None
    assert cache.find(key("NV-B-1")) is None


def test_drops_least_recently_used() -> None:
    cache = ExtractionCache(2)
    cache.save(key("NV-A-1"), EXTRACTION)
    cache.save(key("NV-B-1"), EXTRACTION)
    cache.find(key("NV-A-1"))  # A를 최근에 썼다
    cache.save(key("NV-C-1"), EXTRACTION)

    assert len(cache) == 2
    assert cache.find(key("NV-B-1")) is None
    assert cache.find(key("NV-A-1")) is EXTRACTION
    assert cache.find(key("NV-C-1")) is EXTRACTION


def test_threads_share_one_cache() -> None:
    cache = ExtractionCache(8)

    def work(n: int) -> None:
        for i in range(200):
            cache.save(key(f"NV-{n}-{i % 16}"), EXTRACTION)
            cache.find(key(f"NV-{n}-{(i + 1) % 16}"))

    threads = [threading.Thread(target=work, args=(n,)) for n in range(4)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()

    assert len(cache) == 8
