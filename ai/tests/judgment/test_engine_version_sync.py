"""`ENGINE_VERSION`과 BE 설정 `oinkoink.judgment.engine-version` 기본값이 같은지 본다(-658).

BE는 판정 기록을 저장할 때 판정 API 응답의 `engine_version`으로, 찾을 때 이 설정값으로 재사용 키를
만든다. 두 값이 다르면 저장한 기록을 찾지 못해 추가 질문 조회(A22)가 404로 실패하고 공고를 열 때마다
다시 판정한다. BE 검사(`be-check`)는 `backend/`가 바뀔 때만 돌아서, 엔진 버전을 올리는 쪽인
AI 테스트에 둔다.
"""

import re
from pathlib import Path

from oinkoink_ai.judgment import ENGINE_VERSION

BACKEND_CONFIG = Path(__file__).resolve().parents[3] / "backend/src/main/resources/application.yml"
_ENGINE_VERSION_DEFAULT = re.compile(
    r"^\s*engine-version:\s*\$\{JUDGMENT_ENGINE_VERSION:([^}]+)\}", re.MULTILINE
)


def test_backend_default_matches_engine_version() -> None:
    match = _ENGINE_VERSION_DEFAULT.search(BACKEND_CONFIG.read_text(encoding="utf-8"))

    assert match is not None, f"{BACKEND_CONFIG}에 engine-version 기본값 줄이 없다"
    assert match.group(1) == ENGINE_VERSION, (
        f"BE 기본값 {match.group(1)}, ENGINE_VERSION {ENGINE_VERSION}. "
        "backend/src/main/resources/application.yml의 engine-version 기본값을 같이 올린다"
    )
