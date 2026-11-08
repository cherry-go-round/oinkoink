# S15P31A303-244 — [BE][USR·CHG] 프로필 수정·저장 전 확인 API

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-244
- 브랜치: `feat/S15P31A303-244-profile-edit-confirm`
- 완료 기준:
  - [ ] 단계별 수정 API: 한 단계(1~8)의 여러 항목을 한 번에 저장, 실제 변화/입력 정정 구분, 저장 시 판정 미실행, 값이 바뀔 때만 입력 버전 +1(한 번), 저장 후 전체 프로필 반환
  - [ ] 저장 전 확인 API: 영향 공고 n건(진행 중 LINKED 신청 공고 수) + 바꾼 값·이전 값, 저장은 하지 않음, 고정 문구는 FE
  - [ ] 테스트 작성·통과(단계 저장 +1 한 번, 변화 없음 → 버전 유지, 실제 변화/정정 구분, 영향 공고 0건·n건·MANUAL·종료 제외)

## 왜 필요한가

11 내 정보 화면에서 프로필을 고치는 쓰기 API와, 저장 전 "이 변경이 몇 개 공고에 영향 주는지"를 보여줄 집계 API가 없다. 지금 단계 저장은 온보딩(`PUT /api/members/me/onboarding/steps/{step}`)뿐이고, FE 내 정보(-218)는 저장 경로를 `PUT /members/me/profile/steps/{step}`로 **가정만** 해 둔 mock 상태다(FE `profile/api.ts` 주석: "경로는 -244 계약 전 mock 전용 가정"). 재판정은 -236(볼 때 재판정)이 맡으므로 저장은 값만 바꾸고 판정을 돌리지 않는다.

## 설계 결정(열린 질문 해소, 2026-11-08)

1. **실제 변화 vs 입력 정정** → **기존 규칙 그대로 재사용**. 값이 실제로 바뀌면 금액·날짜의 `_as_of`=오늘, 같으면 유지(온보딩 저장과 동일). "미입력→입력"도 기존대로 변화로 본다. 별도 이력 모델·정정 신호 없음.
2. **영향 공고에 MANUAL 포함?** → **제외**. 공고 없는 직접 입력(MANUAL)은 세지 않는다(기존 `NoticeRecordCountQuery` 관례와 일치).
3. **엔드포인트·식별자** → FE(-218)와 맞춰 **단계 번호(step 1~8)** 로 식별. A `PUT /api/members/me/profile/steps/{step}`, B `POST /api/members/me/profile/steps/{step}/change-preview`. 요청 본문은 온보딩 저장과 동일한 `OnboardingStepRequest`(`{answers, children}`) **재사용**. (추가 질문 `additionalAnswers`는 -309/-323 몫이라 이 티켓 범위 밖.)
4. **확인 시트 응답** → BE는 `affectedNoticeCount` + 바뀐 항목의 이전/새 값만 내린다. 안내 문장은 FE가 조립(ADR 0013; FE `ProfileSaveConfirmSheet`의 InfoCard 문구는 이미 FE 하드코딩).
5. **A의 응답** → 저장 후 **전체 `ProfileResponse`(U3)** 반환(온보딩 저장과 동일).

## 할 일 — 파일 단위

모듈: `member`(순서 1, ADR 0014/0015/0016 적용). **마이그레이션 없음**(기존 프로필 테이블·`_as_of` 칼럼 사용). 수정 API(A)는 완료 기준이 `OnboardingService.saveOnboardingStep`과 동일(단계 저장·실제변화/정정·판정 미실행·값 바뀔 때만 버전 +1, 완료 상태 안 건드림)하므로 **그 서비스를 그대로 재사용**한다. 새 수정 서비스·새 요청 DTO·그룹 enum은 만들지 않는다(최소 변경).

- `presentation/api/ProfileApi.java` (변경): 두 엔드포인트 계약·OpenAPI 문서 추가.
  - A `PUT /api/members/me/profile/steps/{step}` — 내 정보 단계 수정, 본문 `OnboardingStepRequest`, 응답 `ApiResponse<ProfileResponse>`.
  - B `POST /api/members/me/profile/steps/{step}/change-preview` — 저장 전 확인, 본문 `OnboardingStepRequest`, 응답 `ApiResponse<ProfileChangePreviewResponse>`. 저장하지 않는다.
- `presentation/ProfileController.java` (변경): 두 메서드 위임.
  - `saveProfileStep` → `onboardingService.saveOnboardingStep(memberId, step, request.toServiceRequest())` 재사용.
  - `previewProfileChange` → 신규 `ProfileChangePreviewService`에 위임.
- `application/ProfileChangePreviewService.java` (신규): B 사용 사례. 저장 없이 이전 프로필 로드 → `OnboardingProfile.applyStep`으로 적용한 결과(after)와 before의 `getAnswers()`를 키별로 비교해 바뀐 항목 목록 생성 + `AffectedApplicationCountQuery`로 영향 공고 수 조회. `ProfileCatalog`·`ProfileAnswerInputs`·`MemberProfileRepository`·`Clock` 재사용. 판정·저장 없음.
- `application/dto/response/ProfileChangePreviewResponse.java` (신규): `affectedNoticeCount`(int), `changes: [{ key, previousState, previousValue, newState, newValue }]`. 문장은 FE.
- `application/AffectedApplicationCountQuery.java` (신규 interface, member가 정의) + `housingapplication/infrastructure/JdbcAffectedApplicationCountQuery.java` (신규 impl): `int countActiveLinkedNotices(long memberId)` = `select count(distinct notice_id)::int from housing.housing_application_record where member_id = :memberId and registration_kind = 'LINKED' and not is_completed`. `ClosedApplicationQuery`(judgment 정의 → housingapplication 구현) 패턴을 그대로 따른다(member 순서 1 < housingapplication 순서 3).
- `presentation/ProfileExceptionHandler.java` (변경 불필요 예상): 없는 단계·받을 수 없는 답은 재사용하는 `saveOnboardingStep` 경로의 기존 예외(`ONBOARDING_STEP_NOT_FOUND` 404, `PROFILE_ANSWER_INVALID` 400, `PROFILE_ANSWER_NOT_SKIPPABLE` 400)를 그대로 따른다. B도 같은 검증을 탄다. 구현 중 메시지/코드가 프로필 경로에 맞는지 확인하고, 안 맞으면 최소 조정.
- `src/test/.../member/application/ProfileChangePreviewIntegrationTest.java` (신규) + 수정 API wiring 테스트: 아래 검증.
- `presentation/api` OpenAPI 경로 수 가드 테스트(`OpenApiDocumentationTest`)가 있으면 경로 수 +2 반영.

## 검증 — 단계 → 확인 방법

- 최신화 → `git fetch origin && git rebase origin/develop`
- 로컬 검사 → `backend/`에서 README 검사 명령(`./gradlew build`: checkstyle·assemble·test) 1회.
- 통합 테스트로 확인:
  - A: 단계 저장 시 입력 버전 +1 한 번, 값 변화 없으면 버전 유지, 저장 후 `ProfileResponse` 반환
  - A: 실제 변화(금액 값 바뀜) → `_as_of`=오늘, 정정(값 동일) → `_as_of` 유지(기존 규칙 재사용 확인)
  - B: 저장하지 않음(저장 후 조회해도 값 그대로), 이전 값·새 값 함께 반환
  - B: 영향 공고 수 = 진행 중 LINKED 기록 공고 수(0건·n건), 종료(`is_completed`)·MANUAL 제외, 같은 공고 여러 기록은 1건으로(distinct)
  - 없는 단계·받을 수 없는 답 400/404, 미인증 401

## 하지 않을 것

- 저장 시 재판정 실행(-236이 볼 때 재판정), 과거 값 이력 테이블 신설, 정정 전용 신호 도입
- 추가 질문(`additionalAnswers`, -309)·세대원 CRUD(-455) 전용 수정 경로 — 이 티켓은 온보딩 8단계(내 정보 카테고리)만
- 확인 시트의 안내 문장 생성(FE), DB 스키마 변경

## 남은 확인

- A 엔드포인트가 `OnboardingService`를 재사용하는 네이밍이 어색하면(프로필 경로인데 `saveOnboardingStep` 호출) 공용 메서드로 얇게 정리할 수 있음 — 기본은 재사용 그대로.
