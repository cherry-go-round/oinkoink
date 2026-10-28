"""여러 단계가 함께 쓰는 예외. 메시지에 키·요청 본문·사용자 값을 넣지 않는다."""


class ConfigError(RuntimeError):
    """필요한 환경 변수가 비어 있다. 메시지에는 변수 이름만 담는다."""


class ExternalServiceError(RuntimeError):
    """외부 API(Upstage·GMS) 호출이 재시도 후에도 실패했다.

    `retryable`은 다음 배치에서 다시 시도할 만한 실패인지(429·5xx·타임아웃·연결 오류)다.
    """

    def __init__(self, service: str, message: str, *, status_code: int | None, retryable: bool):
        self.service = service
        self.status_code = status_code
        self.retryable = retryable
        super().__init__(f"{service}: {message}")
