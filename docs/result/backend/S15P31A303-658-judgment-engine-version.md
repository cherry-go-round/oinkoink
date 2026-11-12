# S15P31A303-658 — 판정 엔진 버전 기본값을 맞춰 판정 조회 404 해결

## 1. 머리말

- 티켓: [S15P31A303-658](https://ssafy.atlassian.net/browse/S15P31A303-658)
- 브랜치: `fix/S15P31A303-658-judgment-engine-version`
- 계획서: [S15P31A303-658-judgment-engine-version.md](../../plan/backend/S15P31A303-658-judgment-engine-version.md)
- 한 줄 요약: BE `oinkoink.judgment.engine-version` 기본값을 AI `ENGINE_VERSION`과 같은 `0.7.2`로 맞추고, 두 값이 다르면 AI 테스트가 실패하게 했다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `backend/src/main/resources/application.yml` | `engine-version` 기본값 `0.7.0` → `0.7.2`. 주석에 값이 다를 때 생기는 일(매번 재판정, A22 404)과 검사하는 테스트 이름 |
| `ai/tests/judgment/test_engine_version_sync.py`(새 파일) | BE 설정 파일의 기본값과 `ENGINE_VERSION`이 같은지 보는 테스트 1개 |
| `ai/docs/operations.md` 「엔진 버전」 | 낡은 문장(「11/11 develop은 Python 0.7.1, BE 기본값 0.7.0」)을 지우고 A22 실패·같은 MR에서 올리기·테스트 이름을 적음 |
| `ai/src/oinkoink_ai/judgment/README.md` 엔진 버전 줄 | 같은 내용 |

Java 코드는 바꾸지 않았다.

## 3. 코드

- **원인**: 판정 기록 재사용 키에 엔진 버전이 들어간다. 저장할 때는 판정 API 응답의 `engine_version`으로, 찾을 때는 BE 설정값으로 키를 만든다(`AssessmentRecordReuse.save`·`findReusable`). AI는 -639에서 `0.7.1`, -653에서 `0.7.2`가 됐는데 BE 기본값은 `0.7.0`으로 남아 저장한 기록을 한 번도 찾지 못했다.
- **증상이 화면마다 다른 이유**: A1(자격 판정)은 404 뒤 화면이 A2로 다시 판정해 결과를 바로 받으므로 보이기는 한다. A22(추가 질문 조회)는 저장된 기록만 읽어서, 화면이 A2 뒤 다시 불러도 또 404다. 답 저장(A23)은 기록이 없어도 공통 답을 저장하게 되어 있어(`AdditionalQuestionService.createResolver`) 404 대상이 아니다. 그래서 주석·문서에는 A22만 적었다.
- **맞춘 값**: 티켓은 `0.7.1`이었지만 티켓 생성(11/11 10:37) 뒤 -653 머지(11:04)로 AI가 `0.7.2`가 되어 `0.7.2`로 맞췄다. 티켓 제목도 고쳤다.
- **재발 방지를 AI 테스트에 둔 이유**: CI는 바뀐 파트의 검사만 돈다. 이번 사고는 두 번 다 `ai/`만 고친 MR에서 났으므로 그때 도는 `ai-check`에 넣어야 걸린다. BE 테스트에 두면 `backend/`가 바뀔 때만 돌아 놓친다(`backend/src/test/resources/judgment/README.md`에 같은 이유가 있다). AI 테스트가 `backend/` 파일을 읽는 것은 `ai/tests/conftest.py`(DB 마이그레이션)와 같은 방식이다.
- **읽는 방법**: `application.yml`에서 `engine-version: ${JUDGMENT_ENGINE_VERSION:<값>}` 줄을 정규식으로 찾는다. 의존성을 더하지 않으려고 YAML 파서를 쓰지 않았다. 줄을 못 찾아도 실패하므로 설정 이름이나 모양이 바뀌면 테스트도 함께 고치게 된다.
- **주석·문서**: -639와 -653 결과 문서는 「다르면 다시 판정할 뿐 틀린 결과는 없다」는 기존 주석을 근거로 BE 값을 두었다. 주석이 A22 실패를 말하지 않은 것이 반복의 원인이라 그 문장을 고쳤다.

규칙 대조: Java 코드 변경이 없어 DDD·계층·Null 계약 대상이 없다. AI 테스트는 [Python 네이밍](../../conventions/ai/function-naming.md)대로 상수 `UPPER_SNAKE_CASE`, 모듈 밖에서 쓰지 않는 이름에 `_` 접두사를 썼고 `tests/core/test_config.py`의 `.env.example` 읽기와 같은 모양이다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| (기본값을 고치기 전) `uv run pytest tests/judgment/test_engine_version_sync.py` | 의도한 실패. `BE 기본값 0.7.0, ENGINE_VERSION 0.7.2` |
| `uv run ruff check .` | 성공. 처음엔 새 테스트 설명글 두 줄이 100자를 넘어(E501) 줄을 나눴다 |
| `uv run ruff format --check .` | 성공(281 files already formatted) |
| `uv run python -m compileall -q src` | 성공 |
| `uv run pytest` | 2397 passed, 56 skipped(51개는 `TEST_DATABASE_URL`이 없어서) |
| `./gradlew build` (checkstyle·assemble·전체 test) | 성공(BUILD SUCCESSFUL, 4분 36초). 테스트 1604개, 실패 0 |

- 생략·실행 불가 항목과 이유:
  - 로컬에서 A1·A22를 실제로 불러 보는 확인은 하지 않았다. BE와 판정 API를 함께 띄워야 하고, 완료 기준이 배포 후 확인이다.
  - 개발 서버 `backend.env`의 `JUDGMENT_ENGINE_VERSION` 유무는 확인하지 못했다(서버 접근은 담당자가 한다). -448·-653 결과 문서에는 없다고 적혀 있다.
- 최신 기준 브랜치 반영 여부: 반영. 구현 전에 `origin/develop` `624f2566`으로 rebase했고 위 검사는 그 상태에서 돌렸다. 검사 뒤 develop에 -652 커밋 4개(`590f15a3`, `ai/` worker·validate 파일)가 들어와 커밋 뒤 다시 rebase했다. 충돌은 없고 `ENGINE_VERSION`은 그대로 `0.7.2`다. rebase 뒤 AI 검사를 다시 돌렸다(`ruff check`·`ruff format --check`·`compileall` 성공, `uv run pytest` 2400 passed, 56 skipped). 그사이 develop이 `backend/`를 바꾸지 않아 `./gradlew build`는 다시 돌리지 않았다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 개발 서버 `backend.env`에 `JUDGMENT_ENGINE_VERSION`이 있으면 같이 바꾼다(서버에서 확인 필요)
  - develop 머지·배포 후 같은 공고를 두 번 열면 두 번째 A1이 200이고 추가 질문(A22)이 뜬다
  - 배포 후 백엔드 로그에 `ASSESSMENT_NOT_FOUND` 404가 같은 공고에서 반복되지 않는다
  - 리뷰와 develop Merge
- 남은 작업·위험:
  - BE 기본값만 틀리게 바꾸는 MR은 `ai-check`가 돌지 않아 못 잡는다. CI 규칙에 `application.yml` 경로를 더하면 막을 수 있지만 CI 설정 변경이라 이번 범위에서 뺐다(계획서 열린 질문 1의 C안).
  - 서버 env로 `JUDGMENT_ENGINE_VERSION`을 덮어쓰면 테스트가 보지 못한다.
  - 앞으로 엔진 버전을 올리는 AI MR은 `backend/src/main/resources/application.yml`도 함께 바꿔야 하고, 그래서 `be-check`와 백엔드 배포도 같이 돈다.
  - 값이 어긋난 동안 공고를 열 때마다 쌓인 판정 기록 행은 그대로 남는다. `0.7.2`로 저장된 기록은 배포 뒤 바로 재사용된다.
- 전달 상태: 로컬 커밋 4개(설정, 테스트, AI 문서, 계획서·결과 문서). 미push·MR 없음.
