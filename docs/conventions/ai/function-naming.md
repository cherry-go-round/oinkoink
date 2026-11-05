# 함수 네이밍 컨벤션 — Python / FastAPI

## 1. 기본 형태

- 함수·메서드·변수는 `snake_case`로 작성하고, 기본적으로 **동사 + 대상**을 사용한다: `get_notice`, `update_collect_status`.
- 단건 대상은 단수, 목록·여러 대상은 복수로 표현한다: `get_notice` / `list_notices`.
- 같은 개념에는 같은 용어를 사용한다. 서로 다른 개념을 같은 이름으로 표현하지 않는다(아래 용어표).
- 구체적인 이름을 사용한다. `get_data`, `process_info`, `handle`처럼 대상·동작이 불분명한 이름을 피한다.
- 클래스는 `PascalCase`, 상수는 `UPPER_SNAKE_CASE`, 모듈·패키지는 짧은 `snake_case`, 모듈 밖에서 쓰지 않는 이름은 앞에 `_`를 붙인다.
- 약어는 PEP 8을 따른다. 클래스 이름에서는 약어를 모두 대문자로 쓰고(`LHNoticeClient`, `S3DocumentStore`), `snake_case`에서는 소문자로 쓴다(`lh_notice_id`, `s3_key`). 백엔드(Java) 규칙과 다른 부분이며 Python 규칙을 우선한다.
- 외부 라이브러리·외부 API·자동 생성 코드의 이름과 계약은 유지한다.

대소문자 규칙은 Ruff의 `N`(pep8-naming) 규칙이 검사한다. 동사·용어 규칙은 린트로 강제할 수 없으므로 리뷰에서 확인한다.

### 용어 (초안)

스키마 ver1.2(S15P31A303-153) 이름을 따른다. 모델 클래스는 `oinkoink_ai.schema`에 있다.

| 개념 | 이름 | 비고 |
| --- | --- | --- |
| 공고 / 공고 버전 | `notice` / `notice_version` | 정정이면 새 `notice_version` |
| 문서(파일 1개) | `document` | 공고문·별표·Q&A |
| 조항 | `clause` | Upstage 블록 하나 |
| 규칙 | `rule` | 조건 1개 → 효과 1개 |
| 신청 경로 | `apply_track` | 신청자 유형 × 공급구분 × 기준그룹 |
| 모집단위 | `recruit_unit` | 단지·주택군·지역 |
| 선정방식 | `selection_method` | |
| 세대범위정의 | `household_scope` | |
| 값참조표 | `lookup_table` | 소득표·배점표·한도표 |
| 실패 사유 코드 | `failure_reason` | 검증 실패 사유 |

## 2. 작업별 동사

### 일반 작업

| 동사 | 의미 | 예시 |
| --- | --- | --- |
| `create` | 새 대상 생성 | `create_notice_version` |
| `update` | 기존 대상의 일부 변경 | `update_collect_status` |
| `replace` | 대상 값의 전체 교체 | `replace_rules` |
| `set` | 값 지정. 객체 속성은 setter 대신 `@property`를 쓴다 | `set_processing_status` |
| `get` | 단건 조회. 없으면 예외 | `get_notice` |
| `find` | 조건에 맞는 단건 검색. 없으면 `None` | `find_notice_by_title` |
| `list` | 목록 조회. 없으면 빈 목록 | `list_notices` |
| `save` | 저장소(DB·S3)에 저장 | `save_rules`, `save_document` |
| `add` | 컬렉션에 요소 추가 | `add_document` |
| `append` | 순서가 있는 컬렉션의 끝에 추가 | `append_collect_attempt` |
| `remove` | 컬렉션의 요소·참조 제거 | `remove_resolved_reference` |
| `delete` | 대상 자체 삭제 | `delete_temp_file` |

- `create`와 `add`는 새 대상 생성과 컬렉션 추가를 구분한다. 저장 여부로 구분하지 않는다. 저장은 `save`로 따로 표현한다.
- `remove`는 컬렉션·관계에서 빼는 동작, `delete`는 대상 자체를 지우는 동작이다. Python 내장 타입의 의미와도 같다: `list.append`, `list.remove`, `set.add`.
- `get`·`find`·`list`는 우리 저장소(DB·S3)나 메모리에서 읽는 이름이다. 외부 기관·외부 API에서 받아 오는 것은 `fetch`를 쓴다(아래 파이프라인 동사). 같은 역할에 `get`·`fetch`·`load`를 번갈아 쓰지 않는다.

### 파이프라인 단계 동사

수집 → 파싱 → 추출 → 검증 → 저장 단계마다 동사를 하나로 정한다. 같은 단계의 함수는 같은 동사로 시작한다.

| 동사 | 의미 | 예시 | 폴더 |
| --- | --- | --- | --- |
| `fetch` | 외부 기관·외부 API에서 받아 오기(HTTP) | `fetch_notice_list`, `fetch_attachment` | `collect/` |
| `collect` | 수집 한 번의 흐름 전체(목록 → 상세 → 첨부) | `collect_lh_notices` | `collect/` |
| `detect` | 변화 감지 | `detect_revision` | `collect/` |
| `parse` | 문서를 구조(조항)로 바꾸기 | `parse_document` | `parse/` |
| `extract` | LLM으로 구조화 데이터 뽑기 | `extract_rules`, `extract_lookup_tables` | `extract/` |
| `validate` | 규칙 검사. 실패도 정상 결과로 반환 | `validate_rule` | `validate/` |
| `build` | 저장된 데이터에서 파생 데이터 만들기 | `build_dependency_index` | `store/` |
| `run` | 배치·서버 한 번 실행 | `run_daily_batch` | `worker/`, `main.py` |

## 3. 조회와 반환 계약

반환 타입은 실제 계약으로 정한다. 이름과 타입 힌트가 같은 계약을 말해야 한다.

```python
def get_notice(notice_id: str) -> Notice: ...  # 없으면 NoticeNotFoundError
def find_notice_by_title(title: str) -> Notice | None: ...
def list_notices(status: CollectStatus | None = None) -> list[Notice]: ...
def validate_rule(rule: Rule, clauses: Sequence[Clause]) -> ValidationResult: ...
```

예시의 타입·예외 클래스는 설명용이며 아직 없다.

| 형태 | 정상적으로 대상이 없을 때 |
| --- | --- |
| `get_…` | 부재 예외 |
| `find_…` | `None` |
| `list_…` | 빈 `list` |
| `is_…` / `has_…` / `can_…` | `False` |
| `validate_…` | 실패 사유를 담은 결과 객체. 규칙이 틀린 것은 예외가 아니다 |

- 네트워크·외부 API·DB 오류를 `None`, 빈 목록, `False`로 바꾸지 않는다. 재시도(tenacity)한 뒤에도 실패하면 예외를 그대로 올린다.
- "판정할 수 없음"과 "조건 불충족"을 같은 값으로 표현하지 않는다. 검증 실패는 사유 코드로, 처리 실패는 예외·처리상태로 구분한다.
- 내장 타입의 부재 계약을 유지한다: `dict.get`은 `None`, `dict[key]`는 `KeyError`, `list.remove`는 `ValueError`.
- boolean 판별은 자연스럽게 읽히는 이름을 쓴다: `is_revised`, `has_attachment`, `can_retry`.

## 4. 도메인 동작

표준 동사로 충분하면 그 동사를 쓰고, 별도 업무 의미가 있으면 구체적인 동사를 쓴다.

```python
update_collect_status(notice_id, CollectStatus.ATTACHMENT_MISSING)  # 일반 변경
replace_rules(notice_version_id, rules)  # 정정: 규칙 전부 교체
classify_clause(clause)                  # 조항 종류 분류
normalize_notice_title(title)            # 정정 감지용 정규화
```

- 조건만 다른 같은 작업은 인자·옵션으로 표현한다: `list_notices(status=…)`. 조건마다 함수를 늘리지 않는다.
- 대상을 분명히 하는 `by`, `to`, `from`을 허용한다: `find_notice_by_title`, `add_document_to_notice`.
- 서로 다른 업무 동작을 범용 `process_…`나 boolean 옵션 하나에 숨기지 않는다.

## 5. FastAPI·Pydantic

| 대상 | 이름 형태 | 예시 |
| --- | --- | --- |
| 경로 함수 | 동사 + 대상 | `get_health`, `create_reprocess_job` |
| 라우터 객체 | `router` | `router = APIRouter(prefix="/internal")` |
| 의존성 함수 | `get_` + 제공하는 것 | `get_settings`, `get_db_session` |
| Pydantic 모델 | `PascalCase` 명사 | `Rule`, `ReprocessRequest`, `HealthResponse` |
| 모델 필드 | `snake_case` | `notice_id`, `s3_key` |
| Enum 멤버 | `UPPER_SNAKE_CASE` | `CollectStatus.ATTACHMENT_MISSING` |

- 경로 함수 이름은 FastAPI가 OpenAPI `operationId`를 만들 때 쓴다. 이름을 바꾸면 backend가 생성한 클라이언트 코드가 달라질 수 있으므로, 공개한 뒤에는 함께 확인한다.
- 외부 API 응답의 `camelCase` 필드(예: LH API)는 모델 필드를 `snake_case`로 두고 Pydantic `alias`로 연결한다. 외부 이름을 우리 코드에 그대로 퍼뜨리지 않는다.
- 요청·응답 모델에 `Model`·`Schema` 접미사를 반복하지 않는다. 역할이 필요하면 `Request`·`Response`를 붙인다.

## 6. 비동기 함수

- 비동기 I/O는 `async def`로 표현하고, 이름에 `_async`를 붙이지 않는다: `async def fetch_notice_list(…)`.
- 같은 기능의 동기·비동기 버전이 모두 필요하면 이름 접미사 대신 모듈·클래스로 나눈다(`httpx.Client` / `httpx.AsyncClient`처럼).
- 외부 라이브러리의 이름(`AsyncClient`, `asyncio.run` 등)은 그대로 쓴다.
- 작업 접수와 실제 완료가 다르면(예: 재처리 요청을 받고 worker가 나중에 처리) 반환 타입과 docstring에 완료 시점을 적는다.

## 참고 및 적용 기준

**우선순위:** Python 언어 규칙(PEP 8)과 FastAPI·Pydantic 공식 문서를 먼저 따른다. Google·Azure 지침은 충돌하지 않는 어휘·작업 의미에 쓴다. 프런트엔드·백엔드 네이밍 문서와 같은 구조로 맞추되, 언어 규칙이 다르면(약어 대소문자 등) Python 규칙을 따른다.

- [PEP 8 — Naming Conventions](https://peps.python.org/pep-0008/#naming-conventions): `snake_case`·`CapWords`·상수·`_` 접두사, 약어 대문자 표기.
- [Google Python Style Guide — Naming](https://google.github.io/styleguide/pyguide.html#316-naming): 모호한 이름·약어 지양, 이름 형태 표.
- [Python 내장 타입](https://docs.python.org/3/library/stdtypes.html): `list.append`·`list.remove`·`set.add`·`dict.get`의 이름과 부재 계약.
- [Python asyncio — Coroutines](https://docs.python.org/3/library/asyncio-task.html): `async def` 코루틴 함수.
- [FastAPI — operationId](https://fastapi.tiangolo.com/advanced/path-operation-advanced-configuration/), [Dependencies](https://fastapi.tiangolo.com/tutorial/dependencies/): 경로 함수 이름과 OpenAPI, 의존성 함수 관례.
- [Pydantic — Alias](https://docs.pydantic.dev/latest/concepts/alias/): 외부 필드 이름과 모델 필드 연결.
- [Azure SDK Python Guidelines](https://azure.github.io/azure-sdk/python_design.html): `get_`·`list_`·`create_`·`update_`·`delete_` 어휘와 단건 부재 예외. SDK 전용 규칙(LRO의 `begin_` 등)은 필요할 때만 참고한다.
- [Google AIP-190](https://google.aip.dev/190), [AIP-136](https://google.aip.dev/136): 명확한 이름, 일관된 용어, 표준 작업 우선과 구체적인 업무 동작.
- [Ruff — pep8-naming (N)](https://docs.astral.sh/ruff/rules/#pep8-naming-n): 대소문자 규칙 자동 검사.
