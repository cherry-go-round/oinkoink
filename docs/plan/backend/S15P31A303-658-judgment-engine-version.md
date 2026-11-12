# S15P31A303-658 — 판정 엔진 버전 기본값을 맞춰 판정 조회 404 해결

## 티켓·완료 기준

- 티켓: [S15P31A303-658](https://ssafy.atlassian.net/browse/S15P31A303-658)
- 브랜치: `fix/S15P31A303-658-judgment-engine-version`
- 크기: 보통(설정 한 줄 + 재발 방지 테스트). 영향 범위: backend(주), ai(테스트·문서)
- 완료 기준:
  - [ ] BE `oinkoink.judgment.engine-version` 기본값을 AI `ENGINE_VERSION`과 같은 값으로 바꾼다. 티켓은 `0.7.1`이라고 적었지만 11/11 11:04 -653 머지로 AI가 `0.7.2`가 되어 **`0.7.2`로 맞춘다**. 개발 서버 `backend.env`에 `JUDGMENT_ENGINE_VERSION`이 있으면 같이 바꾼다
  - [ ] develop 머지·배포 후 같은 공고를 두 번 열면 두 번째 A1이 200이고, 추가 질문(A22)이 뜬다
  - [ ] 배포 후 백엔드 로그에 `ASSESSMENT_NOT_FOUND` 404가 같은 공고에서 반복되지 않는다
  - [ ] (재발 방지) AI `ENGINE_VERSION`과 BE 기본값이 다르면 테스트에서 실패한다
  - [ ] 리뷰와 develop Merge, 결과 문서 작성

## 왜 필요한가

판정 기록 재사용 키에 엔진 버전이 들어간다. 저장할 때는 AI 응답의 `engine_version`으로, 찾을 때는 BE 설정값으로 키를 만든다(`AssessmentRecordReuse.save`·`findReusable`). 지금 AI는 `0.7.2`, BE 기본값은 `0.7.0`이라 저장한 기록을 한 번도 찾지 못한다.

- A22(추가 질문)는 저장된 기록만 읽는다. 화면이 A22 404 → A2 판정 → A22 재시도를 해도 또 404라서 [입력하기]가 에러로 끝난다.
- A1(자격 판정)은 404 뒤 A2가 매번 AI를 다시 불러 보이기는 하지만 느리고, 판정 기록 행이 공고를 열 때마다 쌓인다.

-639(0.7.1)와 -653(0.7.2)은 「다르면 다시 판정할 뿐 틀린 결과는 없다」는 설정 주석을 보고 BE 기본값을 그대로 두었다. 주석이 A22 실패를 말하지 않았고, 어긋난 것을 막는 검사도 없었다.

## 결정

| 항목 | 결정 |
| --- | --- |
| 맞출 값 | `0.7.2`(구현 시점의 `ai/src/oinkoink_ai/judgment/engine.py` 값. 그사이 또 오르면 그 값) |
| 재발 방지 | AI 테스트 하나가 BE `application.yml` 기본값을 읽어 `ENGINE_VERSION`과 비교한다(열린 질문 1의 B안, 11/11 확인) |
| 주석·문서 | 「다시 판정할 뿐」이라는 설명에 추가 질문 조회(A22)가 404로 실패한다는 사실을 더한다. 답 저장(A23)은 기록이 없어도 공통 답을 저장하므로 404가 아니다(`AdditionalQuestionService.createResolver`) |

## 할 일 — 파일 단위

- `backend/src/main/resources/application.yml`: `engine-version` 기본값 `0.7.0` → `0.7.2`. 위 주석에 「다르면 추가 질문 조회(A22)가 404로 실패한다, AI 테스트가 막는다」를 더한다
- `ai/tests/judgment/test_engine_version_sync.py`(새 파일): `application.yml`의 `${JUDGMENT_ENGINE_VERSION:<값>}`에서 값을 읽어 `ENGINE_VERSION`과 같은지 본다. 줄을 못 찾아도 실패한다. `ai/tests/conftest.py`가 이미 `backend/src/main/resources/db/migration`을 읽는 것과 같은 방식이다
- `ai/docs/operations.md` 「엔진 버전」: 낡은 문장(「11/11 develop은 Python 0.7.1, BE 기본값 0.7.0」)을 지우고, 다르면 A22가 실패한다는 것과 테스트 이름을 적는다
- `ai/src/oinkoink_ai/judgment/README.md` 6행: 같은 내용으로 한 줄 고친다
- `docs/result/backend/S15P31A303-658-judgment-engine-version.md`: 결과 문서

## 검증 — 단계 → 확인 방법

- AI 테스트가 어긋남을 잡는지 → 기본값을 고치기 전(`0.7.0`)에 `cd ai && uv run pytest tests/judgment/test_engine_version_sync.py`가 실패, 고친 뒤 통과
- AI 로컬 검사 → `cd ai`에서 `uv run ruff check .`, `uv run ruff format --check .`, `uv run pytest`(CI `ai-check`와 같은 명령)
- BE 로컬 검사 → `cd backend`에서 `./gradlew checkstyleMain checkstyleTest`, `./gradlew assemble`, `./gradlew test`(CI `be-check`와 같은 명령)
- 서버 환경 변수 → 개발 서버에서 `sudo grep -c '^JUDGMENT_ENGINE_VERSION=' /opt/oinkoink/env/backend.env`가 `0`인지(사용자가 실행). `1`이면 그 값을 `0.7.2`로 바꾸고 백엔드 컨테이너를 새로 만든다
- 머지·배포 후(사람 머지 뒤) → 같은 공고를 두 번 열어 두 번째 A1이 200, [입력하기]로 A22가 200인지. 백엔드 로그에 같은 공고의 `ASSESSMENT_NOT_FOUND`가 반복되지 않는지

## 하지 않을 것

- BE가 설정값 대신 판정 API에서 엔진 버전을 받아 쓰는 구조 변경(열린 질문 1의 E안). 필요하면 별도 티켓
- `.gitlab-ci.yml` 변경(열린 질문 1의 C안을 고르지 않는 한)
- FE의 A22 재시도 로직 변경. 서버 값이 맞으면 지금 로직으로 동작한다
- 어긋난 동안 쌓인 판정 기록 행 정리

## 열린 질문

1. **재발 방지를 어디에 둘까** → 11/11 확인: B안

   | 안 | 방법 | AI만 올린 경우(이번 사고)를 잡나 | 더 바뀌는 것 | 단점 |
   | --- | --- | --- | --- | --- |
   | A | 하지 않는다 | 못 잡는다 | 없음 | 엔진을 올릴 때마다 다시 난다. 이틀 사이 두 번 났다 |
   | **B** | AI 테스트가 BE 설정 파일을 읽어 비교 | 잡는다. `ai-check`는 `ai/`가 바뀌면 돈다 | AI 테스트 파일 1개 | BE 기본값만 틀리게 바꾸는 MR은 `ai-check`가 안 돌아 못 잡는다(드물다) |
   | C | B + CI 규칙에 `application.yml` 경로 추가 | 양쪽 다 잡는다 | `.gitlab-ci.yml` | CI 설정 변경이라 담당자 승인이 필요하고, 그 MR에서 모든 파트 검사가 돈다 |
   | D | BE 테스트가 `engine.py`를 읽어 비교 | 못 잡는다. `be-check`는 `backend/`가 바뀔 때만 돈다 | BE 테스트 1개 | 이번 사고 유형을 놓친다(`backend/src/test/resources/judgment/README.md`에 같은 이유가 적혀 있다) |
   | E | BE가 판정 API에 버전을 물어 쓴다(설정값 없앰) | 어긋날 수 없다 | AI API 추가 + BE 구조 변경 | 범위가 크다. 버그 수정 티켓에 넣기에 과하다 |

2. ~~티켓 제목·완료 기준의 `0.7.1`을 `0.7.2`로 고칠까~~ → 11/11 확인: 제목을 `0.7.2`로 고쳤다. 본문(작업 내용·완료 기준)의 `0.7.1`은 작성 시점 기록이라 그대로 두었다
