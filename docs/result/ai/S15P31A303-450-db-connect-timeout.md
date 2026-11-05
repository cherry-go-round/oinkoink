# S15P31A303-450 — DB 연결 시간 상한 추가

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-450
- 브랜치: `fix/S15P31A303-450-db-connect-timeout`
- 계획서: [S15P31A303-450-db-connect-timeout.md](../../plan/ai/S15P31A303-450-db-connect-timeout.md)
- 한 줄 요약: DB 연결 상한을 psycopg 기본 130초에서 2초로 줄였다. 로컬 전체 테스트가 270초에서 14초가 되었다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `ai/src/oinkoink_ai/core/config.py` | `postgres_connect_timeout_seconds`(기본 2) |
| `ai/src/oinkoink_ai/store/db.py` | 연결 문자열에 `connect_timeout` |
| `ai/tests/store/test_db.py`(새 파일) | 연결 문자열 테스트 |
| `ai/.env.example`, `ai/src/oinkoink_ai/store/README.md` | 설명 |

## 3. 코드

- **원인:** `connect_timeout`을 정하지 않으면 psycopg가 주소마다 130초까지 기다린다. `test_db_down_is_503`의 260초는 `localhost` 주소 2개를 기다린 값으로 보이고, 상한을 2초로 두자 4초가 되어 같은 비율로 줄었다.
- **2초인 이유:** backend 배치 호출의 읽기 상한이 3초다. 이보다 길면 backend가 503을 받기 전에 시간 초과로 끝난다.
- **판정 API:** 상세 상한 1.5초, 묶음 상한 3초는 바꾸지 않았다. 상세는 DB가 응답하지 않으면 지금처럼 판정 API의 시간 초과로 먼저 끝난다.
- **테스트:** `test_db_down_is_503`은 그대로 둔다. 실제 연결 실패가 503이 되는 경로를 확인한다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `test_db_down_is_503` 실행 시간 | 260.04초 → 4.07초, 503 유지 |
| `uv run pytest` | 270.32초 → 13.67초. 1063 passed, 38 skipped |
| `uv run pytest -m db`(postgres:18.6) | 38 passed |
| `uv run ruff check .`, `uv run ruff format --check .` | 통과 |

- 생략·실행 불가 항목과 이유: 서버에서 DB를 끊어 보지 않았다. 개발 서비스에 영향을 주므로 테스트로만 확인했다. 시간 측정은 Windows 로컬 값이다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`e61bdf1`)에서 분기했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 지영님 확인, 리뷰와 머지.
- 남은 작업·위험:
  - **서버 부하:** 부하가 커서 정상 연결이 2초를 넘기면 일시 실패가 된다. 그때는 `POSTGRES_CONNECT_TIMEOUT_SECONDS`로 올린다. 배치 접수는 backend가 503을 재시도하고, 워커는 다음 차례에 다시 연결한다.
  - **CI 효과:** 거의 없다. 수정 전 CI `ai-test`가 설치 포함 43초였다(11/05 job #833548). 260초 대기는 Windows 로컬에서만 나타났다. 효과는 로컬 테스트 시간과 DB 장애 때의 응답이다.
