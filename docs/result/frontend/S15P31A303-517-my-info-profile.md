# S15P31A303-517 — 내 정보 조회·수정 연동

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-517
- 브랜치: `feat/S15P31A303-517-my-info-profile` (develop `6c0aa0a` 기준)
- 계획서: [S15P31A303-517-my-info-profile.md](../../plan/frontend/S15P31A303-517-my-info-profile.md)
- 한 줄 요약: 내 정보 화면을 실서버 조회(U3)·영역 수정(U4)에 연결하고, 내 정보에서 고친 추가 질문 칸도 저장되도록 BE를 화면에 맞춰 고쳤다(BE 담당 허락, 11/09).

## 2. 구조

### FE (`frontend/src/features/`)

| 파일 | 바뀐 것 |
| --- | --- |
| `profile/screens/ProfileInfoScreen.tsx` | 받는 중 로딩 표시. 실서버에서도 「수정」·행 누르기로 수정 화면을 연다 |
| `profile/screens/ProfileSearchScreen.tsx` | 받는 중 로딩 표시(받기 전 「맞는 정보가 없어요」 방지). 검색 결과 누르기를 실서버에서도 연다 |
| `profile/screens/ProfileEditScreen.tsx` | 받는 중 로딩 표시(빈 화면이었다) |
| `profile/profileRows.ts`, `profileRows.test.ts` | 복지 자격 「해당 없음」(서버 `NOT_APPLICABLE`) 줄을 보인다. 추가 질문 답을 U3 `additionalAnswers`에서 읽고, 없으면 `noticeAnswers`를 쓴다 |
| `profile/types.ts`, `profile/api.ts`, `profile/mocks.ts` | U3 `additionalAnswers`, 저장 요청 주석, mock을 서버 모양으로 |
| `additionalQuestions/hooks/useQuestionSheet.ts` | 공고 추가 질문을 저장하고 시트를 닫으면 내 정보 캐시도 지운다 |

### BE (`backend/src/main/java/com/oinkoink/domain/member/`)

| 파일 | 바뀐 것 |
| --- | --- |
| `presentation/dto/ProfileEditRequest.java` (새) | 내 정보 영역 수정 전용 요청. U1과 같은 `answers`·`children`에 `additionalAnswers`를 더한다 |
| `application/dto/request/ProfileEditServiceRequest.java` (새) | 위 요청의 서비스 입력 |
| `application/ProfileAdditionalAnswerInputs.java` (새) | 추가 질문 칸 검사·변환 |
| `application/ProfileAnswerWriter.java` | `updateSelfAnswers`: 본인 추가 질문 칸을 칼럼 단위로 저장 |
| `application/OnboardingService.java` | `saveProfileStep`: 온보딩 칸 저장 + 추가 질문 칸 저장, 입력 버전 한 번. 온보딩 칸 저장 부분을 `updateStepAnswers`로 뺐다 |
| `application/ProfileQueryService.java`, `dto/response/ProfileResponse.java` | U3 `additionalAnswers` |
| `presentation/ProfileController.java`, `presentation/api/ProfileApi.java` | U4가 새 요청을 받는다. 설명·오류 문구 |
| `src/test/.../ProfileEditIntegrationTest.java` | 추가 질문 저장 테스트 4개 |

### 문서

- `docs/api/notice-analysis-api.md`: U4(내 정보 영역 수정)·U5(저장 전 확인) 절과 목록 줄, U3 `additionalAnswers`, 11/09 변경 기록.

## 3. 코드

- **내 정보 전용 요청 타입**: -244는 U1과 같은 `OnboardingStepRequest`를 썼다. 여기에 칸을 더하면 온보딩 저장도 추가 질문을 받게 되어 U4 전용 `ProfileEditRequest`를 만들었다(11/09 결정). `answers`·`children`의 타입은 `OnboardingStepRequest`의 것을 그대로 쓰고 `toServiceRequest()`도 그쪽에 맡긴다.
- **받는 칸**: 카탈로그 프로필 칸 중 온보딩이 아닌 칸이면서, 질문 칼럼이 공고 전용·사람 행 칸이 아니고, 질문 저장 범위가 `PROFILE`인 칸만 받는다. 화면의 추가 질문 표(`additionalFields.ts`)도 같은 기준으로 만들어져 있다.
- **값 검사는 A23 코드 재사용**: `QuestionAnswerConverter`를 그대로 불러 값 형식·선택지·지역 코드·모름 허용을 A23과 똑같이 검사한다. 이 코드가 내는 `InvalidQuestionAnswerException`은 판정 쪽 예외 처리기에만 묶여 있어서, U4의 기존 오류 코드(`PROFILE_ANSWER_INVALID`·`PROFILE_ANSWER_NOT_SKIPPABLE`)로 바꿔 던진다.
- **`NOT_APPLICABLE`**: 화면은 앞 질문을 「아니요」로 바꾸면 뒤 칸을 해당 없음으로 보낸다. 칼럼 없는 앞 질문(`…p`)은 서버가 다시 계산할 칸이 없어서 직접 받아야 한다. 그래서 앞 질문이 있는 칸(`gateOf`·뒤 칸 규칙)과 「해당 없음」 선택지가 있는 칸만 받는다.
- **저장**: `updateSelfAnswers`는 A23 저장(`saveScope`)과 같이 금액 입력일을 정하고 `FollowUpStates.recompute`로 뒤 칸을 정리한다. 다른 점은 바뀐 칸을 출처 키(`notice_answered_keys`)에서 빼는 것이다. DB 설명상 출처 키가 없으면 「온보딩·내 정보에서 답한 값」이다. 입력 버전은 올리지 않고 `saveProfileStep`이 요청 하나에 한 번 올린다.
- **검사 먼저**: `saveProfileStep`은 추가 질문 칸을 먼저 검사한다. 하나라도 틀리면 온보딩 칸도 저장하지 않는다.
- **U3 `additionalAnswers`**: `noticeAnswers`는 「공고에서 답한 정보」 뜻 그대로 두고, 본인 추가 질문 칸 중 미입력이 아닌 칸 전부를 새 칸에 담는다(11/09 결정). 출처는 `source`로 구분한다.
- **FE 배포 순서 대비**: 앱이 서버보다 먼저 나가면 U3에 `additionalAnswers`가 없다. 실서버 확인 중 수정 화면이 이 때문에 멈춰서, 없으면 `noticeAnswers`를 쓰게 했다(타입도 선택 칸).
- **하지 않은 것**: 저장 전 확인(U5)은 S3 뒤로 미뤄 부르지도 고치지도 않았다(11/09 결정).

### 가독성 검토

- `OnboardingService`의 두 공개 메서드는 「검사 → 저장 → 입력 버전 → 프로필 반환」 순서가 드러나게 두고, 공통 부분만 `updateStepAnswers`로 뺐다.
- 추가 질문 검사는 `ProfileAnswerInputs`와 같은 모양의 패키지 전용 정적 클래스로 두어 서비스 본문을 짧게 했다. 생성자 인자가 9개로 늘어 기존 줄 바꿈 규칙대로 인자별 한 줄로 바꿨다.
- 한계: `OnboardingService`가 내 정보 수정까지 맡아 이름보다 책임이 넓다. -244가 이미 이 서비스에 두었고, 서비스를 나누면 온보딩 칸 저장 코드를 공유할 방법을 새로 만들어야 해서 이번에는 두었다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm test` (frontend) | 성공. 43개 파일, 590개 |
| `npm run lint` | 성공 |
| `npm run typecheck` | 성공. 처음에는 develop에 새로 들어온 신청 상세 경로의 자동 생성 타입이 옛것이라 실패했고, 앱을 다시 띄워 타입을 새로 만든 뒤 통과 |
| `npx prettier --check src/features/profile src/features/additionalQuestions` | 성공 |
| `./gradlew compileJava compileTestJava checkstyleMain checkstyleTest` | 성공 |
| `./gradlew build` (Docker Desktop 켠 뒤) | 1205개 중 13개 실패. 추가·변경한 `ProfileEditIntegrationTest` 7개, `DependencyRulesTest`, `PackagePlacementRulesTest`, `OpenApiDocumentationTest`는 통과. 실패 13개는 신청 기록·공고·준비 모듈 테스트이고, 기대한 한글이 깨진 문자열로 읽힌 것이다 |
| 위 실패 9개 클래스를 `JAVA_TOOL_OPTIONS="-Dfile.encoding=UTF-8 -Dsun.jnu.encoding=UTF-8"`로 다시 실행 | 성공. 이 PC(Windows 기본 문자 집합)에서 테스트 픽스처를 읽는 환경 문제이고 이번 변경과 상관없다 |
| 실서버 조회(11/08, QA 계정) | U3 응답과 화면 값 일치, 오류·다시 시도, 복지 자격 줄 |
| 실서버 수정(11/09, QA 계정) | 소득·자산의 월평균 소득 280만원 → 290만원 저장(`PUT …/steps/6` 200) → 내 정보에 290만원으로 다시 조회 → 280만원으로 되돌려 저장 |

- 생략·실행 불가 항목과 이유:
  - 추가 질문 칸 저장은 실서버에서 보지 않았다. 바뀐 BE가 배포되기 전이라 지금 서버는 `additionalAnswers`를 버린다. 통합 테스트로 갈음했다.
  - 공고에서 추가 질문을 저장한 뒤 내 정보가 다시 받아지는지는 실서버에서 보지 않았다(코드로만 확인).
- 최신 기준 브랜치 반영 여부: 11/09 `git fetch` 뒤 `origin/develop`이 `6c0aa0a`에서 바뀌지 않았다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 「공고에서 추가 질문을 저장한 뒤 내 정보에 바뀐 값이 보인다」는 실서버에서 확인하지 않았다.
- 남은 작업·위험:
  - BE 변경이 배포되기 전에는 실서버에서 내 정보의 추가 질문 칸을 고쳐도 저장되지 않는다(저장 성공으로 보인다). 이 MR이 머지·배포되면 풀린다.
  - 온보딩 칸을 바꿔 추가 질문 칸의 보이기 조건이 바뀌는 경우(예: 앞 온보딩 답에 걸린 추가 질문)는 서버가 추가 질문 칸을 다시 정리하지 않는다. -244·U1과 같은 동작이다.
  - 실서버 확인으로 QA 계정의 입력 버전이 2 오르고 월평균 소득 입력일이 11/09로 바뀌었다.
  - 저장 전 확인(U5) 연결은 S3 뒤에 한다. U5는 아직 추가 질문 변화를 보지 않는다.
  - BE 변경은 BE 담당(이가은) 리뷰가 필요하다.
  - Notion 명세서에는 U4·U5·U3 새 칸을 반영하지 않았다.
- 전달 상태: 미커밋, 미push, 미머지.
