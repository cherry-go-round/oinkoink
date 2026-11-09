# S15P31A303-517 — 내 정보 조회·수정 연동

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-517 (11/07 -323에서 나눔)
- 브랜치: `feat/S15P31A303-517-my-info-profile` (develop `6c0aa0a`, -244 머지 뒤)
- 추가 질문 연결(A22~A27)은 -323으로 머지·완료됐다(`488e4d2`, [계획서](S15P31A303-323-additional-question-api.md)).
- 1단계(조회)는 11/08 구현·실서버 확인을 마쳤고 미커밋이다. 2단계(수정 저장)는 -244 머지(`d912b9b`, 11/09) 뒤 이어서 한다. 브랜치 하나로 한 번에 MR한다.
- 완료 기준:
  - [ ] 내 정보 화면이 실제 저장된 프로필 데이터로 표시된다. (1단계, 실서버 확인함)
  - [ ] 수정한 사용자 정보가 서버에 저장되고 재조회된다. (2단계)
  - [ ] 로딩·조회 실패·저장 실패 상태가 화면에서 처리된다. (조회 쪽 확인함, 저장 실패는 2단계)
  - [ ] 공고에서 추가 질문을 저장한 뒤 내 정보에 바뀐 값이 보인다. (1단계 코드 반영, 실서버 미확인)
  - [ ] BE 구현 결과 기준으로 FE 타입과 화면 상태를 맞춘다.

## 왜 필요한가

-218 화면은 mock 기준으로 만들었다. develop 코드를 대조한 결과는 다음과 같다.

### 1단계: 조회(U3)

| 항목 | 결과 |
| --- | --- |
| 경로·메서드 | 같음. 실서버에서는 이미 U3를 부른다(`profile/api.ts`) |
| 응답 칸 | FE가 쓰는 칸은 모두 있음. BE는 `profileUpdatedAt`, `category`, `asOf`, `source`, 자녀 `residentTogetherState`를 더 준다. FE는 안 읽어서 문제 없다 |
| `noticeAnswers` | 공고에서 답한 키만 온다(`ProfileQueryService.findNoticeAnswers`). FE는 이미 온보딩 키를 뺀다(`toAdditionalAnswers`) |
| 로딩 | 다름. 받는 동안 빈 화면이었다 → 고침 |
| 다시 받기 | 다름. 공고에서 추가 질문을 저장해도 내 정보 캐시를 지우지 않았다 → 고침 |
| 복지 자격 「해당 없음」 | 다름. 서버는 `NOT_APPLICABLE`로 주고 화면은 그 줄을 숨겼다 → 고침(11/08 실서버 확인 중 발견) |

### 2단계: 수정 저장(-244)

-244가 더한 API(명세 `docs/api`에는 아직 없다. 코드 `ProfileApi` 기준):

- `PUT /members/me/profile/steps/{step}`: 단계 하나 저장. 본문은 온보딩 단계 저장(U1) `OnboardingStepRequest`와 같고, 저장 후 U3 모양을 돌려준다. 판정은 돌리지 않는다.
- `POST /members/me/profile/steps/{step}/change-preview`: 저장 없이 `affectedNoticeCount`(진행 중 LINKED 신청 공고 수)와 바뀔 항목(`key`·이전·새 상태와 값)을 돌려준다. 안내 문장은 FE가 만든다.
- 오류: 404 `ONBOARDING_STEP_NOT_FOUND`, 400 `PROFILE_ANSWER_INVALID`, 400 `PROFILE_ANSWER_NOT_SKIPPABLE`.

| 항목 | 결과 |
| --- | --- |
| 저장 경로·메서드 | 같음. FE가 가정한 경로 그대로다 |
| 온보딩 칸 요청 | 같음. FE도 `buildStepRequest`로 U1과 같은 본문을 만든다 |
| **추가 질문 답** | **없음.** FE는 같은 본문에 `additionalAnswers`를 더해 보내지만 서버 요청 타입에 그 칸이 없다. Spring 기본 설정이라 오류 없이 버려진다. 내 정보 수정 화면에서 추가 질문을 고치면 저장된 것처럼 보이고 실제로는 저장되지 않는다. -244 결과 문서도 추가 질문은 범위 밖이라고 적었다 |
| 저장 전 확인 | 다름. FE 시트는 바뀐 항목을 화면에서 직접 계산하고, 영향 공고 수는 보이지 않는다(「v1은 진행 중 신청이 없어」 주석) |
| 저장 실패 문구 | 있음. `getSaveErrorMessage`가 이미 처리한다. 400 코드별 문구는 실서버에서 확인한다 |

### 2단계 BE 수정: 화면에 맞춰 추가 질문도 저장(11/09 BE 담당 허락)

화면이 보내는 모양을 그대로 받게 BE를 고친다. 서버 코드 대조 결과:

| 항목 | 지금 서버 | 화면이 기대하는 것 |
| --- | --- | --- |
| 저장 요청 | `answers`·`children`만. 그 단계 온보딩 칸(BASIC 표, step 일치)이 아니면 400(`OnboardingProfile.normalize`) | 같은 요청에 `additionalAnswers: [{key, state, value}]`. `key`는 칼럼 키, `state`는 `ANSWERED`·`UNKNOWN`·`NOT_APPLICABLE`(앞 질문을 아니요로 바꿔 뒤 칸을 비울 때) |
| 추가 질문 저장 | 질문 단위 A23만 있고 공고 ID가 필요하다(`ProfileAnswerWriter.saveQuestionAnswers`) | 공고 없이 칼럼 키 단위로 본인 칸 저장. 화면의 추가 질문은 모두 본인 칸이다(세대원·자녀 행 칸은 내 정보에 없다) |
| 뒤 칸 정리 | A23은 저장 뒤 `FollowUpStates.recompute`로 뒤 칸 상태를 다시 계산한다 | 같은 정리를 거친다 |
| 조회(U3) | 추가 질문 답은 `noticeAnswers`에 **공고에서 답한 키만** 나온다(`notice_answered_keys`). DB 설명상 키가 없으면 「온보딩·내 정보에서 답한 값」이다 | 내 정보에서 저장한 답도 다시 보여야 한다. 지금 그대로면 저장해도 화면에 안 나온다 |
| 저장 전 확인 | 온보딩 칸 변화만 | 이번 범위 밖(열린 질문 2) |

BE 할 일(경로는 `backend/src/main/java/com/oinkoink/domain/member/` 아래):

- `presentation/dto/request/OnboardingStepRequest` 또는 내 정보 전용 요청: `additionalAnswers`(선택, 없으면 빈 목록)를 더한다. 온보딩 단계 저장(U1)은 이 칸을 받지 않는다(열린 질문 4).
- `application/OnboardingService` 또는 새 서비스: 내 정보 단계 저장 때 온보딩 칸 저장 뒤 추가 질문 칸을 저장한다. 입력 버전은 요청 하나에 한 번만 올린다.
- 추가 질문 칸 저장(`ProfileAnswerWriter`에 칼럼 단위 메서드 추가):
  - 받는 칸: 카탈로그의 본인 프로필 칸 중 온보딩이 아닌 칸(EXTRA·CHECKLIST 표, BASIC 표의 step 0 칸). 공고 전용·세대원·자녀 칸은 400.
  - 값 검사: 칸 자료형·허용 코드로 검사한다(`ProfileField`). 「모름」은 그 칸 질문이 모름을 받을 때만.
  - `NOT_APPLICABLE`: 앞 질문이 있는 칸만 받는다.
  - 저장 뒤 `FollowUpStates.recompute`로 뒤 칸을 정리하고, 금액 칸은 값이 바뀔 때만 입력일을 오늘로 둔다.
  - 출처 키(`notice_answered_keys`): 내 정보에서 고친 칸은 뺀다. 「공고에서 답함」이 아니게 된다.
- `application/ProfileQueryService`, `dto/response/ProfileResponse`: U3에 `additionalAnswers`(본인 추가 질문 칸 중 미입력이 아닌 칸 전부, `source` 포함)를 더한다. `noticeAnswers`는 그대로 둔다(열린 질문 3).
- `application/ProfileChangePreviewService`: 이번에는 고치지 않는다(열린 질문 2).
- `presentation/api/ProfileApi`: 설명·오류 문구 갱신.
- 테스트: `ProfileEditIntegrationTest`에 추가 질문 저장·조회·뒤 칸 정리·출처 키·400을 더한다. `OpenApiDocumentationTest`는 경로 수가 그대로라 설명만 확인한다.
- `docs/api/notice-analysis-api.md`: -244 두 경로와 `additionalAnswers`, U3 `additionalAnswers`를 적는다. 노션 반영은 사용자가 정한다.

FE 할 일(2단계에 더함):

- `profile/profileRows.ts`의 `toAdditionalAnswers`: U3 `additionalAnswers`를 읽는다.
- `profile/types.ts`, `profile/mocks.ts`: U3 새 칸에 맞춘다.

## 할 일 — 파일 단위

### 1단계: 완료, 미커밋

- `profile/screens/ProfileInfoScreen.tsx`, `profile/screens/ProfileSearchScreen.tsx`: 받는 중 `ActivityIndicator`
- `additionalQuestions/hooks/useQuestionSheet.ts`: 시트를 닫으며 다시 조회할 때 `MY_PROFILE_QUERY_KEY`도 지운다
- `profile/profileRows.ts`, `profile/mocks.ts`, `profile/profileRows.test.ts`: 복지 자격 「해당 없음」 줄

### 2단계: 수정 저장

경로는 모두 `frontend/src/features/` 아래다.

- `profile/screens/ProfileInfoScreen.tsx`, `profile/screens/ProfileSearchScreen.tsx`: 실서버에서도 「수정」·행 누르기·검색 결과 누르기로 수정 화면에 가게 한다(`isMockApi` 조건을 뺀다). 열린 질문 1의 답에 따라 추가 질문 행은 계속 막을 수 있다.
- `profile/screens/ProfileEditScreen.tsx`: 열린 질문 1의 답대로 추가 질문 칸을 다룬다. 저장 성공 뒤 내 정보를 다시 받는 흐름은 이미 있다.
- `profile/api.ts`, `profile/types.ts`: 저장 요청을 서버 계약에 맞춘다(주석의 「mock 전용 가정」 정리). 열린 질문 2를 고르면 `change-preview` 함수와 응답 타입을 더한다.
- `profile/components/ProfileSaveConfirmSheet.tsx`: 열린 질문 2의 답대로 영향 공고 수를 보인다.
- `profile/mocks.ts`: mock 저장이 서버와 같은 범위만 저장하게 맞춘다.
- 위 변경에 맞춰 `profileRows.test.ts` 등 기존 테스트를 고친다.

## 검증 — 단계 → 확인 방법

- FE 코드 → `npm test`, `npm run lint`, `npm run typecheck`, `npm run format:check`
- BE 코드 → `backend`의 `./gradlew build`(checkstyle·NullAway·Testcontainers 테스트 포함)
- 실서버 → BE 변경은 머지·배포 전이라 실서버에서 볼 수 없다. 로컬 BE를 띄울 수 있으면 로컬에서 보고, 못 띄우면 통합 테스트로 갈음하고 결과 문서에 적는다.
- 1단계 실서버 → 11/08 QA 계정으로 확인함: U3 응답과 화면 값 일치, 오류·다시 시도, 복지 자격 줄
- 2단계 실서버 → QA 계정으로 한 영역(예: 소득·자산의 월평균 소득)을 고쳐 저장 → 내 정보에 바뀐 값이 보이고 U3 응답도 바뀌는지 본다. 원래 값으로 다시 저장해 둔다.
- 저장 실패 → 서버가 받지 않는 값을 보내기 어려우면 프록시를 꺼서 저장 실패 문구를 본다.
- 다시 받기(공고 추가 질문 저장 뒤) → 실서버에서 보지 못하면 결과 문서에 미확인으로 남긴다.

## 하지 않을 것

- 위 「2단계 BE 수정」 밖의 BE 변경. DB 마이그레이션은 하지 않는다(기존 표·칼럼·출처 키를 그대로 쓴다).
- 세대원·자녀 행 칸을 내 정보에서 고치기. 세대원 카드는 A24~A27이 맡는다.
- 세대원·자녀 상세, 사람별 소득 표시. U3에 없다.
- 공고 전용 질문(NOTICE_ONLY)을 내 정보에 넣기. 판정 담당 답 전이다.
- 저장 뒤 재판정. -244는 판정을 돌리지 않고, 공고 결과는 다시 볼 때 확인한다(-236).

## 열린 질문

1. ~~내 정보에서 추가 질문을 고치는 것을 어떻게 할까?~~ 결정(11/09): BE 담당 허락을 받아 화면에 맞춰 BE를 고친다(위 「2단계 BE 수정」). 실서버에서 추가 질문 칸과 「입력하기」도 연다.
2. ~~저장 전 확인 시트에 영향 공고 수를 보일까?~~ 결정(11/09): 이번에는 하지 않는다. S3 구현 뒤에 한다. `change-preview`는 부르지 않고 고치지도 않는다. 시트는 지금처럼 화면에서 계산한 바뀐 항목만 보인다.
   - (옛 안)
   - 추천: `change-preview`를 불러 `affectedNoticeCount`가 1 이상이면 「진행 중인 신청 n건의 결과가 달라질 수 있어요」를 보인다. 바뀐 항목 목록은 지금처럼 화면에서 계산한다. 서버 목록은 키만 있어 이름·값 표시를 다시 만들어야 한다.
   - 다른 안: 지금처럼 수를 보이지 않고 `change-preview`를 부르지 않는다.
3. ~~U3에서 내 정보 답을 어떻게 돌려줄까?~~ 결정(11/09): 추천안.
   - 추천: `additionalAnswers`를 새로 둔다. 본인 추가 질문 칸 중 답한(모름·해당 없음 포함) 칸을 모두 담고 `source`로 공고·내 정보를 구분한다. `noticeAnswers`(「공고에서 답한 정보」)는 뜻 그대로 둔다. FE는 읽는 칸 이름만 바꾼다.
   - 다른 안: `noticeAnswers`의 뜻을 넓혀 내 정보 답도 넣는다. FE는 안 바뀌지만 이름과 뜻이 어긋난다.
4. ~~추가 질문을 온보딩 단계 저장(U1)에서도 받을까?~~ 결정(11/09): 내 정보 전용 요청 타입을 만들고 U1은 그대로 둔다. 추천: 받지 않는다. 내 정보 단계 수정(`PUT /members/me/profile/steps/{step}`)과 저장 전 확인에만 둔다. 지금 두 경로가 같은 요청 타입을 써서, 내 정보 전용 요청 타입을 따로 만든다.
5. ~~BE 변경을 어디에 담을까?~~ 결정(11/09): 이 브랜치(-517)에 함께 담는다. 추천: 이 브랜치(-517)에 함께 담아 MR 하나로 올리고, BE 담당(이가은)을 리뷰어로 둔다. 티켓 본문에 BE 수정 범위를 한 줄 더한다. 다른 안은 BE 티켓을 따로 만드는 것이다(브랜치 둘, MR 둘).
6. ~~실서버에서 「입력하기」 행을 어떻게 보일까?~~ 열린 질문 1 결정으로 연다.
7. ~~Jira 완료 기준을 나눌까?~~ 결정(11/07): -323에서 이 티켓(-517)으로 나눴다.
