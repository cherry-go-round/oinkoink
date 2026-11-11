# S15P31A303-630 — [FE][PRE] 서류 상세·단계 미리 보기 API 연동(10-1·10-3)

## 티켓·완료 기준

- 티켓: [S15P31A303-630](https://ssafy.atlassian.net/browse/S15P31A303-630)
- 브랜치: `feat/S15P31A303-630-document-detail-stage-connect`(worktree `.claude/worktrees/S15P31A303-630`, `origin/develop` 624f2566 기준)
- 완료 기준:
  - [ ] 10-1이 실제 데이터(B21)로 보인다
  - [ ] 10-3이 실제 데이터(B20 `stage`)로 보이고 체크할 수 없다
  - [ ] 실서버에서 확인한다

## 왜 필요한가

화면은 211(10-1)·212(10-3)에서 이미 B21·B20 `stage`를 부르도록 만들었지만 mock으로만 확인했다. -334에서 실서버 응답을 필드별로 대조하자 mock에서는 안 보이던 차이(확인 필요 칩, 부수, 원문 문장)가 나왔다. 10-1·10-3도 같은 방식으로 실서버 값과 화면을 맞춘다.

## 할 일 — 파일 단위

먼저 실서버를 대조하고, 차이가 나온 곳만 고친다. 아래 파일은 차이가 나올 때 고칠 후보다.

1. **확인할 공고 고르기·테스트 기록 만들기(11/11 허락).** 실서버에서 아래 두 조건을 채우는 공고를 찾아 테스트 신청 기록을 만든다. 한 공고로 둘 다 안 되면 공고마다 하나씩 만든다. 만든 기록은 결과 문서에 공고·기록 id로 남긴다.
   - 10-3용: 지금 단계 뒤에 서류가 있어 B20 `nextStage`가 `null`이 아닌 공고
   - 10-1a 「양식 받기」용: 서류 요건에 `payload_json.form_ref`가 있어 B21 `formFile`이 내려오는 공고. -286 이후 추출한 공고만 해당한다(-614 남은 것). 공고 목록에서 후보를 고르고 기록을 만들어 B21로 확인한다
2. **실서버 응답 원본 받기(코드 변경 아님).** Android 에뮬레이터·`EXPO_PUBLIC_USE_MOCK=false`에서 B20(지금 단계·`stage=nextStage`)과 B21 응답을 임시 로그로 받는다. 확인하면 로그는 되돌린다.
3. **필드 대조표 작성.** B21의 모든 필드와 B20 미리 보기 응답(`stage`·`preview`·`nextStage`·서류 줄)을 표로 정리한다. 열은 화면에서 쓰는 곳 / 실서버 값 / mock 값 / 빠짐 여부다. 이 표는 결과 문서에 둔다.
   - B21: `acquireTypes`(10-1a·10-1b 나누기), `issuer`·`onlineIssue`·`submitMethods`·`issueNotes`·`leadTimeNote`·`fillRules`, `issueCriteria`(`text`·`missing` 네 가지 경우), `disqualifyNotes`, `sourceUrl`, `formFile`(`fileId` → A9 원문 뷰어), `evidenceClauseIds`
   - B20 미리 보기: `preview: true`일 때 체크 칸 비활성, 상태 칩 없음, 줄을 누르면 B21 상세로 들어가기
4. 차이가 나오면 고친다.
   - `frontend/src/features/documentCheck/documentDetail.ts`: 기준일 문구·10-1b 행 계산
   - `frontend/src/features/documentCheck/screens/DocumentDetailScreen.tsx`: 10-1 화면, 「양식 받기」(B21 `formFile` → A9)
   - `frontend/src/features/documentCheck/components/DocumentPreviewSection.tsx`, `screens/DocumentChecklistScreen.tsx`: 10-3 미리 보기
   - `frontend/src/features/documentCheck/types.ts`: 실서버 응답과 다른 타입
   - `frontend/src/features/documentCheck/mocks.ts`: 실서버와 모양(문구·`null` 여부)이 다르면 실서버 모양으로 맞춘다
   - 관련 테스트: `documentDetail.test.ts`, `stagePreview.test.ts`
   - 11/11 실서버 대조로 나와 고치기로 한 것(사용자 결정):
     1. 미리 보기 서류 상세: 지금 단계 목록에 없으면 미리 보기 목록(B20 `stage`)에서 찾는다. 미리 보기 서류는 「준비 완료로 표시」 대신 「{단계} 단계가 되면 체크할 수 있어요」를 보인다
     2. 서류 상세에 「공고문에서 보기 ›」: B21 `evidenceClauseIds`가 있으면 서류 체크와 같은 근거 시트(A8 `DOCUMENT_REQUIREMENT`)를 연다
     3. 발급 기준일 행은 발급 서류(`EXTERNAL_ISSUE`·`MYMY`)에만 보인다. 본인 준비·온라인 동의 서류는 숨긴다
     4. 10-1a 양식 서류에 「제출 방법」 행(공고 기준)을 작성 요령 아래 더한다. 값이 없으면 숨긴다
5. 차이가 BE 응답 쪽이면(명세와 다른 값) FE에서 덮지 않고 결과 문서에 적어 BE 담당에게 넘긴다.
6. **Android Expo Go 로그인 뒤 앱 닫힘(11/11 추가, 사용자 결정으로 이 티켓에서 처리).** 실서버 확인 중 발견했다. -558의 `usePushRegistration`이 로그인 뒤 `Notifications.addPushTokenListener`를 부르는데, SDK 53부터 Android Expo Go에는 원격 푸시가 없어 오류를 던지고 앱이 닫힌다.
   - `frontend/src/features/notification/remotePush.ts`(새 파일): Android Expo Go(`ExecutionEnvironment.StoreClient`)인지 판별한다
   - `frontend/src/features/notification/pushNotificationEvents.ts`: Expo Go면 토큰 바뀜 리스너를 붙이지 않는다
   - `frontend/src/features/notification/registerPushDevice.ts`: Expo Go면 토큰을 받지 않고 `false`
   - 테스트: `registerPushDevice.test.ts`에 Expo Go 경우
7. 결과 문서 `docs/result/frontend/S15P31A303-630-document-detail-stage-connect.md`

## 검증 — 단계 → 확인 방법

- 10-1b 실서버 → 외부 발급 서류 하나를 열어, 발급처·기준일·제출 방법이 B21 원본 값과 같고 칩이 「공고 기준」인지 본다. 기준일은 공고일 기준이면 날짜, 신청일 기준이면 문구 그대로, 없으면 「발급 기준일 공고 미기재 — 공급기관 확인 필요」인지 확인한다(있는 경우만).
- 10-1a 실서버 → 양식 서류를 연다. `formFile`이 있으면 「양식 받기」가 A9 원문 뷰어로 열리는지, `null`이면 「공고문 안에 양식이 있어요」·「공고문 열기 ›」가 보이는지 본다.
- 10-3 실서버 → `nextStage`가 있는 기록에서 미리 보기 섹션이 B20 `stage` 응답 서류로 채워지는지, 체크 칸을 눌러도 바뀌지 않는지(B16을 부르지 않는지) 본다.
- 원문 근거 → 10-1의 근거 링크가 A8 `DOCUMENT_REQUIREMENT`(-334)로 열리는지 본다(근거가 있는 서류만).
- Expo Go 앱 닫힘 → 임시 가드 없이 Android Expo Go로 실서버에 로그인한 채 앱을 다시 열어 닫히지 않는지, Metro에 오류가 없는지 본다. 개발 빌드·스토어 빌드의 토큰 등록은 이 PC에서 볼 수 없어 테스트로 확인한다.
- 코드를 고쳤으면 `frontend/`에서 `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test`를 한 번 실행한다.
- 후보 공고를 다 봐도 실서버 데이터가 없어 못 본 경우(예: 미기재 기준일)는 결과 문서에 살펴본 공고와 함께 「실서버 데이터 없음」으로 적고, mock 확인으로 갈음했다고 적는다. `formFile`이 어느 공고에도 없으면 갈음하지 않고 멈춰서 알린다.

## 하지 않을 것

- 「양식 받기」에서 `formFile.pageFrom` 쪽으로 바로 열기. 211에서 1차 범위 밖으로 정했다(파일 처음부터 연다).
- 서류 사전(「일반 안내」) 데이터. 담당이 정해지지 않았다. 실서버에서는 모든 값이 「공고 기준」으로 보이는 것이 정상이다.
- 당첨·계약 단계에서 신청 상세 → 서류 체크로 가는 진입 경로(212 남은 것). 필요하면 별도 티켓으로 뺀다.
- 판정 시점 정책(-334에서 가은에게 넘김), BE 응답 변경.

## 열린 질문

- 없음. 11/11 답:
  - 테스트 신청 기록은 새로 만들어도 된다. -334 기록처럼 남겨 두고 결과 문서에 적는다
  - `formFile`은 다른 공고에서 찾아 실서버로 확인한다
