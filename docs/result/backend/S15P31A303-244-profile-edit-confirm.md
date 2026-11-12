# S15P31A303-244 — [BE][USR·CHG] 프로필 수정·저장 전 확인 API

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-244
- 브랜치: `feat/S15P31A303-244-profile-edit-confirm`
- 계획서: [S15P31A303-244-profile-edit-confirm.md](../../plan/backend/S15P31A303-244-profile-edit-confirm.md)
- 한 줄 요약: 11 내 정보의 단계별 수정(CHG) API와 저장 전 확인 API를 추가했다. 기존 프로필 테이블·`_as_of` 칼럼을 그대로 쓰며 마이그레이션은 없다.

## 2. 구조

FE(-218)가 저장 경로를 `PUT /members/me/profile/steps/{step}`(숫자 단계)로 가정해 두어, 그 계약에 맞춰 단계 번호(1~8)로 식별한다. 수정은 완료 기준이 온보딩 단계 저장(U1)과 동일(단계 저장·실제변화/정정·판정 미실행·값 바뀔 때만 입력 버전 +1, 완료 상태 안 건드림)하므로 `OnboardingService.saveOnboardingStep`을 그대로 재사용한다. 저장 전 확인만 신규 서비스로 둔다.

- `presentation/api/ProfileApi`·`ProfileController` (변경) — A `PUT /api/members/me/profile/steps/{step}`, B `POST /api/members/me/profile/steps/{step}/change-preview` HTTP 계약·실행. A는 `OnboardingService`, B는 신규 `ProfileChangePreviewService`에 위임
- `application/ProfileChangePreviewService` (신규) — B 사용 사례. 저장 없이 `OnboardingProfile.applyStep`으로 적용한 결과를 저장값과 비교해 바뀔 항목을 만들고, 영향 공고 수를 조회
- `application/dto/response/ProfileChangePreviewResponse` (신규) — `affectedNoticeCount` + 바뀔 항목의 이전/새 값
- `application/AffectedApplicationCountQuery` (신규 interface, member 정의) + `housingapplication/infrastructure/JdbcAffectedApplicationCountQuery` (신규 impl) — 진행 중 LINKED 신청 공고 수. `ClosedApplicationQuery`(판정 정의 → housingapplication 구현) 패턴을 따른다(member 순서 1 < housingapplication 순서 3)
- 테스트 `member/application/ProfileEditIntegrationTest`(신규), `housingapplication/infrastructure/JdbcAffectedApplicationCountQueryTest`(신규), `OpenApiDocumentationTest`(경로 수 가드 57→59, 요약 검증)

## 3. 코드

- **수정(A)**: 요청 본문·검증은 온보딩 단계 저장과 같은 `OnboardingStepRequest`를 쓴다. 저장은 `saveOnboardingStep`을 재사용해 값이 실제로 바뀔 때만 금액·날짜 `_as_of`를 오늘로 바꾸고 입력 버전을 한 번 올린다. 저장 후 전체 `ProfileResponse`(U3)를 돌려준다. 판정은 돌리지 않는다.
- **실제 변화 vs 정정(설계 결정)**: 범용 이력 모델이 없어 기존 규칙(-281/-309)을 그대로 재사용한다. 값이 실제로 바뀌면 `_as_of`=오늘, 같으면 유지. "미입력→입력"도 기존대로 변화로 본다(정정 전용 신호 미도입).
- **저장 전 확인(B)**: `applyStep`으로 저장했을 때의 결과를 계산해 상태나 값이 바뀐 항목만 추린다. 앞선 답을 바꿔 후속 질문이 함께 바뀌는 항목도 포함한다. 입력일(`asOf`)만 다른 것은 값 변화로 세지 않는다. 저장은 하지 않는다(읽기 전용 트랜잭션).
- **영향 공고 수**: `select count(distinct notice_id) ... where member_id=:id and registration_kind='LINKED' and not is_completed`. 공고 없는 직접 입력(MANUAL)은 세지 않고(기존 `NoticeRecordCountQuery` 관례), 종료(`is_completed`) 기록도 뺀다. 같은 공고의 여러 기록은 1건으로 센다.
- **안내 문장**: BE는 숫자·이전/새 값만 내리고 문장은 FE가 만든다(ADR 0013; FE `ProfileSaveConfirmSheet`의 안내 문구는 이미 FE 하드코딩).
- **오류 매핑**: 재사용 경로의 기존 예외를 그대로 탄다 — 없는 단계 404 `ONBOARDING_STEP_NOT_FOUND`, 받을 수 없는 답 400 `PROFILE_ANSWER_INVALID`, 넘어갈 수 없는 질문의 UNKNOWN 400 `PROFILE_ANSWER_NOT_SKIPPABLE`. 예외 핸들러 변경 없음.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew compileJava compileTestJava checkstyleMain checkstyleTest` | 성공(NullAway 포함) |
| `./gradlew build` (checkstyle·assemble·test) | 성공. 전체 테스트 통과 |
| `ProfileEditIntegrationTest` 3개 | 단계 저장 +1 한 번·같은 값 버전 유지·금액 입력일 기록·전체 프로필 반환, 저장 전 확인이 저장 없이 이전/새 값·영향 공고 수(0) 반환, 없는 단계 404·넘어갈 수 없는 답 400·두 경로 401 |
| `JdbcAffectedApplicationCountQueryTest` 2개 | 진행 중 LINKED 공고 distinct 집계(990001=3, 990002=1), MANUAL·종료 제외, 기록 없는 회원 0 |
| `OpenApiDocumentationTest` | 경로 수 57→59, A·B 요약 문서화 검증 통과 |

- 생략·실행 불가 항목과 이유: 없음. 테스트는 실제 Testcontainers(PostgreSQL)로 수행했다.
- 최신 기준 브랜치 반영 여부: 작업 전 `origin/develop`(46d74ca)로 rebase 후 구현했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 단계 수정·저장 전 확인 API와 테스트를 모두 구현·통과했다.
- 범위 밖(계획대로): 추가 질문(`additionalAnswers`, -309)·세대원 CRUD(-455)의 전용 수정 경로는 이 티켓에서 다루지 않는다(온보딩 8단계만). 저장 시 재판정은 -236(볼 때 재판정) 몫.
- 위험: 실제 변화/정정을 기존 규칙으로 통일했으므로 "미입력→입력"도 입력일이 오늘로 찍힌다(판정 기준일에 영향). 정정 전용 처리가 필요해지면 FE 신호 도입을 후속으로 검토한다.
- 전달 상태: 커밋 전. push·MR·머지는 아직 하지 않았다. 머지는 사람이 한다.
