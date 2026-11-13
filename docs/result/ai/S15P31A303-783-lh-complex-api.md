# S15P31A303-783 — LH 상세·공급정보 API 응답 저장과 단지별 일정·사진 연결

## 1. 머리말

- 티켓: [S15P31A303-783](https://ssafy.atlassian.net/browse/S15P31A303-783)
- 브랜치: `feat/S15P31A303-783-lh-complex-api`
- 계획서: [S15P31A303-783-lh-complex-api.md](../../plan/ai/S15P31A303-783-lh-complex-api.md)
- 한 줄 요약: LH 공급정보 API를 부르게 하고, 한 공고 안의 단지명을 단지 키로 써서 주택형·단지별 일정·단지 사진을 단지에 붙여 저장한다. 응답 원본도 공고 버전마다 남긴다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/core/config.py`, `ai/.env.example` | `lh_supply_url`(공급정보 API 주소) |
| `ai/src/oinkoink_ai/collect/lh_client.py` | `fetch_notice_supply` |
| `ai/src/oinkoink_ai/collect/models.py` | `ComplexHouseType`·`ComplexSchedule`·`SourceResponseKind`<br>`ComplexInfo`에 `source_row`·`house_types`·`schedules`<br>`AttachmentRef`·`CollectedFile`에 `complex_name`<br>`NoticeDetail`·`CollectedNotice`에 `source_responses` |
| `ai/src/oinkoink_ai/collect/lh.py` | 공급정보 호출, `attach_complex_rows`(단지명으로 일정·주택형 붙이기), 이미지 단지명, 060 이미지 라벨 칸 |
| `ai/src/oinkoink_ai/collect/base.py` | 위 값을 수집 결과까지 넘김 |
| `backend/src/main/resources/db/migration/V202611131700__create_notice_complex_supply.sql` | `notice_complex`에 `source_json`·`schedule_json` 칸<br>새 테이블 `notice_complex_house_type`·`notice_source_response`와 권한 |
| `ai/src/oinkoink_ai/store/complex_store.py` | 단지 저장에 새 칸과 주택형 행, `update_image_complex_names` |
| `ai/src/oinkoink_ai/store/source_response_store.py` (새 파일) | 응답 원본 저장 |
| `ai/src/oinkoink_ai/worker/batch.py` | 단지 이미지 문서 행의 `complex_name`, 응답 원본 저장 |
| `ai/src/oinkoink_ai/worker/__main__.py` | `fill-complexes`가 공급정보·응답 원본·이미지 단지명도 채움 |
| `backend/src/main/resources/db/migration/README.md`, `backend/src/test/java/com/oinkoink/support/DbRolePermissionTest.java` | 두 테이블 권한 |
| `ai/tests/fixtures/lh/` | 11/13 실제 응답 4건(상세·공급 8파일)과 README |
| `ai/tests/collect/`, `ai/tests/store/test_complex_store_db.py`, `ai/tests/worker/test_batch.py` | 시험 |

## 3. 코드

**단지 키**

- LH 응답은 한 공고 안에서 단지명을 네 블록에 같은 글자로 준다: 단지 `dsSbd`, 이미지 `dsSbdAhfl`, 일정 `dsSplScdl`, 공급 `dsList01`/`dsList02`. 따로 단지 코드는 없어서, 이 단지명을 공고 안의 단지 키로 쓴다.
- 11/13 현재 LH 공고 128건(단지가 있는 101건)으로 규칙을 확인하고 보충했다.
  - **공고 전체 일정:** 단지명 없는 일정 행은 모든 단지에 붙인다. 전체 156줄 중 78줄이 단지명이 없다(062·063·060 등).
  - **단지가 하나인 공고:** 공급 행의 단지명이 달라도 그 단지에 붙인다. 064 인천검단 A3은 공급 쪽 이름이 「…행복주택(신혼희망타운)」으로 다르다.
  - **같은 단지명이 두 줄:** 첫 단지에만 붙여 주택형이 두 번 들어가지 않게 한다. 061 제천장락1이 이렇다.
  - 이 규칙으로 공급 행 416줄이 모두 한 단지에 한 번씩 붙었다.
- 주택형이 없는 단지는 5곳이다.
  - 공급 응답이 빈 공고 3건(062 익산한스빌 등)
  - 같은 단지명의 둘째 줄 2곳
- 매입·전세 공급 행은 주택(호수) 단위라 주택형 칸이 없다. 주택형 표에 넣지 않고 응답 원본에만 남긴다.

**저장 방식 (계획서의 안 2)**

- `notice_complex_house_type`: 784가 주택형을 행 단위로 가리킬 수 있게 행 표로 둔다. 금액은 숫자일 때만 채운다. 실제로는 060만 숫자이고, 나머지는 "공고문 참조"라 NULL이다.
- 단지 칸 두 개
  - `notice_complex.source_json`: `dsSbd` 원값. 전용면적 범위, 난방 등이 들어 있다.
  - `notice_complex.schedule_json`: 정해 둔 키의 일정 목록. 날짜는 `YYYY-MM-DD`다.
- `notice_source_response`: 상세·공급 응답 전체를 둔다. 단지에 붙이지 않은 블록(계약 장소, 정정 사유, 매입 주택 행)도 여기서 다시 꺼낼 수 있다.
- 단지 이미지의 단지명은 이미 있는 `Document.complex_name`(`payload_json`)에 넣어, 문서 표는 마이그레이션하지 않았다.

**실패와 다시 받기**

- 공급정보 호출이 실패해도 공고 수집은 계속하고, 공급 행만 비운다. 실제로 매입 136 두 건이 「응답 코드 N」을 돌려줬다.
- 같은 단지·순서의 주택형은 덮어쓴다. AI 계정에 DELETE가 없어서, 다시 받았을 때 줄이 줄면 남는 줄을 지우지 못한다. 그때는 경고 로그만 남긴다.
- 이미 저장한 공고는 `fill-complexes`가 상세를 다시 받으면서 공급정보, 응답 원본, 이미지 단지명을 채운다. 이미지 문서 행은 저장된 원문 주소(`redact_url`)로 찾는다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest`(ai) | 2539 passed, 60 skipped |
| `uv run pytest -m db`(로컬 PostgreSQL 18.6 컨테이너, 새 마이그레이션 포함 전체 적용) | 60 passed |
| `uv run ruff check`, `uv run ruff format --check` | 통과 |
| `./gradlew build`(backend, JDK 21 런처, 툴체인 25) | 통과(checkstyle·assemble·test). `DbRolePermissionTest` 6개 포함 |
| 서버 워커에서 현재 LH 공고 128건의 상세·공급 응답을 읽기 전용으로 받아 새 규칙으로 로컬 해석 | 단지 있는 101건, 단지 169곳, 공급 행 416줄 모두 연결, 이미지 314장 모두 단지명 일치. 공급정보 실패 2건(매입 136, 응답 코드 N) |

- 생략·실행 불가: 새 수집 코드 자체를 서버에서 돌리지는 않았다. 배포 전이라서이고, 대신 서버에서 받은 응답을 로컬 새 코드로 해석했다. 개발 DB 적용과 `fill-complexes` 실행도 하지 않았다.
- 최신 기준 브랜치: `origin/develop` `1f4b717f`에서 땄다. 검사 뒤 develop이 `60c4a4c2`로 나아갔지만 FE 두 건뿐이라 겹치는 파일은 없다. 커밋 뒤 rebase한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 「pytest·ruff, 결과 문서, 리뷰와 develop Merge」 중 리뷰와 Merge
- 배포 순서: backend 마이그레이션이 먼저 적용돼야 새 AI 코드가 저장할 수 있다. AI 코드가 먼저 돌면 단지 저장이 실패한다. 실패해도 배치는 단지를 부가 정보로 다뤄 공고 처리는 계속된다.
- 배포 뒤 재현님 작업: 이미 저장한 LH 공고에 `fill-complexes --from … --to …`를 실행해 주택형·일정·원본·이미지 단지명을 채운다.
- ADR: backend 지침은 저장 방식 결정을 ADR로 남기라고 한다. 505(`notice_complex`)처럼 AI 수집 값 표라 이번에는 계획서·결과 문서·마이그레이션 주석에만 남겼다. 필요하면 따로 쓴다.
- 이 티켓은 저장까지만 한다. 모집단위·주택형 연결은 784, BE·FE 연결은 785, 서버 전체 대조는 786에서 한다.
