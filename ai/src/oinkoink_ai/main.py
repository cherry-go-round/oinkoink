"""ai-api 진입점. 사용자 요청은 받지 않고, backend가 내부망에서만 호출한다."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import uvicorn
from fastapi import FastAPI

from oinkoink_ai.api.batches import router as batches_router
from oinkoink_ai.api.judgments import router as judgments_router
from oinkoink_ai.core.config import get_settings
from oinkoink_ai.core.logging import configure_logging


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    """시작할 때 로깅을 한 번 설정한다. 키가 비어 있어도 서버는 뜬다."""
    settings = get_settings()
    configure_logging(settings.log_level, settings.list_secret_values())
    yield


app = FastAPI(title="oinkoink-ai", lifespan=lifespan)
app.include_router(judgments_router)
app.include_router(batches_router)


@app.get("/health")
def get_health() -> dict[str, str]:
    """프로세스가 요청을 받을 수 있는지만 확인한다. 외부 API(GMS·Upstage) 상태는 보지 않는다."""
    return {"status": "UP"}


def run() -> None:
    """로컬 개발용 실행. 컨테이너는 uvicorn 명령으로 직접 띄운다(S15P31A303-50)."""
    uvicorn.run("oinkoink_ai.main:app", host="127.0.0.1", port=8000)
