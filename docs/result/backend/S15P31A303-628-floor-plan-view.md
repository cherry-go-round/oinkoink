# S15P31A303-628 — 주택형별 평면도 API와 주택 상세 표시

## 1. 머리말

- 티켓: [S15P31A303-628](https://ssafy.atlassian.net/browse/S15P31A303-628)
- 브랜치: `feat/S15P31A303-628-floor-plan-view`
- 계획서: [S15P31A303-628-floor-plan-view.md](../../plan/backend/S15P31A303-628-floor-plan-view.md)
- 한 줄 요약: MR 1에서 A10 원문 파일 목록에서 평면도 행을 뺐다(머지 `37b676ea`). MR 2에서 평면도 목록 API(A30), 주택 상세 「평면도」 칸, AI 문서 행의 단지 이름·GH 주택형·GIF·`--refresh`를 더했다.

## 2. 구조

### MR 1

| 파일 | 바뀐 것 |
| --- | --- |
| `backend/.../notice/infrastructure/JdbcNoticeEvidenceQueryRepository.java` | `findFiles`에 평면도 행 제외 조건 |
| `backend/.../notice/application/NoticeEvidenceQueryRepository.java` | `findFiles` 설명에 평면도 제외와 `findFile`로 여는 길 |
| `backend/src/test/.../notice/infrastructure/JdbcNoticeEvidenceQueryRepositoryTest.java`(새) | 평면도 행이 A10에서 빠지고 문서 id로는 열리는지 |
| `docs/api/notice-analysis-api.md` | A10 BE 구현에 평면도 제외 한 줄 |

### MR 2

| 파일 | 바뀐 것 |
| --- | --- |
| `backend/.../notice/application/NoticeEvidenceQueryRepository.java`·`infrastructure/JdbcNoticeEvidenceQueryRepository.java` | `findFloorPlans`(평면도 행, 단지 이름 → 주택형 → 문서 id) |
| `backend/.../notice/application/NoticeFileService.java` | `getFloorPlans`(A30): 받은 이미지 서명, 원문 주소 호스트로 출처 이름 |
| `backend/.../notice/application/dto/response/NoticeFloorPlansResponse.java`(새) | A30 응답 |
| `backend/.../notice/presentation/api/NoticeEvidenceApi.java`·`NoticeEvidenceExamples.java`·`presentation/NoticeEvidenceController.java` | `GET /api/notices/{noticeId}/floor-plans` |
| `backend/src/test/...` | `NoticeFileFloorPlanTest`(새), 컨트롤러·저장소·OpenAPI 경로 수(74→75) |
| `frontend/src/features/announcementDetail/` | `types.ts`·`api.ts`·`queryKeys.ts`·`hooks/useFloorPlans.ts`(새)·`floorPlans.ts`(새, 테스트 포함)·`components/housing/FloorPlanSection.tsx`(새)·`screens/HousingDetailScreen.tsx`·`mocks.ts`, `complexMap.ts`(`getNameCore` 공개) |
| `frontend/src/api/mocks/index.ts`·`frontend/src/theme/spacing.ts` | 목 경로, 평면도 카드 크기 |
| `ai/src/oinkoink_ai/floor_plan/`(`models.py`·`gh_web.py`·`lh_web.py`·`myhome.py`·`sh_houseinfo.py`·`finder.py`) | 단지 이름(`complex_name`), GH 지구명·주택형 표기 |
| `ai/src/oinkoink_ai/schema/models.py`·`ai/schema/extraction-result-1.5.schema.json` | `Document.complex_name` |
| `ai/src/oinkoink_ai/collect/attachments.py`·`collect/base.py`·`collect/gh.py`·`collect/models.py`·`worker/floor_plans.py` | GIF 이미지 |
| `ai/src/oinkoink_ai/worker/floor_plans.py`·`worker/__main__.py`·`store/floor_plan_store.py` | `fill-floor-plans --refresh` |
| `ai/tests/...` | 파서·찾기·채우기·DB 테스트 |
| `docs/api/notice-analysis-api.md` | A30 절·목록 표·변경 기록, -198 평면도 표기 |

### MR 3(GH 단지 하나 공고)

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/floor_plan/gh_web.py` | 지구가 하나뿐인 공고는 단지 이름을 비운다. 대괄호 주택형의 쉼표를 뗀다 |
| `ai/tests/floor_plan/test_parsers.py` | 지구 하나 공고, 「평면도[26A2, B, 청년]」 |

### MR 4(GH 소괄호 주택형)

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/floor_plan/gh_web.py` | 대괄호·소괄호 안에서 숫자로 시작하는 첫 낱말을 주택형으로 고른다 |
| `ai/tests/floor_plan/test_parsers.py` | 「세대평면도(22B 고령자)」, 「세대평면도(36A 신혼부부,한부모가족)」, 「평면도(참고)」 |

### MR 5(단지 이름 숫자)

| 파일 | 바뀐 것 |
| --- | --- |
| `frontend/src/features/announcementDetail/floorPlans.ts` | 모집단위 평면도 고르기에 이름 숫자(괄호 밖) 비교를 더한다 |
| `frontend/src/features/announcementDetail/floorPlans.test.ts` | 화성진안1·2, 동탄호수공원(A76-1), 강동리엔파크 11·14단지 |

### MR 6(마이홈포털 건물 이름 검색)

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/floor_plan/myhome.py` | 단지 이름 낱말로 못 찾으면 주소 괄호의 건물 이름 낱말로 한 번 더 찾는다 |
| `ai/src/oinkoink_ai/floor_plan/finder.py` | LH 단지 하나 공고는 단지 이름을 비운다 |
| `ai/src/oinkoink_ai/floor_plan/README.md` | 건물 이름 검색, 단지 이름을 넣는 조건 |
| `ai/tests/floor_plan/test_parsers.py`·`test_finder.py` | 건물 이름 낱말, 건물 이름으로 찾기, 단지 여럿·하나의 단지 이름 |

## 3. 코드

### BE(A30)

- 평면도 행은 A10과 같은 `notice_document` 행이라 같은 조회 계약(`NoticeEvidenceQueryRepository`)과 서비스(`NoticeFileService`)에 더했다. 서명은 A9와 같은 `FileUrlSigner`(5분)를 쓴다.
- 출처 이름은 문서 행에 따로 두지 않고 원문 주소 호스트로 정한다. 출처가 네 곳뿐이고 주소가 늘 남아 있어서다. 모르는 호스트는 호스트 그대로 둔다.
- 받지 못한 평면도(`s3_key` 없음)는 `imageUrl: null`로 내려 FE가 원문 링크만 보인다.
- 가독성: 새 메서드는 `getFiles`와 같은 흐름(현재 버전 → 조회 → 응답 줄 만들기)으로 맞췄다. 출처 표는 이름 있는 상수 `FLOOR_PLAN_SOURCES`로 둬 호스트와 화면 이름의 짝을 한곳에서 본다.

### FE(주택 상세 「평면도」)

- 모집단위 평면도 고르기(`listUnitFloorPlans`)는 A28 단지 맞추기와 같은 지명 비교(`getNameCore`)를 쓴다. 단지 이름이 하나도 없는 공고(단지 하나)는 전부 보인다. 다른 단지 평면도를 잘못 보여 주지 않도록, 단지 이름이 섞였는데 맞는 것이 없으면 비운다.
- 주택형 순서(`sortFloorPlansByRows`): 괄호·대괄호·공백·「형」·「㎡」·「타입」을 빼고 대문자로 비교해 임대 조건 순서로 놓는다. 못 맞춘 평면도는 뒤에 둔다.
- `FloorPlanSection`: 가로 목록(240×180), 이름표(주택형, 없으면 「단지 평면도」), 「출처: … · 원문 보기」. 누르면 전체 화면 모달로 크게 본다. 받지 못한 평면도는 「원문에서 평면도 보기」 카드.
- 서명 주소가 5분이라 `staleTime`을 4분으로 두었다.

### AI(-623 보완)

- **단지 이름**: SH는 모집단위 이름, 마이홈포털은 우리 단지 이름, LH 공고 화면은 단지 탭 수가 우리 단지 수와 같을 때 같은 순서의 단지 이름, GH는 `<div id="tabN">` 묶음의 「지구명」.
- **GH 주택형**: 「평면도[16A 대학/청년]」(대괄호 첫 낱말), 「평면도(참고 이미지 49A)」(소괄호 끝 낱말), 「17타입 평면도」, 「36ABC평면도」를 읽는다.
- **GIF**: GH 839의 6장이 GIF였다. 이미지 판별에 `GIF8` 서명을 더했다(수집기 단지 이미지도 같이 혜택).
- **`--refresh`**: 평면도 행이 있는 버전도 다시 찾아, 같은 원문 주소 행은 `payload_json`의 `house_type`·`complex_name`을 고치고(`payload_json || …`), 받지 못했던 이미지는 받아 비어 있던 `s3_key`·`content_hash`를 처음 채운다. 채워진 값은 `coalesce`로 그대로 둔다(트리거가 막는 변경을 하지 않는다). 없던 행은 더한다.

- **GH 단지 하나 공고(MR 3)**: 서버에서 탑석센트럴자이(845) 평면도 3장의 단지 이름이 GH 「지구명」 「재건축 매입임대(의정부 송산) 49형」이었다. 모집단위 이름 「탑석센트럴자이」와 지명이 달라 FE가 걸렀다. 지구명은 여러 지구 공고에서 지구를 가르는 데만 쓰고, 지구가 하나면 비워 FE가 공고 평면도를 모두 보이게 했다. FE 규칙은 바꾸지 않았다(단지 이름이 섞인 공고에서 다른 단지 평면도를 보이지 않는 규칙을 지킨다).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| MR 1 `./gradlew build` | 통과. 테스트 1409개(rebase 뒤), 실패 0 |
| MR 2 `./gradlew build`(checkstyle·빌드·전체 테스트) | 통과. 테스트 1455개, 실패 0 |
| frontend `npm run typecheck`, `npm run lint`, `npx prettier --check src`, `npx jest` | 통과. jest 53개 묶음, 674개 |
| ai `uv run ruff check .`, `ruff format --check .`, `compileall`, `uv run pytest` | 통과. 1925 passed, 55 skipped |
| ai 로컬 `pg-test` `uv run pytest -m db` | 55 passed |
| MR 3 ai `uv run ruff check .`, `ruff format --check .`, `uv run pytest` | 통과. 1934 passed, 55 skipped |
| MR 3 배포 뒤 `--refresh --agency GH`(11/10) 서버 읽기 전용 조회 | 845 3장 단지 이름 비움, 839 「26A2」 고쳐짐. 839 경기광주역 5장 주택형이 대상 이름(MR 4) |
| MR 4 ai `uv run ruff check .`, `ruff format --check .`, `uv run pytest` | 통과. 1937 passed, 55 skipped |
| MR 5 frontend `npm run typecheck`, `npm run lint`, `npx prettier --check src`, `npx jest` | 통과. jest 53개 묶음, 683개 |
| MR 6 ai `uv run ruff check .`, `ruff format --check .`, `uv run pytest` | 통과. 1954 passed, 55 skipped |
| MR 6 서버 읽기 전용 미리 돌리기(고친 `myhome.py`를 컨테이너에서 실행, DB 쓰기 없음) | 여수미평1·광주우산3·두암2·두암4가 한 장씩 찾힌다(우산3 45, 두암2 13평형, 두암4 13평, 여수 형 없음). 광주선운3·공주·도청이전은 그대로 없다 |
| 서버 읽기 전용 조회(11/10, `--refresh` 뒤) | SH 2차 행복 78장·GH 839 101장·GH 845 3장 모두 S3 저장, 주택형·단지 이름 있음. 839 지구명 23곳은 모집단위 이름과 지명이 맞는다. 845는 지구명이 모집단위 이름과 달라 앱에서 비었다(MR 3) |
| 웹 미리보기(목 데이터, 로컬) | 「구리갈매역세권 A-1블록」에 구리갈매 평면도 26A(청년)·36A 두 장만 보이고(다산역 평면도는 빠짐) 출처·원문 보기, 누르면 크게 보기가 열린다. 「다산역」에는 받지 못한 한 장이 「원문에서 평면도 보기」 카드로 보인다. 콘솔 오류 없음 |

- Gradle은 JDK 21(`JAVA_HOME`)로 돌렸다. 프로젝트 툴체인은 25다.
- FE 의존성은 워크트리에서 `npm ci`(lockfile 그대로)로 설치했다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 서버 확인: MR 4 배포 뒤 재현님이 `fill-floor-plans --refresh --agency GH`를 돌리고, 앱에서 정선·탑석·SH 2차 행복 평면도를 본다.
  - 리뷰와 develop Merge
- 주택형 맞추기는 「20평형A」·㎡ 표기처럼 표기가 다른 평면도를 맞추지 못한다. 그런 평면도는 목록 뒤에 그대로 보인다.
- SH 2차 행복은 단지 31곳 중 19곳만 SH주택정보에서 찾았다. 못 찾은 단지는 「평면도가 없어요」다.
- 11/10 현재 공고 중 평면도가 없는 단지 공고: LH 10년 공공임대 리츠(광주선운3, 평택·안성 5단지), 공주 덕성·신한, 도청이전 RH10-2BL은 LH 공고 화면에 평면도가 없고 마이홈포털에 단지는 있으나 이미지가 없다(`atchFileId=XXX`). 여수미평1·광주우산3·두암2·두암4(영구임대)는 마이홈포털에 「주공3차아파트」·「주공 2단지 아파트」·「주공아파트」처럼 지명 없이 올라 있어 단지 이름 낱말로 찾지 못했다. MR 6에서 주소 괄호의 건물 이름(「우산주공3차아파트」→「주공」)으로 찾는다. 이 4곳의 모집단위 이름은 「…중문로 55 영구임대주택」처럼 주소 모양이라 단지 이름을 붙이면 화면이 평면도를 숨긴다. LH 단지 하나 공고는 단지 이름을 비운다. GH 843 안성공도는 공고 화면에 평면도 탭이 없다. 매입·전세임대 공고는 단지가 없어 평면도 대상이 아니다.
- 대표 이미지 자리(S15P31A303-345)는 이번에 바꾸지 않았다.
- 11/10 완료 뒤 보완(MR 5): 지명 비교(`getNameCore`)가 숫자를 빼서 「화성 진안1」에 진안2 평면도가, SH 「강동리엔파크 11단지」에 14단지 평면도가 함께 보였다. 괄호 밖 숫자가 둘 다 있으면 같아야 고른다. 한쪽에만 숫자가 있으면(「안양 관양」↔「안양관양 경기행복주택」) 지금처럼 고른다. A28 단지 맞추기(`findComplexForUnit`)는 여럿이 맞으면 단지를 고르지 않아 그대로 둔다.
