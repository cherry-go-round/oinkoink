import re
from pathlib import Path

import pytest

from oinkoink_ai.core.config import Settings
from oinkoink_ai.core.errors import ConfigError
from oinkoink_ai.core.llm import create_llm_client
from oinkoink_ai.core.upstage import UpstageClient

FAKE_KEY = "test-upstage-key-0000"


ENV_EXAMPLE = Path(__file__).resolve().parents[2] / ".env.example"
_EXAMPLE_LINE = re.compile(r"^#?\s*([A-Z][A-Z0-9_]*)=(.*)$")


def _read_env_example() -> dict[str, str | None]:
    """`.env.example`의 변수 → 값. 주석 처리된 줄(`# KEY=…`)은 None."""
    names: dict[str, str | None] = {}
    for line in ENV_EXAMPLE.read_text(encoding="utf-8").splitlines():
        match = _EXAMPLE_LINE.match(line.strip())
        if match:
            names[match.group(1)] = None if line.lstrip().startswith("#") else match.group(2)
    return names


def test_reads_environment_variables(make_settings, monkeypatch: pytest.MonkeyPatch) -> None:
    make_settings()  # 환경 변수 비우기
    monkeypatch.setenv("UPSTAGE_API_KEY", "from-env")
    monkeypatch.setenv("POSTGRES_PORT", "6543")

    settings = Settings()

    assert settings.upstage_api_key is not None
    assert settings.upstage_api_key.get_secret_value() == "from-env"
    assert settings.postgres_port == 6543


def test_does_not_read_env_file(
    make_settings, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    make_settings()  # 환경 변수 비우기
    (tmp_path / ".env").write_text("UPSTAGE_API_KEY=from-file\n", encoding="utf-8")
    monkeypatch.chdir(tmp_path)

    assert Settings.model_config.get("env_file") is None
    assert Settings().upstage_api_key is None


def test_env_example_lists_every_setting() -> None:
    # 변수 이름의 원본은 .env.example이다. 코드와 목록이 어긋나면 실패한다
    assert set(_read_env_example()) == {name.upper() for name in Settings.model_fields}


def test_env_example_blank_values_use_defaults(
    make_settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    make_settings()  # 환경 변수 비우기
    # uv run --env-file .env 는 빈 칸(KEY=)을 빈 문자열로 넣는다
    for name, value in _read_env_example().items():
        if value is not None:
            monkeypatch.setenv(name, value)

    settings = Settings()

    assert settings.postgres_host == "localhost"
    assert settings.postgres_port == 5432
    assert settings.aws_region == "ap-northeast-2"
    assert settings.log_level == "INFO"
    assert settings.list_secret_values() == []


def test_defaults_without_env(make_settings) -> None:
    settings = make_settings()

    assert settings.gms_extract_model == "claude-sonnet-5-5"
    assert settings.postgres_port == 5432
    assert settings.aws_region == "ap-northeast-2"
    assert settings.list_secret_values() == []


def test_repr_hides_secrets(make_settings) -> None:
    settings = make_settings(upstage_api_key=FAKE_KEY, postgres_password="pw-0000-0000")

    assert FAKE_KEY not in repr(settings)
    assert "pw-0000-0000" not in repr(settings)
    assert sorted(settings.list_secret_values()) == sorted([FAKE_KEY, "pw-0000-0000"])


def test_missing_upstage_key_names_variable(make_settings) -> None:
    with pytest.raises(ConfigError, match="UPSTAGE_API_KEY"):
        UpstageClient(make_settings())


def test_gms_defaults_to_no_credentials_or_endpoint(make_settings) -> None:
    settings = make_settings()

    assert settings.gms_base_url is None
    with pytest.raises(ConfigError, match="GMS_BASE_URL"):
        create_llm_client(make_settings(gms_api_key=FAKE_KEY))
    with pytest.raises(ConfigError, match="GMS_API_KEY"):
        create_llm_client(settings)


def test_blank_gms_base_url_names_variable(make_settings) -> None:
    settings = make_settings(gms_api_key="test-gms-key-0000", gms_base_url="  ")

    with pytest.raises(ConfigError, match="GMS_BASE_URL") as error:
        create_llm_client(settings)
    assert "test-gms-key-0000" not in str(error.value)


def test_blank_key_counts_as_missing(make_settings) -> None:
    with pytest.raises(ConfigError, match="GMS_API_KEY"):
        create_llm_client(make_settings(gms_api_key="  "))
