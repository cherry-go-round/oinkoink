import pytest

from oinkoink_ai.core.config import Settings


@pytest.fixture
def make_settings(monkeypatch: pytest.MonkeyPatch):
    """개발자 셸의 환경 변수가 섞이지 않는 `Settings`. 필요한 값만 인자로 넣는다."""
    for name in Settings.model_fields:
        monkeypatch.delenv(name.upper(), raising=False)

    def _make(**values: object) -> Settings:
        return Settings(**values)

    return _make
