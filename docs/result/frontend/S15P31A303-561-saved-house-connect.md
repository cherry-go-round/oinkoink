# S15P31A303-561 — [FE][FUT·APP] 이상형 월드컵 결과 저장·변경 API 연동

## 1. 머리말

- 티켓: [S15P31A303-561](https://ssafy.atlassian.net/browse/S15P31A303-561)
- 브랜치: `feat/S15P31A303-561-saved-house-connect`(worktree `.claude/worktrees/S15P31A303-561`, `origin/develop` 4b431e57 기준)
- 계획서: [S15P31A303-561-saved-house-connect.md](../../plan/frontend/S15P31A303-561-saved-house-connect.md)
- 한 줄 요약: 실서버(`https://oinkoink.kr/api`)에서 저장(F4)·다시 고르기·저장 취소(F5)·저장한 주택 목록(F6)과 신청 기록의 「주택 바로보기 ›」(B2·B3 `house`)를 화면과 응답으로 대조했어요. 차이는 없었고, 세 가지를 더했어요. ① 저장 실패 문구를 「찜이 풀림(409)」·「공고가 바뀜(404)」·그 밖으로 나누고 앞의 둘은 월드컵을 닫음 ② 06 상자에 「저장 취소」 링크 ③ 리드 지적대로 찜과 신청 기록이 BE 코드에서 서로의 타입·저장소를 직접 쓰지 않게 정리(기능·API·DB 그대로).

## 2. 구조

| 파트 | 파일 | 바뀐 것 |
| --- | --- | --- |
| FE | `houseLike/worldCup.ts`(+테스트) | `getSaveErrorNotice`: F4 실패 안내 문구와 월드컵을 닫을지 |
| FE | `houseLike/screens/WorldCupScreen.tsx` | 저장 실패 문구를 경우별로, 409·404면 F1을 다시 받고 토스트 뒤 닫기 |
| FE | `houseLike/components/HouseLikeEntry.tsx` | 06 상자 아래 「저장 취소」 링크와 확인 창, 실패 토스트 |
| FE | `houseLike/hooks/useSaveHouse.ts` | `clearSaved`(F5 뒤 찜·저장 목록 다시 받기) |
| FE | `announcementDetail/components/housing/HousingTab.tsx` | 06 상자에 토스트 함수 넘기기 |
| FE | `houseLike/api.ts` | F5 주석(이제 부르는 곳이 있음) |
| BE | `housingapplication/domain/AppliedHouse.java`(새) | 신청 기록의 실제 신청 대상 VO(이름표 × 주택형) |
| BE | `domain/CurrentHouses.java` | 찜·신청 대상 둘 다 같은 기준으로 지금 주택을 찾는 `findHouse(AppliedHouse)` |
| BE | `application/SavedHouseService.java` | `findAppliedHouse`: B10 때 옮겨 적을 저장한 주택을 내주는 한 곳 |
| BE | `application/HousingApplicationRecordService.java` | 찜 저장소(`HouseLikeQueryRepository`) 대신 `SavedHouseService.findAppliedHouse` |
| BE | `ApplicationRecordWriter`, `ApplicationTargetQueryRepository`, `JdbcApplicationRecordWriter`, `JdbcApplicationTargetQueryRepository`, `MyApplicationService` | 실제 신청 대상 타입을 `LikedHouse` → `AppliedHouse` |
| BE | `CurrentHousesService.java` | 설명(찜과 신청 기록이 같이 쓰는 부품) |
| BE 테스트 | `HousingApplicationRecordRulesTest`, `CurrentHousesTest` | 새 입구로 옮겨 적기 확인, `AppliedHouse` 찾기 |
| BE 문서 | `domain/README.md`, `backend/docs/애그리거트구조.mmd`, ADR 0021 | 실제 신청 대상 VO와 타입 분리 보충(결정은 그대로) |

## 3. 코드

- **저장 실패 문구.** 594 구현은 어떤 오류든 「저장하지 못했어요. 다시 시도해 주세요.」였어요. 월드컵 중 다른 곳에서 찜을 풀었거나(409 `HOUSE_NOT_LIKED`) 재추출로 주택이 없어지면(404 `HOUSE_NOT_FOUND`) 다시 눌러도 계속 실패해요. 그래서 이 둘은 「찜이 풀린 주택이라 저장하지 못했어요」·「공고가 바뀌어 이 주택을 저장할 수 없어요」로 알리고, F1을 다시 받은 뒤 토스트가 사라지면 월드컵을 닫아 공고 상세로 돌아가요. 앱에 전역 토스트가 없어 바로 닫으면 문구가 안 보이므로, 토스트가 사라질 때 닫고 그동안 「저장하기」를 막았어요. 판단은 순수 함수 `getSaveErrorNotice`에 두고 테스트했어요.
- **저장 취소.** 피드백을 받아 제안안대로 06 상자 버튼 아래 가운데 작은 밑줄 링크로 두었어요. 찜 풀기 확인과 같은 `DeleteConfirmDialog`(「저장을 취소할까요? / 찜은 그대로 남아요.」)를 쓰고, 성공하면 F1·F6을 다시 받아 06 상자가 입구 한 줄로, 05 저장됨 카드는 사라져요. 05 카드에는 두지 않았어요(B2 기록 카드와 모양을 맞춤). FE 담당(김예원)이 나중에 따로 봐요.
- **찜·신청 기록 BE 결합 풀기(동작 그대로).** 신청 기록 등록(B10)이 찜 저장소를 직접 읽고, 기록의 「실제 신청 대상」이 찜 VO `LikedHouse`였어요. 둘이 실제로 같이 쓰는 것은 「재추출과 무관한 주택 키를 지금 주택 id로 바꾸기」(`CurrentHouses`)뿐이라 그 부품만 남기고 나머지를 갈랐어요.
  - 기록 쪽 VO `AppliedHouse`를 두고, 기록 저장·조회 계약이 이것을 써요. `actual_target_json` 모양(`{recruit_unit_natural_key, house_type}`)은 그대로라 DB 변경이 없어요.
  - 「저장한 주택 → 신청 대상」 바꾸기는 `SavedHouseService.findAppliedHouse` 한 곳에만 둬요. 신청 기록은 이 입구만 알고 찜 표를 모르게 됐어요.
  - `CurrentHouses`는 `findHouse(LikedHouse)`와 `findHouse(AppliedHouse)`가 같은 비공개 메서드로 찾아 기준이 하나예요.
  - 다른 안(찜 VO를 `HouseKey` 같은 중립 이름으로 바꿔 같이 쓰기)은 찜 쪽 파일이 많이 바뀌고 -674와 더 겹쳐 고르지 않았어요.

### 필드 대조 — 실서버(테스트 계정, N-SH428 일반공급·청년)

| 화면 | API·필드 | 실서버 값 | 결과 |
| --- | --- | --- | --- |
| 04-2 「저장하기」(디에이치 아너힐즈) | F4 `PUT …/saved-house/RU-c8036b71-B08-2-01/49` | 200, `{noticeId, recruitUnitId, houseType}` | 맞음 |
| 04-3 저장 완료 | F6 그 공고 항목 `nextSchedule` | `null`(9/11 접수 끝남) | 「저장됨 · 접수 마감」 맞음 |
| 05 진행 중 탭 | F6 `items[]` `agency`·`noticeTitle`·`corrected`·`recruitUnitId`·`houseType`·`savedAt` | SH, 공고 제목, `false`, B08-2-01/49 | 맨 위 저장됨 카드, 「아직 신청 전」·「신청하기 · 접수 마감」 |
| 05 「주택 바로보기 ›」 | F6 `recruitUnitId`·`houseType` | B08-2-01/49 | 디에이치 아너힐즈 주택 상세 열림 |
| 06 상자 | F1 `saved: true` 찜 | 디에이치 49, `rent` 18,160만·72만 6,000 | 제목·금액·저장 취소 링크 맞음 |
| 06 「다시 고르기」 → 창경궁 | F4 `…/RU-c8036b71-B07-02/39`, F6 `savedAt` | 200, 새 시각(19:56) | 저장이 옮겨짐, 06은 `rentRange`로 「조건에 따라 달라요」 |
| 신청 기록 등록(B10) | F6, B2 `house` | F6 `items: []`, 기록 35 `house: {RU-c8036b71-B07-02, 39}` | 저장됨 카드 빠지고 기록 카드에 「주택 바로보기 ›」(창경궁) |
| 신청 상세(B3) | `house` | 같음 | 「주택 바로보기 ›」 보임 |
| 종료(취소·포기) | B2 종료 탭 | 같음 | 종료 카드에도 「주택 바로보기 ›」 |
| 기록 삭제(B7) | F6 | 다시 N-SH428 항목 | 저장됨 카드가 돌아옴 |
| 앱 다시 열기 | F6·F1 | 같음 | 05 카드·06 상자 그대로(완료 기준 3) |
| 06 「저장 취소」 | F5 `DELETE …/saved-house` | 200 `{success: true}` | 06 → 「찜한 주택 2개로 이상형 월드컵 하기」, 05 카드 사라짐, 찜 2개 그대로 |

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` (`frontend/`, rebase 뒤) | 성공 |
| `npm run lint` | 성공(exit 0) |
| `npm run format:check` | 성공 |
| `npm test -- --ci` | 71개 스위트, 871개 테스트 통과 |
| `.\gradlew.bat build` (`backend/`, `JAVA_TOOL_OPTIONS=-Dfile.encoding=UTF-8`, Docker 켬, rebase 뒤) | BUILD SUCCESSFUL(checkstyle·NullAway 컴파일 포함, 테스트 1652개 실패 0). 첫 실행은 Docker가 꺼져 있어 통합 테스트가 컨테이너를 못 띄웠고, Docker를 켜고 다시 돌림 |
| mock 웹(내장 브라우저 375×812) 06 「저장 취소」 | 확인 창 → 06 상자가 「찜한 주택 1개 저장하기」로, 찜 남음 |
| 실서버(Android 에뮬레이터 Expo Go) | 위 필드 대조표 전부 |

- 생략·실행 불가 항목과 이유:
  - **저장 실패 409·404 실서버**: 월드컵 중 다른 기기에서 찜을 풀거나 재추출이 일어나야 해서 일부러 만들기 어려워요. 단위 테스트(`getSaveErrorNotice`)로만 봤어요.
  - **3차 BE 정리는 실서버에 없음**: 실서버는 develop BE라 3차가 배포되지 않았어요. 동작이 같은지는 손대지 않은 통합 테스트(`SavedHouseIntegrationTest`·`MultiNoticeHouseFlowIntegrationTest`)로 봤고, 실서버 대조는 같은 동작인 지금 BE로 했어요.
  - 대조 중 F1이 한 번 502로 왔고 바로 다음 호출은 200이었어요(서버 쪽 일시 오류로 보이며 FE는 그대로 다시 받음).
- 최신 기준 브랜치 반영 여부: 11/11 `origin/develop` 4b431e57로 옮겼어요(브랜치에 커밋이 없어 fast-forward). 겹친 `CurrentHousesService.java`(-685 변경)는 이 티켓의 설명 변경만 다시 얹었고 충돌은 없었어요. 위 검사는 옮긴 뒤 결과예요.

### 테스트 데이터(실서버, 테스트 계정)

- N-SH428: 찜 2개(창경궁 39·디에이치 49) 그대로. 저장은 마지막에 F5로 비움
- 신청 기록 35(N-SH428): 등록 → 취소·포기로 종료 → 앱에서 삭제. 남은 것 없음

## 5. 남은 것·위험

- 미충족 완료 기준: 없음(세 기준 모두 실서버에서 확인)
- 남은 작업·위험:
  - 저장 취소 링크의 모양은 FE 담당(김예원)이 따로 봐요
  - -674(홍석호)가 같은 `domain/README.md`·`애그리거트구조.mmd`를 고쳐요. 나중에 머지되는 쪽이 rebase해요
  - 3차는 BE 동작이 같아 배포 뒤 확인할 것이 없어요
- 전달 상태: 커밋·push·MR 전이에요. 커밋은 승인이 필요해요.
