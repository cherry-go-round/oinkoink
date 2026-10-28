"""로깅 설정.

로그에 남기지 않는 것: 키·비밀번호, 외부 API 요청·응답 본문, 사용자 개인 조건 값(판정 스냅샷).
로그 호출에는 id·건수·상태 코드·소요 시간만 쓴다. 아래 가림 필터는 실수로 섞인 키를 막는
마지막 장치이고, 개인 조건 값은 애초에 로그 호출에 넘기지 않는다(실패 정책 4.4).
"""

import logging
from collections.abc import Iterable

LOG_FORMAT = "%(asctime)s %(levelname)s %(name)s %(message)s"
MASK = "***"

# 요청 URL·헤더를 DEBUG/INFO로 찍는 외부 라이브러리. WARNING 이상만 남긴다
_NOISY_LOGGERS = ("httpx", "httpx2", "httpcore", "anthropic")


class SecretMaskFilter(logging.Filter):
    """로그 메시지에 섞인 비밀값을 `***`로 바꾼다."""

    def __init__(self, secrets: Iterable[str]):
        super().__init__()
        # 짧은 값은 일반 낱말까지 가릴 수 있어 8자 이상만 다룬다
        self._secrets = sorted({s for s in secrets if len(s) >= 8}, key=len, reverse=True)

    def filter(self, record: logging.LogRecord) -> bool:
        if not self._secrets:
            return True
        message = record.getMessage()
        masked = message
        for secret in self._secrets:
            masked = masked.replace(secret, MASK)
        if masked != message:
            record.msg = masked
            record.args = None
        return True


def configure_logging(level: str = "INFO", secrets: Iterable[str] = ()) -> None:
    """루트 logger에 한 줄 텍스트 handler 하나를 둔다. 여러 번 불러도 handler가 늘지 않는다."""
    root = logging.getLogger()
    for handler in list(root.handlers):
        if getattr(handler, "_oinkoink", False):
            root.removeHandler(handler)

    handler = logging.StreamHandler()
    handler._oinkoink = True  # type: ignore[attr-defined]
    handler.setFormatter(logging.Formatter(LOG_FORMAT))
    handler.addFilter(SecretMaskFilter(secrets))
    root.addHandler(handler)
    root.setLevel(level.upper())

    for name in _NOISY_LOGGERS:
        logging.getLogger(name).setLevel(logging.WARNING)
