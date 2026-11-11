# S15P31A303-560 — [FE][FUT] 주택 찜 저장·해제·목록 API 연동

## 티켓·완료 기준

- 티켓: [S15P31A303-560](https://ssafy.atlassian.net/browse/S15P31A303-560)
- 브랜치: `feat/S15P31A303-560-house-like-connect`(worktree `.claude/worktrees/S15P31A303-560`, `origin/develop` 480d0108 기준, 593·594 머지 포함)
- 완료 기준:
  - [ ] 하트를 누르면 저장되고 다시 누르면 해제된다
  - [ ] 찜 직후 팝업과 입구 문구가 찜 개수대로 바뀐다
  - [ ] 앱을 다시 열어도 찜 상태가 유지된다

크기: 큼(11/11 변경). 처음에는 실서버 대조와 차이 고치기(보통)였으나, 대조 중 가격표에 주택형이 없는 공고는 찜이 막힌다는 것이 나와 BE A15 응답 한 칸과 명세 변경이 더해졌다. 주 담당은 FE이고 BE·명세는 영향 범위다.

## 왜 필요한가

593·594(김예원)에서 찜 화면과 F1~F3 호출(`features/houseLike/api.ts`)을 만들었지만 mock으로만 확인했다. 역할 나눔(11/11)대로 실서버 연동 확인과 오류 처리 보강은 이 티켓이 맡는다. -334처럼 mock에서는 안 보이는 차이(값이 `null`인 칸, 문구 모양)가 있을 수 있어 F1~F3 응답을 필드 하나씩 화면과 대조한다.

기준: 명세 「F1~F3 공고별 찜」(FE 연동 메모 -560 포함), `docs/handoff/S15P31A303-534-fe-guide.md`·`S15P31A303-608-fe-guide.md`, Jira -538 「11/09 화면 결정」.

## 할 일 — 파일 단위

### 1차: 실서버 대조(11/11 끝남)

1. 테스트 찜 만들기(허락받음). N-SH428·N-QA13·정선사북·과천 S12·N-LH-0000061206에서 찜을 만들고 풀었다. 남긴 찜은 결과 문서에 적는다.
2. Android 에뮬레이터·실서버에서 F1~F3·A15·A17·A29 응답을 임시 로그로 받았다. 로그는 커밋 전에 지운다.
3. 필드 대조표(결과 문서): F1 `likes[]` 모든 칸, F2·F3 `likeCount`·`trackId`, 화면 01·01-1·02·02-1·03·04·04-1·06, 신청 구분 바꾸기, 월드컵 출퇴근(A29).
4. 앱 다시 열기(완료 기준 3).

### 2차: 대조로 나온 것 고치기

5. **월드컵 대결 카드 금액 잘림(고침).** `components/WorldCupDuelCard.tsx`: F1 `rentRange`처럼 긴 금액이면 월 임대료가 카드 밖으로 잘렸다. 칸에 `flexShrink: 1`을 줘 줄바꿈한다.
6. **가격표에 주택형이 없는 공고의 찜(BE·명세·FE).** N-LH-0000061206은 A17 행이 `houseType: null` 하나뿐(금액 미기재)이라 F2 주소의 `{houseType}`을 만들 수 없어 찜이 막힌다. BE F2는 공급 배정(`supply_allocation`)의 주택형으로 확인하므로, 그 주택형을 FE에 내려 준다.
   - BE `backend/src/main/java/com/oinkoink/domain/notice/application/dto/response/RecruitUnitsResponse.java`: `Unit`에 `List<String> houseTypes`(그 모집단위의 배정 주택형, 배정 순서, 중복 제거)
   - BE `backend/src/main/java/com/oinkoink/domain/notice/application/NoticeDetailService.java` `toUnit`: 이미 모은 그 모집단위 배정(`trackId`를 주면 그 신청 구분만)에서 `houseType`을 뽑는다. F2가 받는 주택(`CurrentHousesService`)과 같은 기준이다
   - BE 테스트 `backend/src/test/java/com/oinkoink/domain/notice/application/NoticeDetailServiceTest.java`: 배정 주택형이 나오는지, 신청 구분으로 걸러지는지, 같은 주택형이 한 번만 나오는지
   - 명세 `docs/api/notice-analysis-api.md`: A15 응답 예·필드 표에 `houseTypes`, 변경 이력 한 줄, F1~F3 FE 연동 메모 「01 하트 누름」 행의 주택형 출처를 A15 `houseTypes`로 바꾼다(A17은 시트의 면적·금액 표시용)
   - FE `frontend/src/features/announcementDetail/types.ts`·A15 mock: `houseTypes`
   - FE `frontend/src/features/houseLike/likeEntry.ts`·`hooks/useHouseLikes.ts`·`components/HouseLikeButton.tsx`: 하트를 누르면 주택형 목록은 A15 `houseTypes`로 만들고, 면적·금액은 A17 행에서 같은 주택형을 찾아 붙인다(없으면 비움). 단지 카드(`HousingTab.tsx`)와 주택 상세(`HousingDetailScreen.tsx`)가 그 단지의 `houseTypes`를 넘긴다
   - FE 테스트 `likeEntry.test.ts`: A17에 주택형이 없을 때도 A15 주택형으로 목록이 나오는지
7. **카드 제목을 기획대로 「단지 · 주택형」(11/11 결정).** 기획(-538 「단지 × 공급유형」, Figma 09 04 「강동리엔파크 14단지 · 36㎡」·04-1 「방화스카이포레 · 전용 29㎡」)은 제목으로 주택형을 가르는데, 594 구현은 F1 실제 전용면적(`exclusiveAreaM2`, 예 29.09)을 붙여 면적이 없는 공고(실서버 과천 S12)는 「B04-1」만 남고, 면적이 같은 주택형은 제목이 같아졌다.
   - `worldCup.ts` `getHouseTitle`: 늘 「단지 · 주택형」. 주택형이 숫자뿐이면 「29㎡」, 그 밖은 원문(「16A」·「29S」). 대결 카드·저장 확인·저장 완료·06 상자가 쓴다(+테스트)
   - `screens/WorldCupScreen.tsx` 04 시작 카드: 제목을 `getHouseTitle`로(두 줄까지), 아래 줄은 자치구만
   - 실제 전용면적은 저장 확인의 「전용면적」 줄에 그대로 둔다
8. 결과 문서 `docs/result/frontend/S15P31A303-560-house-like-connect.md`에 2차 내용을 더한다.

## 검증 — 단계 → 확인 방법

- FE 정적 검사 → `frontend/`에서 `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test -- --ci`
- BE → `backend/`에서 `./gradlew test`(Windows는 UTF-8 설정 필요, -207 메모)
- FE mock → 시작·대결 카드 제목이 「단지 · 주택형」으로 구분되는지. A17 주택형이 없는 단지 mock에서 하트를 누르면 A15 주택형으로 찜이 되는지(1개면 바로, 2개 이상이면 시트)
- 실서버(BE 배포 뒤) → N-LH-0000061206 단지 하트로 찜·풀기, F1에 그 찜이 나오는지. 과천 S12 대결 카드 제목에 주택형이 보이는지
- BE 배포 전에는 실서버로 6번을 볼 수 없다. 배포 전 MR이면 결과 문서에 「실서버 확인은 배포 뒤」로 적고 완료 기준을 미충족으로 남긴다

## 하지 않을 것

- F4~F6 저장한 주택·신청 관리 저장됨 카드·B2 `house` 대조(-561)
- 월드컵 대진·어필 한 마디 규칙 변경, 화면 디자인 변경(594 범위)
- 주택형 없이 단지 단위로 찜하기(찜 단위 「단지 × 주택형」 -538 결정을 바꾸지 않는다)
- 대조 중 본 이 티켓 밖 문제(결과 문서에만 적는다): 실서버 429(공고 3개쯤 빨리 넘기면 주택 탭이 「잠시 문제가 생겼어요」), 단지 지도가 다른 공고 위치에 머무름(A28), SH428 내 분석 「(nullundefined 유효)」, 공고 상세가 처음에 `trackId` 없이 A15·F1을 한 번 더 부름

## 열린 질문

1. **실서버 테스트 찜(11/11 허락).** 개발 서버 테스트 계정으로 찜을 만들고 푼다. 저장(F4)은 06·찜 풀기 확인 창을 보려고 한 번만 했다.
2. **월드컵 출퇴근(A29, 11/11 결정: 560에 넣음).** 실서버로 확인했다.
3. **BE 수정(11/11 결정: 이 티켓에서 함).** A15 `units[]`에 `houseTypes`를 더한다. F2가 받는 주택형과 같은 장부(배정)에서 나와 404도 줄고, 찜 단위를 바꾸지 않는다.
4. **카드 제목(11/11 결정: 기획대로).** 면적과 상관없이 늘 「단지 · 주택형」으로 보인다. 백엔드는 F1 `houseType`을 주고 있고, FE 제목 함수가 쓰지 않던 것이다.
5. **MR 시점(11/11 결정).** BE·FE를 한 MR로 올리고, 6번 실서버 확인은 머지·배포 뒤 결과 문서 보충으로 한다.
