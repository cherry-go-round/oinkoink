# S15P31A303-333 — [FE][DUP] 중복신청 안내 API 연동

## 1. 머리말

- 티켓: [S15P31A303-333](https://ssafy.atlassian.net/browse/S15P31A303-333)
- 브랜치: `feat/S15P31A303-333-duplicate-notice-connect` (`origin/develop` e848f5aa, 612 머지 뒤)
- 계획서: [S15P31A303-333 계획서](../../plan/frontend/S15P31A303-333-duplicate-notice-connect.md)
- 한 줄 요약: 홈·07·07-6 카드와 02 공고 상세의 중복신청 안내를 B1·B14·B15에 연결하고, FE가 문형 코드로 문장을 만든다. BE B14는 이미 신청한 공고에서 「신청할 수 없어요」 대신 상태 확인 문형을 낸다.

## 2. 구조

- BE
  - `domain/MultipleApplicationRule`: 새 문형 `ALREADY_APPLIED_MAY_NOT_COUNT`, 이미 신청한 공고의 안내를 고치는 `reviewForAppliedNotice`
  - `application/NoticeMultipleApplicationService`: B14에서 보는 공고에 내 진행 중 기록이 있으면 위 규칙을 적용
  - 테스트: `MultipleApplicationAppliedNoticeTest`(새), `NoticeMultipleApplicationServiceTest`(2건 추가)
  - 명세 `docs/api/notice-analysis-api.md`: 변경 이력(-333), B14 문형 표·빈 값 표
- FE 공통 모듈 `frontend/src/features/multipleApplication/`(새)
  - `types.ts`(응답·줄 타입), `wording.ts`(문장·표시 여부), `api.ts`(B14·B15), `queryKeys.ts`, `hooks.ts`, `evidence.tsx`(근거 시트·07-6 이동), `mocks.ts`
  - `components/MultipleApplicationNoticeRow.tsx`(한 줄), `components/NoticeMultipleApplicationSection.tsx`(02 목록·「외 n건 더 보기」)
- FE 화면 연결
  - 홈: `home/types.ts`·`api.ts`·`mocks.ts`·`MyApplicationCard.tsx`·`HomeScreen.tsx`
  - 07·07-6: `application/types.ts`·`api.ts`·`mocks.ts`·`ActiveApplicationCard.tsx`·`ApplicationListScreen.tsx`·`ApplicationDetailScreen.tsx`
  - 02: `announcementDetail/screens/AnnouncementDetailScreen.tsx`
  - 근거: `evidence/types.ts`·`routeParams.ts`·`mocks.ts`에 `DUPLICATE_RESTRICTION`
  - mock 경로: `api/mocks/index.ts`에 B15(B3보다 먼저)·B14

## 3. 코드

### BE — 이미 신청한 공고

- B14는 보는 공고의 내 기록을 대조에서 빼기만 해서, 서울에 먼저 신청하고 제주에 서류를 낸 사람이 서울 02에서 「제주 때문에 이 공고는 신청할 수 없어요」를 봤다. 앱에는 실제 신청일이 없어 순서를 알 수 없다
- 그래서 그 공고에 진행 중 기록이 있으면 `DOC_SUBMITTED`·`RESERVE_HOLD`만 이렇게 고친다
  - 앞으로 영향(`WILL_RESTRICT`·`MAY_RESTRICT`): 뺀다. 이 공고 신청이 먼저인 게 분명하고 기획 DUP 결정 47 미기재 항목이 「안내하지 않는다」
  - 이미 걸린 제한(`RESTRICTED`·`MAY_BE_RESTRICTED`): `STATUS_CHECK` + `ALREADY_APPLIED_MAY_NOT_COUNT`. 다른 값(해제·근거·지역)은 그대로
  - 상태 모름·날짜 경과, 기록 간 대조 안내: 그대로
- 규칙은 도메인(`reviewForAppliedNotice`)에 두고, 서비스는 진행 중 기록 요약에서 「이 공고에 기록이 있는지」만 판단한다. 이미 조회하던 `findActiveSummaries` 결과를 써서 조회가 늘지 않는다
- `Guidance.withPhrase`는 꼬리표·문형만 바꾼 복사본을 만든다. 필드가 17개라 복사 위치를 한곳에 모았다

### FE — 문장

- `wording.ts`가 `restrictionCode`·`wording`·`releaseEvent`·값으로 02용·카드용 문장을 만든다(계획서 문장표). 모르는 제한·문형·해제 기준이면 `null`이라 그 줄만 숨는다
- 이 티켓은 `DOC_SUBMITTED`·`RESERVE_HOLD`만 그린다. `SAME_NOTICE_DATE`는 같은 문형 코드(`RESTRICTED` 등)를 써서 문형이 아니라 `restrictionCode`로 거른다
- 이미 신청한 공고 문장은 B안: 「{공고}에 서류를 먼저 냈다면 이 신청은 인정되지 않을 수 있어요」 / 예비·당첨은 「{공고} 예비·당첨 중에 신청했다면 …」. 원문에 위반 결과가 없는 경우가 많아 「무효」는 쓰지 않았다
- 카드는 기록별로 그릴 수 있는 첫 항목 하나(B15). B1은 BE가 이미 한 항목만 주므로 그 항목이 범위 밖이면 홈 카드에 줄이 없다

### FE — 화면

- 줄 하나(`MultipleApplicationNoticeRow`): 꼬리표 글자 + 색, 문장, (카드) 범위 줄, 상태 버튼, 「제한 내용 확인 ›」. 꼬리표 글자를 늘 써서 색만으로 구분하지 않는다
- 꼬리표 글자는 자리마다 다르다(11/10 결정). 02는 기획대로 「지금 신청 불가」, 카드(홈·07·07-6)는 「다른 공고 신청 불가」. 카드에서 「지금 신청 불가」는 그 기록 공고를 신청하지 못한다고 읽히기 때문이다. 「앞으로 영향」·「상태 확인」은 같다
- 개발용 mock 시나리오 「중복신청 모음」(07 개발용 칩): 기록 11개에 문형·해제 기준·값을 하나씩 붙여 카드에서 비교하고, 02에는 그 전부와 이미 신청한 공고 문형 2개를 함께 낸다. -555 범위·모르는 문형 안내도 섞어 숨는지 본다. 모음 기록은 기본 시나리오와 다른 mock 저장소를 써서 진행 단계 수정·「제출했어요」가 남고, 처음 상태에서 바뀐 기록은 기본 규칙으로 안내를 다시 계산한다(에뮬레이터에서 제주 → 예비입주자로 바꾸면 「다른 공고 신청 불가 · 계약하거나 예비 지위가 끝날 때까지 …」로 바뀌는 것을 확인)
- mock B14는 BE처럼 같은 유형 공고에만 안내한다. 공고 이름에서 상품을 골라(가짜 분류) 조항 범위(`sameTypeNames`)에 지금 공고가 있거나, 범위가 비면 같은 상품일 때만 낸다. 유형을 모르는 공고는 생략한다. 처음 mock은 이 비교가 없어 어떤 공고를 열어도 내 기록 안내가 다 보였다(사용자 지적, 11/10). `multipleApplication/mocks.test.ts`로 청년 매입임대·행복주택·국민임대·모르는 공고·모음 시나리오를 확인했고, 에뮬레이터에서 행복주택 공고는 줄 없음, 청년 매입임대 공고는 2줄 + 「외 9건 더 보기」를 확인했다
- mock 상세 요약(A14)은 어떤 공고든 제주 공고 제목을 돌려주는 기존 mock이라, 화면 제목과 중복신청 비교에 쓴 공고가 다를 수 있다(mock 한계)
- 02: 분석 영역 끝(순위·가점 아래). 3줄 이상이면 2줄 + 「외 n건 더 보기」. 하단 「신청하러 가기」는 그대로다
- 07-6의 상태 버튼은 계획(숨김)과 달리 그 화면의 상태 수정 메뉴를 연다. 다음 할 일 카드의 「상태 등록」과 같은 동작이라 숨길 이유가 없었다(계획서 갱신)
- 근거: 홈·07·07-6은 `useMultipleApplicationEvidenceSheet`로 근거 시트를 열고, 02는 화면의 기존 근거 시트에 대상만 넘긴다. A8은 `sourceNoticeId` 공고로 부른다
- 캐시: B15 키를 `['application', …]` 아래에 둬 상태 변경·제출 기록·삭제의 기존 무효화에 함께 걸린다. B14는 화면 복귀 때 다시 부른다
- 실패: 조회 Hook은 실패·로딩이면 빈 결과를 돌려 줄만 숨긴다. 카드·02는 그대로다

### 가독성 검토

- BE: 판단(`reviewForAppliedNotice`)과 흐름(서비스)을 나눴고, 서비스의 추가 분기는 `applied ? … : found` 한 줄이다. 남은 한계: `Guidance`가 위치 인자 17개라 `withPhrase` 안의 순서는 생성자와 눈으로 맞춰야 한다(기존 구조, 이번에 바꾸지 않음)
- FE: 문장 규칙이 한 파일(`wording.ts`)에 모여 화면은 줄만 그린다. 02·카드 문장을 함수 둘로 나눠 표와 1:1로 읽힌다

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `backend/gradlew.bat test --tests '*MultipleApplicationAppliedNoticeTest' --tests '*NoticeMultipleApplicationServiceTest' --tests '*MultipleApplicationRuleTest'` (UTF-8) | 성공 |
| `backend/gradlew.bat --no-daemon build` (UTF-8), 1차 | 실패: `NoticeMultipleApplicationIntegrationTest` 3건. 공통 픽스처에서 회원이 보는 공고(N-SH428)에 진행 중 기록(990102)을 가져 새 규칙이 적용됐다. setUp에서 그 기록을 종료로 두고, 이미 신청한 공고 테스트(`appliedNoticeDoesNotSayCannotApply`)를 더했다 |
| `backend/gradlew.bat --no-daemon test --tests '*NoticeMultipleApplicationIntegrationTest'` | 성공 |
| `backend/gradlew.bat --no-daemon build` (UTF-8), 2차 | 성공(4분 11초, 테스트·Checkstyle 포함) |
| `npx jest src/features/multipleApplication` | 성공, 27건(문형 × 02·카드, 날짜, 지역, 숨김, 목록) |
| `npm run typecheck` · `npm run lint` · `npm run format:check` | 성공 |
| `npx jest`(전체) | 성공, 53 suites · 697건. 카드 꼬리표·mock 시나리오 추가 뒤 다시 실행해 698건 성공, typecheck·lint·format:check도 다시 성공 |
| Android 에뮬레이터(Pixel_10_Pro, Expo Go, mock, `adb reverse tcp:8097`) | 07 「중복신청 모음」에서 카드별 문형이 보인다(제주 「앞으로 영향」, 인천 「… 제한될 수 있어요」 등) |
| mock 웹 미리 보기(포트 8096) | 홈 카드: 「앞으로 영향」·문장·범위 줄, 「제한 내용 확인 ›」로 근거 시트 열림. 07: 3개 카드에 줄, 예비 교체(-555)는 숨김, 직접 입력은 줄 없음, 상태 모름에 「상태 등록하기」. 07-6: 「제출했어요」 → 「지금 신청 불가 · 12.14 발표까지 … 신청할 수 없어요」로 바뀜. 02: 2줄 + 「외 1건 더 보기」. 이미 신청한 공고 02: 「상태 확인 · 행복주택 A 예비·당첨 중에 신청했다면 이 신청은 인정되지 않을 수 있어요」 |

- 생략·실행 불가 항목과 이유
  - 실서버 대조(B1·B14·B15 응답 원본 ↔ 화면)는 하지 않았다. 이번 BE 변경이 개발 서버에 배포되기 전이다
  - '미선정'으로 바꿔 줄이 사라지는 것은 mock 화면에서 직접 누르지 않았다. mock B15는 진행 중 기록만 대조하고, 상태 변경은 `applicationKeys.all` 무효화로 B15를 다시 부른다(제출했어요로 같은 경로를 확인)
- 최신 기준 브랜치 반영 여부: 커밋 뒤 `origin/develop` d7da86a7로 rebase했다(충돌 없음). 그 뒤 FE `typecheck`·`lint`·`jest`(55 suites · 717건)·`format:check`와 BE `gradlew.bat --no-daemon build`(UTF-8, 5분 1초)를 다시 실행해 모두 성공했다

## 5. 남은 것·위험

- 미충족 완료 기준: 「홈·07·07-6 카드와 02 한 줄이 실제 데이터로 보인다」는 실서버로 확인하지 않았다(mock만). BE 배포 뒤 확인 필요
- 남은 작업·위험
  - -555: 311·312·380·612 문형. 311 카드 3건(한쪽 카드에만 붙음·상대 공고 없음·충돌 값이 지역 칸)은 BE와 함께
  - 서류제출 마감 뒤 취소·포기 저장 시 1회 안내(DUP-04)는 이 티켓 밖
  - 문장표는 초안. 화면을 보며 카피를 고칠 수 있다
  - -377 담당(홍석호)에게 B14 변경을 알려야 한다
- 전달 상태: 커밋 3개(fix·feat·docs), `origin/feat/S15P31A303-333-duplicate-notice-connect`로 push. MR 생성·머지는 사람이 한다
