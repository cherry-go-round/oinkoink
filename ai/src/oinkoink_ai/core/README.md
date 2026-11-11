# core

여러 단계가 함께 쓰는 기반 코드를 둔다(S15P31A303-224).

## 파일

| 파일 | 내용 | 쓰는 곳 |
| --- | --- | --- |
| `config.py` | `Settings`(환경 변수만 읽음. 파일은 서버는 compose `env_file`, 로컬은 `uv run --env-file .env`가 넣는다), `get_settings()`, `require_secret`·`require_value` | 전부. FastAPI에서는 `Depends(get_settings)` |
| `errors.py` | `ConfigError`(빈 환경 변수), `ExternalServiceError`(외부 API 최종 실패, `retryable`) | 전부 |
| `logging.py` | `configure_logging()`, 비밀값 가림 필터 | `main.py`, `worker/` 진입점 |
| `upstage.py` | `UpstageClient.fetch_parse_result()`: 파일 하나를 보내 응답 JSON을 그대로 받는다 | `parse/`(225) |
| `llm.py` | `create_llm_client()`: GMS 주소로 Anthropic SDK 클라이언트를 만든다. `create_anthropic_client()`: `LLM_PROVIDER=anthropic`이고 `ANTHROPIC_API_KEY`가 있으면 Claude API 직접 클라이언트(515, SDK 재시도 끔), 아니면 None(GMS로 동작) | `extract/`(226), `worker/`(배치 Message Batches) |

환경 변수 이름과 기본값은 `ai/.env.example`에 있다. 키가 비어 있어도 서버는 뜨고, 그 키가 필요한 클라이언트를 만들 때만 `ConfigError`가 난다.

## 재시도

- 429·5xx·타임아웃·연결 오류만 다시 보낸다. 400·401·403·404·422는 바로 실패한다. 같은 요청은 다시 보내도 같고 크레딧만 쓴다.
- Upstage: tenacity, 최대 `UPSTAGE_MAX_ATTEMPTS`번(기본 3), 지수 대기(5초부터, 최대 60초).
- GMS(Claude): SDK 내장 재시도 `GMS_MAX_RETRIES`번(기본 2).
- 재시도 후에도 실패하면 예외를 그대로 올린다. `None`이나 빈 값으로 바꾸지 않는다([함수 네이밍](../../../../docs/conventions/ai/function-naming.md) 3절).

## 로그에 남기지 않는 것

- 키·비밀번호. `Settings`의 비밀값은 `SecretStr`이라 repr에 안 나오고, 로그 필터가 메시지에 섞인 값을 `***`로 바꾼다.
- 외부 API 요청·응답 본문. `httpx`·`httpx2`·`anthropic` logger는 WARNING 이상만 남긴다. `ExternalServiceError` 메시지에도 상태 코드만 담는다.
- 사용자 개인 조건 값(판정 스냅샷). 로그 호출에는 id·건수·상태 코드·소요 시간만 넘긴다. 필터로 거를 수 없는 값이라 로그 호출에 넣지 않는 것이 규칙이다(실패 정책 4.4).

## 두지 않는 것

- 단계별 업무 코드 → `collect/`·`parse/`·`extract/`·`validate/`·`store/`. Upstage 응답을 조항으로 바꾸는 일, 프롬프트와 구조화 출력 호출도 각 단계에 둔다.
- 비밀값. 키·비밀번호는 코드나 저장소에 두지 않고 환경 변수로만 받는다.
- DB 연결·S3 업로드. 접속 정보 설정만 여기 있고, 연결(`store/db.py`의 `open_connection`)과 저장 코드는 `store/`(228)에 있다.
