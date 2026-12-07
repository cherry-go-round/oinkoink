"""Claude를 부르는 클라이언트를 만든다. 프롬프트·구조화 출력 호출은 `extract/`(226).

- GMS(기본): 아래 공통 주소로 공식 SDK를 쓴다.
- Claude API 직접(515): `LLM_PROVIDER=anthropic`이고 `ANTHROPIC_API_KEY`가 있을 때만. 서버 배치가
  Message Batches·프롬프트 캐시로 쓴다(`worker/llm_batch.py`). 키가 없으면 GMS로 동작한다.

GMS 주소는 `<공통 주소>/<제공사 주소>` 꼴이다(예: `https://gateway.example.com/gmsapi/api.anthropic.com`).
설정에는 공통 주소만 두고 제공사 경로는 여기서 붙인다. 공식 SDK에 그 주소를 `base_url`로 넘기고,
키는 `x-api-key` 헤더로 보낸다(PoC poc_extract.py에서 확인한 방식). 재시도는 SDK가 한다:
429·5xx·타임아웃·연결 오류만, `gms_max_retries`번.
"""

import logging

import anthropic
import httpx2

from oinkoink_ai.core.config import Settings, require_secret, require_value
from oinkoink_ai.core.errors import ConfigError

logger = logging.getLogger(__name__)

# 제공사 경로. OpenAI를 쓰게 되면 공통 주소에 "/api.openai.com/v1"을 붙인다(서버는 안 씀, 165)
_ANTHROPIC_PATH = "/api.anthropic.com"


def _build_anthropic_base_url(gms_base_url: str) -> str:
    base = gms_base_url.strip().rstrip("/")
    if "/api." in base:
        raise ConfigError(
            "GMS_BASE_URL에는 제공사 경로 없이 공통 주소만 넣는다 (예: https://gateway.example.com/gmsapi)"
        )
    return base + _ANTHROPIC_PATH


def create_llm_client(
    settings: Settings, *, http_client: httpx2.Client | None = None
) -> anthropic.Anthropic:
    """GMS용 Anthropic 클라이언트. 배치(worker)에서만 쓴다. 판정 API는 외부 호출을 하지 않는다."""
    api_key = require_secret(settings.gms_api_key, "GMS_API_KEY")
    base_url = _build_anthropic_base_url(require_value(settings.gms_base_url, "GMS_BASE_URL"))
    return anthropic.Anthropic(
        api_key=api_key,
        base_url=base_url,
        timeout=settings.gms_timeout_seconds,
        max_retries=settings.gms_max_retries,
        # GMS는 x-api-key만 받는다. 환경에 남은 Bearer 토큰이 섞여 나가지 않게 뺀다
        default_headers={"x-api-key": api_key, "Authorization": anthropic.omit},
        http_client=http_client,
    )


def create_anthropic_client(settings: Settings) -> anthropic.Anthropic | None:
    """Claude API 직접 클라이언트(515). 직접 호출을 고르지 않았거나 키가 없으면 None(GMS로 동작).

    SDK 재시도는 끈다(추출은 `extract/rules.py`가 재시도를 센다, 중복 과금 방지).
    """
    if settings.llm_provider != "anthropic":
        return None
    key = settings.anthropic_api_key.get_secret_value() if settings.anthropic_api_key else ""
    if not key:
        logger.warning("LLM_PROVIDER=anthropic인데 ANTHROPIC_API_KEY가 없어 GMS로 동작한다")
        return None
    return anthropic.Anthropic(
        api_key=key, timeout=settings.anthropic_timeout_seconds, max_retries=0
    )
