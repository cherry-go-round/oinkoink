# S15P31A303-630 — [FE][PRE] 서류 상세·단계 미리 보기 API 연동(10-1·10-3)

## 1. 머리말

- 티켓: [S15P31A303-630](https://ssafy.atlassian.net/browse/S15P31A303-630)
- 브랜치: `feat/S15P31A303-630-document-detail-stage-connect`
- 계획서: [S15P31A303-630-document-detail-stage-connect.md](../../plan/frontend/S15P31A303-630-document-detail-stage-connect.md)
- 한 줄 요약: 서류 상세(10-1)와 단계 미리 보기(10-3)를 실서버 B20·B21 원본과 필드별로 대조했다. 대조에서 나온 4곳을 고쳤다.
  - 미리 보기 서류 상세
  - 상세의 원문 근거 링크
  - 떼지 않는 서류의 발급 기준일
  - 양식 서류의 제출 방법
  - 확인 중 찾은 Android Expo Go 로그인 직후 앱 닫힘(-558 푸시 등록)도 함께 고쳤다(사용자 결정).

## 2. 구조

- `frontend/src/features/documentCheck/`
  - `documentDetail.ts`
    - `isIssuedDocument` 추가
    - `getDetailRows`는 발급 서류에만 발급 기준일 줄을 넣는다
    - `getFormDetailRows`(10-1a 제출 방법 행) 추가
    - 행 하나 만들기는 `getValueRow`로 뺐다
  - `screens/DocumentDetailScreen.tsx`
    - 지금 단계가 아닌 서류: 그 단계 목록(B20 `stage`)에서 찾고, 체크 대신 안내 문구를 보인다
    - 「공고문에서 보기 ›」와 근거 시트를 붙였다
    - 10-1a에 제출 방법 행을 더했다
  - `mocks.ts`: B21 `formFile` mock을 실서버 모양으로 바꿨다(별첨 HWPX를 PDF로 바꾼 파일, `pageFrom: null`)
  - `documentDetail.test.ts`: 기준일 숨김, 10-1a 제출 방법 테스트
- `frontend/src/features/notification/`
  - `remotePush.ts`(새 파일): `isRemotePushAvailable` — Android Expo Go면 false
  - `pushNotificationEvents.ts`: Android Expo Go면 토큰 바뀜 리스너를 붙이지 않는다
  - `registerPushDevice.ts`: Android Expo Go면 토큰을 받지 않고 `false`
  - `registerPushDevice.test.ts`: Android Expo Go·Android 빌드 경우 2건
- API·타입·서류 체크 화면(10·10-3)은 바꾸지 않았다.

## 3. 코드

### 실서버 대조(11/11)

과천지식정보타운 S12블록 행복주택(notice 31)에 테스트 기록을 만들어 대조했다.

- 공고 고르기: 개발 DB에서 단계별 서류 수와 `form_ref` 수를 세어(사용자 실행) 골랐다. 심사·계약 서류가 있고 양식 연결이 8건인 공고다.
- 기록: 「서류제출 대상」 상태, id 27. 지금 단계 `REVIEW` 23건, `nextStage` `CONTRACT` 11건이다.
- 원본 받기: `documentCheck/api.ts`에 임시 로그를 넣어 B20 2건과 B21 33건의 원본을 받았다. 확인한 뒤 되돌렸다.

| 필드 | 실서버 값 | 화면(고치기 전) | 결과 |
| --- | --- | --- | --- |
| B20 `stage`·`preview`·`nextStage` | 미리 보기 응답 `stage: CONTRACT`, `preview: true` | 미리 보기 섹션에 11건이 출처별로 보이고, 체크 칸은 눌리지 않음 | 맞음 |
| B21 `acquireTypes` | 양식 `NOTICE_FORM`(+`ONLINE_SIGN`), 발급 `EXTERNAL_ISSUE`(+`MYMY`), `SELF`, `ONLINE_SIGN` | 10-1a / 10-1b로 나뉨 | 맞음 |
| `issuer`·`submitMethods`·`issueNotes` | 발급 서류는 값이 있다. 양식 서류도 발급처와 제출 방법이 온다 | 10-1a는 행을 그리지 않음 | **고침** (제출 방법만 보임) |
| `issueCriteria` | 발급 서류는 `NOTICE_DATE`/`AFTER`, 「2026.10.28 이후 발급분」 | 그대로 보임 | 맞음 |
| `issueCriteria` (떼지 않는 서류) | 양식·`SELF`·`ONLINE_SIGN`은 모두 `missing: true` | 도장·신분증에 「발급 기준일 공고 미기재 — 공급기관 확인 필요」 | **고침** (발급 서류에만 보임) |
| `onlineIssue`·`leadTimeNote` | 33건 모두 `null` | 행 숨김 | 맞음 |
| `fillRules`·`disqualifyNotes` | 양식 서류에 있음 | 작성 요령·실격 경고로 보임 | 맞음 |
| `formFile` | 양식 서류 7건에 있음. `kind: FORM`, `PDF_VIEWER`, `pageFrom: null`, `originalFile`(HWPX) | 「양식 받기」가 원문 뷰어로 열림(별첨1, 7쪽) | 맞음. mock을 실서버 모양으로 바꿈 |
| `evidenceClauseIds` | 33건 모두 1~5개 | 상세에서 쓰지 않음 | **고침** (근거 시트) |
| `stage` (다음 단계 서류) | `CONTRACT` | 「준비 완료로 표시」가 설명 없이 비활성. 「왜 필요해요?」·대상이 빔 | **고침** |
| `generalGuides` | 없음(명세 「미정」) | 모든 값이 「공고 기준」 | 맞음 (211 결정) |

### 고친 것(11/11 사용자 결정)

1. **미리 보기 서류 상세.**
   - 원인: 상세는 「왜 필요해요?」·대상·체크 상태를 지금 단계 목록(B20)에서 찾았다. 그래서 다음 단계 서류는 못 찾았다.
   - B21 `stage`가 목록의 `currentStage`와 다르면 그 단계를 `stage`로 B20을 부른다. 서류 체크의 미리 보기와 같은 캐시 키라 대개 다시 받지 않는다.
   - 지금 단계가 아닌 서류는 체크하지 않는다. B16도 `DOCUMENT_STAGE_NOT_CURRENT`로 막는다.
   - 다음 단계 서류면 버튼 대신 서류 체크 미리 보기(212)와 같은 문구를 보인다. 「{단계} 단계가 되면 체크할 수 있어요. 발급 기한이 있는 서류는 그때 떼세요.」
2. **원문 근거.**
   - 티켓의 「334에서 붙인 A8 `DOCUMENT_REQUIREMENT`를 그대로 쓴다」에 따랐다.
   - 서류 체크 화면과 같은 `EvidenceSheet`·원문 뷰어 이동·되돌아오면 다시 보이기를 붙였다.
   - 공고 연결 기록(`noticeId`)이고 `evidenceClauseIds`가 있을 때만 보인다.
3. **발급 기준일.**
   - 기관에서 떼는 서류(`EXTERNAL_ISSUE`·`MYMY`)에만 기준일 줄을 둔다.
   - 도장·신분증·통장 사본(`SELF`)과 온라인 동의(`ONLINE_SIGN`)는 B21이 `missing`이어도 줄을 숨긴다. 「공급기관 확인 필요」가 잘못 읽히지 않게 하려는 것이다.
   - 발급 서류의 미기재 문구는 그대로 둔다.
4. **10-1a 제출 방법.**
   - 작성 요령 아래에 10-1b와 같은 행 모양으로 「제출 방법」(공고 기준)을 둔다.
   - 동의서에도 「서류 제출시점에 제출」 같은 시점·방법이 와서 더했다. 값이 없으면 숨긴다.
   - 발급처(「LH 청약 플러스」)는 양식 서류에서 뜻이 약해 넣지 않았다.

### Android Expo Go 로그인 직후 앱 닫힘(-558, 11/11 사용자 결정으로 이 티켓에서 처리)

- 증상: 실서버 확인 중 Android Expo Go로 로그인하자 「Render Error」와 함께 앱이 닫혔다. 팀원 누구나 Android Expo Go로 로그인하면 같다.
  - 오류: `expo-notifications: Android Push notifications (remote notifications) functionality provided by expo-notifications was removed from Expo Go with the release of SDK 53`
- 원인: -558의 `usePushRegistration`이 로그인 뒤 `Notifications.addPushTokenListener`를 부른다. SDK 53부터 Android Expo Go에는 원격 푸시가 없어 이 호출이 바로 던지고, 효과(effect) 안이라 루트 화면까지 올라간다.
  - `getExpoPushTokenAsync`도 Expo Go에서 던진다. 다만 부르는 쪽(`registerPushDeviceQuietly`)이 삼켜 앱은 닫히지 않았다.
- 고친 것:
  - Android Expo Go(`Constants.executionEnvironment === ExecutionEnvironment.StoreClient`)를 `isRemotePushAvailable` 하나로 판별한다. 카카오 로그인(`kakaoAuthorization.ts`)과 같은 판별이다.
  - Expo Go면 리스너를 붙이지 않고, 토큰도 받지 않는다(`registerPushDevice`가 `false`).
  - 개발 빌드·스토어 빌드와 iOS Expo Go는 그대로 등록한다.
- 그대로 둔 것:
  - 권한 묻기, 포그라운드 배너 설정, 알림 열기 리스너는 Expo Go에서도 오류가 나지 않아 두었다. 「로컬 알림은 계속 쓸 수 있다」는 Expo 안내와 같다.
  - Metro 경고(`expo-notifications functionality is not fully supported in Expo Go`)는 라이브러리를 불러올 때 나는 경고라 남는다.

### Figma와 다른 점

- 10-1a에 제출 방법 행이 있다(시안에는 없다).
- 상세 화면에 「공고문에서 보기 ›」가 있다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` (`frontend/`) | 성공 |
| `npm run typecheck` (`frontend/`) | 오류 없음 |
| `npm run format:check` (`frontend/`) | 성공 |
| `npm test` (`frontend/`) | rebase 뒤 Expo Go 수정까지 넣고 64개 스위트, 809개 테스트 통과(이번에 더한 테스트 4건 포함) |
| `npm run format:check` 첫 실행(Expo Go 수정 뒤) | `remotePush.ts` 줄바꿈 경고 → `prettier --write`로 고친 뒤 성공 |
| 에뮬레이터 실서버: 임시 가드 없이 Android Expo Go 로그인 상태로 앱 열기(`expo start --clear`) | 홈 화면이 뜨고 앱이 닫히지 않음. Metro에 `removed from Expo Go` 오류 없음(라이브러리 경고만 남음) |
| 에뮬레이터 실서버: 「계약자 도장」(CONTRACT) | 안내 문구, 발급 기준일 줄 없음, 유의사항(공고 기준), 「공고문에서 보기 ›」, 하단 버튼 없음 |
| 에뮬레이터 실서버: 근거 시트 | 「근거 1 / 1」 공고문 29쪽 현장 계약 조항이 열림 |
| 에뮬레이터 실서버: 「위임장(별첨4호)」(CONTRACT 양식) | 안내 문구, 「왜 필요해요?」(대리계약 조건 원문), 「양식 받기」만 있음 |
| 에뮬레이터 실서버: 「금융정보 등 제공 동의서」(REVIEW 양식) | 작성 요령 아래 제출 방법(공고 기준), 실격 경고, 「양식 받기」·「준비 완료로 표시」 |
| 에뮬레이터 실서버: 「건강보험자격득실확인서」(REVIEW 발급) | 발급처·「2026.10.28 이후 발급분」·유의사항(모두 공고 기준), 「준비 완료로 표시」 |
| 에뮬레이터 실서버: 「양식 받기」(고치기 전 화면) | 원문 뷰어에 별첨1 동의서 PDF(7쪽)가 열림 |
| 에뮬레이터 실서버: 서류 체크 미리 보기 | 「계약」 미리 보기 11건, 흐린 체크 칸을 눌러도 변화 없음 |
| 에뮬레이터 실서버: 「“본인 행정정보 제공요구서”」(`ONLINE_SIGN`만) | 제출 방법·유의사항, 발급 기준일 줄 없음, 「공고문에서 보기 ›」·「준비 완료로 표시」 |
| 에뮬레이터 실서버: 상세 「준비 완료로 표시」(B16) | 누르니 서류 체크 「서류 준비 0 / 8 → 1 / 8」. 목록에서 다시 풀어 「온라인 동의 0/1」로 되돌림 |
| 에뮬레이터 실서버: 미리 보기 줄 이름 → 상세 → 뒤로 | 「위임장(별첨4호)」 상세(안내 문구·「왜 필요해요?」)가 열리고 뒤로 가면 서류 체크로 돌아옴 |
| 에뮬레이터 실서버: 상태를 「당첨」으로 바꿈 | 「서류 준비 0 / 4」, 계약 서류가 체크 목록에 옴, 미리 보기 섹션 없음. 「계약자 도장」 상세에 안내 대신 「준비 완료로 표시」. 확인 뒤 「서류제출 대상」(0 / 8)으로 되돌림 |
| 에뮬레이터 실서버: 없는 서류 id(B21 404) | 「잠시 문제가 생겼어요.」·「다시 시도」 (아래 남은 것 참고) |
| B20·B21 `myMyAvailable` | `acquireTypes`에 `MYMY`가 있는 8건 모두 `true`, 없는 서류는 `false`(BE `acquireTypes.contains("MYMY")`와 같음) |

- 생략·실행 불가 항목과 이유:
  - 웹·iOS는 확인하지 않았다. 웹은 실서버 CORS 때문에 붙지 않는다.
  - B39-07(주민등록표초본)은 B21 원본 로그를 남기지 못했다. 실서버가 429를 주고 다시 받는 사이 로그를 놓쳤다. 상세 화면은 정상으로 열렸다(기준일·유의사항·「준비 완료로 표시」).
  - 「공고일 기준 N일 이내」·「신청일 기준」 기준일은 이 공고에 없어 실서버로 보지 못했다. 문구를 그대로 쓰는 코드는 바뀌지 않았고, 211 테스트·mock으로 확인한 상태다.
  - 고친 뒤 「양식 받기」는 다시 누르지 않았다. 여는 코드는 바뀌지 않았다.
  - 개발 빌드·스토어 빌드에서 토큰이 그대로 등록되는지는 이 PC에서 볼 수 없어 테스트(Android 빌드 경우)로 갈음했다.
- 실서버 확인 중 임시로 바꾼 것(모두 되돌림): `documentCheck/api.ts` 응답 로그·B21 일괄 조회, `notification/hooks/usePushRegistration.ts` 가드
- 최신 기준 브랜치 반영 여부: 작업 시작은 `origin/develop` 624f2566이다. 서류 상세 커밋 2개를 만든 뒤 `origin/develop` c8d28afd로 rebase했다. 충돌은 없었다(-649가 `documentCheck/mocks.ts`·`types.ts`를 바꿨지만 고친 줄과 겹치지 않음). 그 위에서 Expo Go 수정을 하고 위 검사를 다시 했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음
- 남은 작업·위험:
  - **Expo Go에서는 푸시 알림을 받을 수 없다.** 위 수정으로 앱은 닫히지 않지만, Android Expo Go에서는 토큰을 등록하지 않는다. 알림 실기기 확인은 -558처럼 개발 빌드·스토어 빌드로 한다.
  - **추출 데이터:** 「주택청약종합저축통장 사본」(필수, 계약)의 이유 문구가 「공고일 현재 주택청약종합저축(청약저축 포함) 미가입자」로 온다. AI 추출 쪽 확인이 필요하다.
  - **B21 404 화면:** 공고 정정으로 서류 요건이 사라지면 상세가 「잠시 문제가 생겼어요 · 다시 시도」를 보인다. 다시 시도해도 같다. 앱 공통 `ErrorState` 문구라 이 티켓에서 바꾸지 않았다.
  - **딥링크로 상세를 바로 열면** 「준비 완료로 표시」 뒤 `router.back()`이 홈으로 간다. 앱 안 경로(서류 체크 → 상세)에서는 목록으로 돌아간다. 211부터 같다.
  - **10-1b에 MyMy 안내 없음:** `myMyAvailable`은 서류 체크의 상태 시트(「마이데이터로 대체」)에서만 쓴다. 상세에는 Figma에도 없어 넣지 않았다.
  - **실서버 요청 제한:** B21을 짧은 시간에 30번 넘게 부르면 429가 난다. 화면은 서류 하나씩 부르므로 평소 사용에는 영향이 없다.
  - **실서버 테스트 기록:** 과천 S12 id 27을 남겨 두었다. 상태를 「당첨」으로 바꿨다가 「서류제출 대상」으로 되돌렸고, 체크는 모두 「준비 전」이다. 상태 변경 이력은 남아 있을 수 있다.
- 전달 상태: 커밋·push·MR 전. 커밋 허락이 필요하다.
