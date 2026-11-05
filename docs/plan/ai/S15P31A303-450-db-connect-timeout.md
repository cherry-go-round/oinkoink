# S15P31A303-450 — DB 연결 시간 상한 추가

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-450
- 브랜치: `fix/S15P31A303-450-db-connect-timeout`
- 크기: 보통. 고칠 줄은 적지만 ai-api와 워커가 함께 쓰는 DB 연결 코드다.
- 완료 기준:
  - [ ] 연결 문자열에 `connect_timeout`이 들어가고 설정으로 바꿀 수 있다(테스트)
  - [ ] `test_db_down_is_503`을 유지한다. 연결 실패가 503이고 로컬 실행 시간이 크게 줄어든다(전후 시간 기록)
  - [ ] 지영님 확인: ai-api·워커가 함께 쓰는 값이 판정 호출과 맞는지 본다
  - [ ] pytest·ruff, 리뷰와 develop Merge, 결과 문서 작성

## 왜 필요한가

`store/db.py`가 `connect_timeout`을 정하지 않아 psycopg 기본값 130초를 쓴다. 로컬 `test_db_down_is_503`의 260초는 `localhost`의 두 주소를 130초씩 기다린 값으로 보인다(수정 전후 측정으로 확인한다). DB가 응답하지 않으면 배치 접수와 판정 API도 그만큼 붙잡힐 수 있다.

backend의 배치 호출은 읽기 상한이 3초다. 연결 상한이 이보다 길면 503을 받기 전에 시간 초과로 끝난다.

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/core/config.py`: `postgres_connect_timeout_seconds: int = 2`.
- `ai/src/oinkoink_ai/store/db.py`: `build_conninfo`에 `connect_timeout`을 넣는다.
- `ai/tests/store/`: 연결 문자열에 설정값이 들어가는 테스트.
- `docs/result/ai/S15P31A303-450-db-connect-timeout.md`: 값을 고른 이유와 전후 시간.

## 검증 — 단계 → 확인 방법

- 상한 적용 → `uv run pytest tests/api/test_batches.py --durations=3`. 503을 유지하고 시간이 260초에서 약 4초(주소 2개 × 2초)로 준다.
- 전체 → `uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`.
- DB 테스트 → Docker가 켜져 있으면 `-m db`로 정상 연결이 그대로인지 본다.

## 하지 않을 것

- 테스트 삭제나 연결을 가짜로 바꾸기. 실제 연결 실패가 503이 되는 경로를 확인하는 테스트다.
- 판정 API 시간 상한(상세 1.5초, 묶음 3초) 변경.
- CI 구조 개선.

## 열린 질문

1. **상한을 몇 초로 할까?** 추천: 2초. 앞서 말한 5초는 backend 배치 읽기 상한 3초보다 길어 503을 받지 못한다. libpq도 2초 미만을 권하지 않는다. 다만 판정 상세 상한 1.5초보다는 길어서, 이 경우는 지금처럼 판정 API의 시간 초과로 끝난다. 서버 부하가 커서 정상 연결이 2초를 넘기면 일시 실패가 될 수 있어 환경변수로 바꿀 수 있게 한다.
