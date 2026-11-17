# S15P31A303-795 — [FE][APP] 신청 관리를 신청 전·진행 중·종료로 나누기

## 티켓·완료 기준

- 티켓: [S15P31A303-795](https://ssafy.atlassian.net/browse/S15P31A303-795)
- 브랜치: `feat/S15P31A303-795-application-tabs`
- 기준 시안: Figma 08 신청 관리 「APP-02 신청 관리 세 탭 (신청 전·진행 중·종료) · 확정 (11/15)」(`2478:2638`)
- 완료 기준(티켓 원문 + 11/15 확정 시안으로 고친 곳은 ✎):
  - [ ] 탭 셋(신청 전·진행 중·종료)으로 나누고 F6(신청할 주택) 카드를 「신청 전」으로 옮기기
  - [ ] ✎ 신청 전 카드를 시안대로: 「신청할 주택」 줄·금액·접수 일정, 접수 상태별 주요 버튼(접수 전 「공고 일정 보기」·접수 중 「신청하러 가기」·마감 「신청 기록 남기기」), ⋮ 메뉴(공고 보기·주택 상세 보기·신청할 주택 변경·목록에서 삭제). 「준비 그만두기」는 시안의 「목록에서 삭제」로 바꾼다
  - [ ] 접수가 마감된 신청 전 카드 처리(카드는 남기고 「신청 기록 남기기」)
  - [ ] ✎ 탭별 빈 상태(신청 전은 「공고 둘러보기」, 진행 중·종료는 글자만)
  - [ ] ✎ 진행 중·종료 카드를 시안대로(카드 누르면 공고 상세, 주택·유형 줄, 「수정 ⌄」, 서류 막대 삭제, 종료 카드 ⋮ 없음)
  - [ ] ✎ 중복 신청 안내를 성격(`label`)별 줄과 안내 시트로
  - ~~기록 등록 때 주택 확인~~ · ~~같은 공고에 기록 추가 입구~~ → [S15P31A303-805](https://ssafy.atlassian.net/browse/S15P31A303-805)로 나눔(11/15 결정 1)
  - [ ] 신청 관리 쪽 문구 교체(저장됨 → 신청 전, 신청 기록하기 → 신청 기록 남기기)
  - [ ] frontend 검사(lint·format:check·typecheck·test) 통과, 웹 목 화면 확인

## 왜 필요한가

지금 신청 관리는 탭이 「진행 중·종료」 둘뿐이고, 아직 신청하지 않은 F6 카드가 진행 중 목록 맨 위에 섞여 있다. 그래서 「신청 관리는 신청 완료부터」라는 원칙이 깨져 보이고, F6 카드에는 「아직 신청 전이에요」 같은 진행 단계 문구가 남아 있다. 11/15에 세 탭 시안을 확정하면서 카드를 누르는 곳, 중복 신청 안내의 모양과 문구, 빈 화면도 함께 바뀌었다. 확정 시안대로 맞춘다.

지금 코드와 확정 시안이 크게 어긋난 곳:

| 영역 | 확정 시안 | 지금 코드 |
| --- | --- | --- |
| 탭 | 신청 전 · 진행 중 · 종료 | 진행 중 · 종료(F6 카드는 진행 중 맨 위) |
| 신청 전 카드 | 신청할 주택(주택 줄·금액)·접수 일정·접수 상태별 버튼·⋮ | 「저장됨」 배지·「아직 신청 전이에요」·다음 할 일 「신청하기」 |
| 진행 중·종료 카드 누름 | 그 공고 상세 | 신청 상세(`/applications/[id]`) |
| 진행 중 카드 | 주택 줄(14 Medium) 위·유형 줄 아래, 「수정 ⌄」, 「준비한 서류 2/8」(막대 없음) | 유형 줄만, 「수정 ⌄」, 「서류 n개 중 m개 준비」 + 막대 |
| 종료 카드 | ⋮ 없음, 주택·유형 줄 | 주택 바로보기 링크 |
| 중복 신청 안내 | 성격별 한 줄(붉은 바·남색 줄) → 안내 시트 / 진행 단계 바꾸기 | 꼬리표·문장·범위·행동 링크 여러 줄 |
| 진행 단계 막대 | 남색(#19244D) | 진회색(`textPrimary` #303844) |
| 빈 화면 | 신청 전 「공고 둘러보기」, 진행 중·종료 글자만 | 진행 중 버튼 셋, 신청 전 없음 |

## 할 일 — 파일 단위

경로 앞 `frontend/src/`는 생략한다.

### 커밋 1. 탭 셋

- `features/housingApplication/types.ts`: 화면 탭 `ApplicationListTab = 'BEFORE' | 'ACTIVE' | 'CLOSED'`를 B2 `ApplicationScope`와 따로 둔다(B2에는 `BEFORE`가 없다).
- `features/housingApplication/components/ApplicationTabs.tsx`: 탭 셋.
- `features/housingApplication/screens/ApplicationListScreen.tsx`: 신청 전 탭은 F6만, 진행 중·종료는 B2만 그린다. F6 카드를 진행 중에 섞던 부분을 지운다. `?scope=CLOSED`로 들어오던 길은 `?tab=`으로 바꾸되 `scope=CLOSED`도 받는다(상세 화면의 `goToClosedTab`).
- 처음 열 탭: 진행 중 기록이 있으면 진행 중, 없고 신청 전이 있으면 신청 전(결정 4).

### 커밋 2. 신청 전 카드

- `features/housingApplication/components/SavedHouseCard.tsx`: 시안 `2478:2643`대로 다시 그린다. 공고명·⋮ / 「신청할 주택」 / 주택 줄(단지명 · 주택형) / 금액 줄 / 접수 일정 · D-day / 접수 상태별 주요 버튼. 카드 어디를 눌러도 공고 상세(주택 줄도 따로 누르지 않는다).
- `features/housingApplication/hooks/useSavedHouseCardDetail.ts`(새 파일): 카드마다 접수 상태·신청 URL(A14)과 단지명·금액(F1)을 받는다. F6에 이 값이 없어서다(결정 2).
- `features/housingApplication/components/SavedHouseMenu.tsx`(새 파일): ⋮ 팝오버(공고 보기 · 주택 상세 보기 · 신청할 주택 변경 · 목록에서 삭제). 「목록에서 삭제」는 확인 창 「신청 전 목록에서 삭제할까요?」 뒤 F5, 찜은 남긴다.
- 주요 버튼은 796에서 만든 `features/houseLike/savedHouseSheet.ts` `getSavedHouseNextStep`·`navigation.ts` `openSavedHouseNextStep`을 쓴다. 「신청 기록 남기기」는 `/applications/new?noticeId=`로 공고를 고정해 연다(지금은 `noticeId` 없이 연다).
- `app/announcements/[id].tsx`·`features/noticeDetail/screens/NoticeDetailScreen.tsx`: `tab` 파라미터(`schedule`·`housing`)로 처음 탭을 고른다. 「공고 일정 보기」와 「신청할 주택 변경」이 쓴다(지금은 받지 않는다).

### 커밋 3. 진행 중·종료 카드

- `features/housingApplication/components/ActiveApplicationCard.tsx`: 카드 누르면 `/announcements/[noticeId]`(직접 입력 기록은 공고가 없어 신청 상세 유지). 주택 줄을 유형 줄 위로·14 Medium으로, 「수정 ⌄」, 다음 할 일 줄 「10.30 (금) 마감 · 준비한 서류 2/8」(숫자 굵게, 막대 삭제), 다음 할 일 상자에 › 를 붙이고 누르면 신청 상세(할 일 화면이 생기기 전까지, 결정 1).
- `features/housingApplication/components/ClosedApplicationCard.tsx`: 카드 누르면 공고 상세, 「주택 바로보기」 링크 대신 주택·유형 줄.
- `features/housingApplication/components/StatusSteps.tsx`: 채운 막대·지금 단계 글자를 `textAccent`(#19244D)로.
- `utils/statusFlow.ts`: 「서류제출 대상」 띄어쓰기(결정 3).
- `features/housingApplication/api.ts` `toApplicationList`: 카드에 필요한 주택 줄 값(`house.houseType`)을 넘긴다.

### 커밋 4. 중복 신청 안내

- `features/multipleApplication/cardBar.ts`(새 파일): B15 한 건을 카드 한 줄로 바꾸는 순수 함수. `label`이 `FUTURE_IMPACT`·`CURRENT_RESTRICTION`이면 붉은 바, `STATUS_CHECK`이면 남색 줄.
  - 앞으로 영향(확정) 「서류를 내면 / 다른 {유형}에 신청할 수 없어요」, (가능성) 「서류를 내면 다른 {유형}에 / 신청하지 못할 수 있어요」
  - 지금 제한 「현재 같은 유형의 다른 공고에 / 신청할 수 없어요」
  - 상태 확인 「중복 신청이면 당첨돼도 취소될 수 있어요 / 상태를 등록하고 확인해 보세요」
  - {유형}은 `sameTypeNames`가 하나면 그 이름, 아니면 「같은 유형의 공고」. 모르는 코드는 줄을 숨긴다(명세 규칙 그대로).
- `features/multipleApplication/components/MultipleApplicationNoticeBar.tsx`(새 파일): 위 줄을 그린다. 붉은 바는 F 아이콘(`Icon/Alert/Triangle Filled`), 남색 줄은 Circle Alert.
- `features/multipleApplication/components/MultipleApplicationNoticeSheet.tsx`(새 파일): 「신청할 수 없는 공고가 있어요」 시트. 신청할 수 없는 유형(`sameTypeNames`, 비면 줄 숨김) · 다시 신청할 수 있는 때(`releaseEvent`·`releaseDate`) · 확인한 공고문(A8 근거 시트, 기존 `useMultipleApplicationEvidenceSheet`) · 「닫기」.
- `features/housingApplication/components/ActiveApplicationCard.tsx`: 기존 `MultipleApplicationNoticeRow` 대신 바. 붉은 바 → 시트, 남색 줄 → 진행 단계 메뉴.
- 아이콘 SVG를 `assets` 또는 기존 아이콘 모음에 더한다.

### 커밋 5. 빈 화면·문구

- `features/housingApplication/components/ApplicationListEmpty.tsx`: 신청 전 「아직 신청할 주택이 없어요 / 원하는 주택을 찾아보세요.」 + 「공고 둘러보기」, 진행 중 「진행 중인 신청이 없어요 / 실제로 신청한 공고를 기록하면 다음 할 일과 서류를 알려 드려요.」(버튼 없음, 기록은 상단 +), 종료 「아직 종료된 신청이 없어요 / 계약 완료·미선정·취소된 신청이 여기에 모여요.」.
- 신청 관리 쪽 「저장됨」·「신청 기록하기」 문구를 찾아 교체.

### 나눈 일

- 기록 등록 때 주택 확인(설계 §13)·같은 공고 기록 추가 입구(설계 §14-2)는 -805로 나눴다(결정 1).

### 테스트

- `cardBar.test.ts`: 성격·문형·`sameTypeNames` 0·1·2개, 모르는 코드.
- 신청 전 카드 접수 상태별 버튼, 탭 파라미터 해석 순수 함수 테스트.
- `ApplicationListScreen.test.tsx`: 탭 셋 전환과 신청 전 탭에서 F6만 보이는지.

## 검증 — 단계 → 확인 방법

- 커밋마다 → `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test -- --ci`를 깨끗한 worktree에서 한 번
- 세 탭 → 웹 목(`npm run web`, 목 시나리오)으로 각 탭·빈 화면을 열어 Figma `2478:2638`과 나란히 대조, 스크린샷
- 누르는 곳 → 신청 전(카드·공고 일정 보기·⋮ 네 항목·삭제 확인), 진행 중(카드·다음 할 일·붉은 바·남색 줄), 종료(카드)를 눌러 가는 화면 확인
- 중복 신청 안내 → 목 데이터로 성격 3종·문형 2종을 만들어 문구·색·두 줄 끊김 확인

## 하지 않을 것

- BE 변경(F6 필드 추가는 결정 2에 따라 따로 요청만)
- 할 일 화면(B17 독립 화면)·제출 전 확인창 — 시안이 「검토 중」 섹션(`2634:3865`)에 있어 다른 티켓으로
- 공고 상세 상태 칩(진행 단계 바꾸기·기록 삭제) — -803
- 신청 상세 화면 삭제 — 상태 확인 팝업·일정·서류 체크 등 다른 곳에서 아직 들어온다
- 홈 카드 변경(띄어쓰기는 결정 3에 따라 같이 바뀐다)

## 결정 (11/15, 추천안대로)

1. **범위**: 이 티켓은 커밋 1~5(목록 화면)만 한다. 나머지는 새 티켓으로 나눴다.
   - 공고 상세 상태 칩(진행 단계 바꾸기·기록 삭제): [S15P31A303-803](https://ssafy.atlassian.net/browse/S15P31A303-803)
   - 할 일 화면 + 서류 제출 전 확인 창: [S15P31A303-804](https://ssafy.atlassian.net/browse/S15P31A303-804)
   - 기록 등록 때 주택 확인 + 같은 공고 기록 추가: [S15P31A303-805](https://ssafy.atlassian.net/browse/S15P31A303-805)

   -803이 들어오기 전까지 종료 카드와 진행 중 카드의 다음 할 일 상자는 신청 상세로 보낸다.
2. **신청 전 카드 데이터**: 카드마다 A14·F1을 불러 채운다. 진행 중·종료 카드는 B2 `house`에 단지명이 없어 「주택형 26B」만 보인다. BE에 F6·B2 필드 추가 요청은 따로 한다.
3. **「서류 제출 대상」 띄어쓰기**: `utils/statusFlow.ts`를 고쳐 앱 전체(홈 카드·상태 확인 팝업 포함)를 띄어 쓴다. 홈 Figma도 맞춘다.
4. **처음 열 탭**: 진행 중 기록이 있으면 진행 중, 없고 신청 전이 있으면 신청 전.
5. **중복 신청 안내 시트를 타임라인으로(11/15 추가)**: 기준 시안은 Figma 08 「APP-02 중복 신청 안내 시트 · 타임라인 경우별 · ❎ → ✅ 확정 (11/15)」(`2680:4750`)이다. 이 티켓에서 바로 바꾼다.
   - 시트: 표(유형·다시 신청할 수 있는 때·확인한 공고문)를 빼고 두 단계 타임라인으로 바꾼다. 막히는 때는 토스페이스 ❎, 다시 신청할 수 있는 때는 ✅로 표시한다. 제목 옆 빨간 삼각형은 없애고, 아래에 「공고문에서 확인하기 ›」와 「닫기」를 둔다.
   - 경우별 문구: A 서류 제출 전(확정·가능성), B 서류 제출 후(확정·가능성), C 예비입주자·당첨 상태, D 공고일이 같은 동일 상품(타임라인 없이 본문), 그리고 제한 유형이 없을 때와 지역 확인이 필요할 때의 예외 문구다. 예비입주자와 당첨 상태는 카드 기록의 `status`로 가른다.
   - 카드 바: 모든 경우를 한 줄로 쓴다. 가능성 문구는 「다른 신청이 막힐 수 있어요」로 쓴다.
   - 토스페이스 `u274E`·`u2705` SVG를 원본 그대로 `assets/icons/tossface/`에 더한다. 라이선스 파일과 저작권 화면은 이미 있다.
   - 테스트: `cardBar.test.ts`에서 경우별 카드 바·제목·타임라인 단계를 확인한다.
6. **「공고문에서 확인하기」와 원문 뷰어(11/15 추가, 사용자가 이 세션에서 하기로 함)**
   - 시트의 「공고문에서 확인하기 ›」는 근거 시트를 거치지 않고 원문 뷰어를 바로 연다. 뷰어로 못 여는 근거면 근거 시트로 돌아간다.
   - 중복신청 근거 대상 제목은 「다른 공고 신청 제한」에서 「다른 공고 신청 안내」로 바꾼다. 뷰어 아래 시트 머리는 「근거 1 / 1」 대신 「공고문 내용 1 / 1」이다. 중복신청 안내일 때만 바꾸고, 자격 판정 근거는 「근거」 그대로 둔다(근거 시트가 이미 중복신청만 「관련 안내」로 쓰는 것과 같다).
   - 원문 뷰어(공용 `pdfViewerHtml`)는 형광펜으로 이동할 때 형광펜 너비가 화면을 거의 채우도록 쪽을 넓혀(최대 2.5배) 가운데로 보인다. 두 손가락으로 줄이면 쪽 전체를 볼 수 있다. 모든 근거 화면에 적용된다.
