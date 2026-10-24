"""ai-api 진입점. 사용자 요청은 받지 않고, backend가 내부망에서만 호출한다."""

import uvicorn
from fastapi import FastAPI

app = FastAPI(title="oinkoink-ai")


@app.get("/health")
def get_health() -> dict[str, str]:
    """프로세스가 요청을 받을 수 있는지만 확인한다. 외부 API(GMS·Upstage) 상태는 보지 않는다."""
    return {"status": "UP"}


def run() -> None:
    """로컬 개발용 실행. 컨테이너는 uvicorn 명령으로 직접 띄운다(S15P31A303-50)."""
    uvicorn.run("oinkoink_ai.main:app", host="127.0.0.1", port=8000)
