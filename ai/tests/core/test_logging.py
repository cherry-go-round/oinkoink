import logging
from collections.abc import Iterator

import pytest

from oinkoink_ai.core.logging import MASK, SecretMaskFilter, configure_logging

FAKE_KEY = "test-upstage-key-0000"


@pytest.fixture
def restore_root_logger() -> Iterator[None]:
    root = logging.getLogger()
    handlers, level = list(root.handlers), root.level
    yield
    root.handlers[:] = handlers
    root.setLevel(level)


def test_mask_filter_replaces_secret_in_args() -> None:
    record = logging.LogRecord("t", logging.INFO, __file__, 1, "key=%s", (FAKE_KEY,), None)

    SecretMaskFilter([FAKE_KEY]).filter(record)

    assert record.getMessage() == f"key={MASK}"


def test_mask_filter_ignores_short_values() -> None:
    record = logging.LogRecord("t", logging.INFO, __file__, 1, "status ok", None, None)

    SecretMaskFilter(["ok"]).filter(record)

    assert record.getMessage() == "status ok"


def test_configure_logging_masks_and_quiets_http_loggers(
    restore_root_logger: None, capsys: pytest.CaptureFixture[str]
) -> None:
    configure_logging("info", [FAKE_KEY])
    configure_logging("info", [FAKE_KEY])  # 두 번 불러도 handler는 하나

    logging.getLogger("oinkoink_ai.test").info("Bearer %s", FAKE_KEY)
    logging.getLogger("httpx2").info("POST https://example/?key=%s", FAKE_KEY)

    err = capsys.readouterr().err
    assert err.count("oinkoink_ai.test") == 1
    assert FAKE_KEY not in err
    assert f"Bearer {MASK}" in err
    assert "httpx2" not in err
