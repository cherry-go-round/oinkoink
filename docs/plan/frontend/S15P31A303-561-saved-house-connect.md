# S15P31A303-561 — [FE][FUT·APP] 이상형 월드컵 결과 저장·변경 API 연동

## 티켓·완료 기준

- 티켓: [S15P31A303-561](https://ssafy.atlassian.net/browse/S15P31A303-561)
- 브랜치: `feat/S15P31A303-561-saved-house-connect`(worktree `.claude/worktrees/S15P31A303-561`, -560 머지 뒤 `origin/develop` cd560ae7에서 분리, 11/11 4b431e57로 옮김)
- 완료 기준:
  - [ ] 월드컵(또는 찜 1개)을 마치면 고른 주택이 저장되고 신청 관리에 「저장됨」으로 보인다
  - [ ] 「다시 고르기」로 저장한 주택이 바뀐다
  - [ ] 다시 들어와도 공고 상세 상자와 신청 관리 카드가 보인다

크기: 큼(11/11 변경). 화면·F4~F6 호출은 594(김예원)가 mock으로 만들어 두었고, 이 티켓은 실서버 대조, 대조로 나온 차이 고치기, 저장 실패 문구 나누기, 저장 취소 버튼이다. 여기에 리드 지적(찜과 신청 기록이 BE 코드에서 너무 강하게 묶임)을 기능을 바꾸지 않고 BE 코드만 정리하는 일을 더했다(11/11 결정: 561에서 함). 주 담당은 FE이고 BE는 영향 범위다. 대조 중 BE·명세 변경이 필요해지면(-560처럼) 크기를 큼으로 바꾸고 계획서를 고쳐 다시 확인받는다.

## 왜 필요한가

594에서 04-2·04-3·05·06 화면과 F4~F6 호출(`features/houseLike/api.ts`)을 만들었지만 실서버로는 보지 않았다(594 결과 문서 「실서버 F4~F6·B2 `house` 연동 확인과 오류 문구 보강은 -561」). 역할 나눔(11/11)대로 실서버 연동 확인은 이 티켓이 맡는다. -560처럼 mock에서는 안 보이는 차이(`null`인 칸, 신청 기록과 겹치는 경우)를 필드 하나씩 화면과 대조한다.

기준: 명세 「F4~F6 저장한 주택」(FE 연동 메모 -561 표), B2·B3 `house` 칸, `docs/handoff/S15P31A303-535-fe-guide.md`·`S15P31A303-608-fe-guide.md`, Jira -538 「11/09 화면 결정」, Figma 「09 고도화」 04-2~06.

## 할 일 — 파일 단위

### 1차: 실서버 대조

1. 테스트 저장 만들기(11/11 허락). -560에서 찜을 남긴 공고(N-SH428 창경궁·디에이치, N-QA13, 과천 S12)로 월드컵 → 저장 → 다시 고르기를 한다. 테스트 데이터는 남겨도 되고, 남긴 것은 결과 문서에 적는다.
2. Android 에뮬레이터·실서버에서 F1·F4·F6·B2(`scope=ACTIVE`)·B3 응답을 임시 로그로 받는다. 로그는 커밋 전에 지운다.
3. 필드 대조표(결과 문서), 명세 FE 연동 메모 표의 행 순서대로:
   - 04-2 「저장하기」 → F4 응답 `recruitUnitId`·`houseType`, 찜 1개에서 바로 온 경우
   - 04-3 → F6 그 공고 항목의 `nextSchedule`·`asOf`로 만든 「접수 마감 D-[n]」, `nextSchedule: null`이면 「접수 마감」
   - 05 진행 중 탭 → F6 `items[]` 모든 칸(`agency`·`noticeTitle`·`corrected`·`savedAt` 순서)과 저장됨 카드, B2 카드와 같은 공고가 겹치지 않는지
   - 05 「주택 바로보기 ›」 → F6·B2·B3 `house`로 02 주택 상세가 열리는지, `house: null`이면 버튼이 숨는지
   - 06 → F1 `saved: true` 찜으로 「이 공고에 저장한 주택」 상자(주택명·보증금·월세·사진)와 띠
   - 06 「다시 고르기」 → 월드컵 → F4로 저장이 옮겨지고 F6 `savedAt`이 새로 찍혀 맨 뒤로 가는지
   - 저장한 주택의 찜을 F3로 풀면 06 상자·05 카드가 사라지는지(-560에서 06은 봤음, 05는 이번에)
4. 앱 다시 열기(완료 기준 3).
5. 신청 기록과의 관계(11/11 허락: 실서버에 테스트 기록을 만든다). 저장한 공고에 신청 기록을 등록(B10)하면 F6에서 빠지는지, 기록을 지우면(B7) 그 공고가 F6에 다시 나오는지 본다. 등록 때 저장한 주택이 기록에 옮겨 적혀 B2·B3 `house`로 「주택 바로보기 ›」가 열리는지도 본다.

### 2차: 대조로 나온 것 고치기

6. 저장 실패 문구 나누기(11/11 결정). 지금 `WorldCupScreen.tsx`는 어떤 오류든 「저장하지 못했어요. 다시 시도해 주세요.」다. 다시 눌러도 계속 실패하는 두 경우를 나눈다.
   - 409 `HOUSE_NOT_LIKED`(월드컵 중 다른 곳에서 찜을 품) → 「찜이 풀린 주택이라 저장하지 못했어요」
   - 404 `HOUSE_NOT_FOUND`(재추출로 주택이 없어짐) → 「공고가 바뀌어 이 주택을 저장할 수 없어요」
   - 두 경우 모두 토스트 뒤 F1을 다시 받고 월드컵을 닫아 공고 상세로 돌아간다. 그 밖의 오류는 지금처럼 그 자리에서 다시 누른다
   - 파일: `features/houseLike/screens/WorldCupScreen.tsx`, `hooks/useSaveHouse.ts`
7. 저장 취소 버튼(F5, 11/11 결정: 만든다). 피드백을 받아 제안안대로 구현하고, FE 담당(김예원)이 나중에 따로 본다:
   - 위치: 06 「이 공고에 저장한 주택」 상자(`features/houseLike/components/HouseLikeEntry.tsx`). 「주택 바로보기 ›」·「다시 고르기」 두 버튼 아래 가운데 작은 글자 링크 「저장 취소」
   - 확인 창: 찜 풀기 확인과 같은 `DeleteConfirmDialog`. 제목 「저장을 취소할까요?」, 설명 「찜은 그대로 남아요.」
   - 누르면 F5 → F1·F6 다시 받기 → 06 상자가 01 입구 한 줄로, 신청 관리 저장됨 카드가 사라진다
   - 실패하면 토스트 「저장을 취소하지 못했어요. 다시 시도해 주세요.」
   - 05 저장됨 카드에는 두지 않는다(카드 모양이 B2 기록 카드와 같아야 해서)
   - 파일: `HouseLikeEntry.tsx`, 새 훅 또는 `hooks/useSaveHouse.ts`에 `clearSaved` 더하기, `api.ts` F5 주석, mock은 이미 있음
### 3차: 찜·신청 기록 BE 코드 결합 풀기(기능 그대로, 11/11 결정)

**기능은 바꾸지 않는다.** B10 등록 때 저장한 주택을 기록에 옮겨 적고, B2·B3 `house`로 기록 카드·신청 상세의 「주택 바로보기 ›」가 열리는 동작, API JSON, DB(`actual_target_json` 모양 `{recruit_unit_natural_key, house_type}`)는 그대로다.

지금 결합(모두 `backend/src/main/java/com/oinkoink/domain/housingapplication/`)

| 곳 | 지금 | 문제 |
| --- | --- | --- |
| B10 `application/HousingApplicationRecordService.createLinked` | 찜 표 읽기 계약 `HouseLikeQueryRepository.findSavedHouse`를 직접 부른다 | 신청 기록 등록이 찜 저장소 안을 안다 |
| `application/ApplicationRecordWriter.LinkedRecord.actualTarget`, `application/ApplicationTargetQueryRepository` | 기록의 「실제 신청 대상」 타입이 찜 VO `LikedHouse`다 | 「찜한 주택」과 「신청한 대상」이 같은 타입이라 둘이 한 개념처럼 묶인다 |
| B2·B3 `application/MyApplicationService.findHouse` | `CurrentHouses.findHouse(LikedHouse)`로 지금 주택 id를 찾는다 | 신청 목록이 찜 타입을 거쳐야 주택을 찾는다 |

둘이 실제로 같이 쓰는 것은 「재추출과 무관한 주택 키(이름표 × 주택형)를 지금 차수의 주택 id로 바꾸기」(`CurrentHouses`·`CurrentHousesService`)다. 이 공통 부품은 남기고, 찜과 신청 기록이 서로의 타입·저장소를 직접 쓰지 않게 한다.

할 일(제안, 열린 질문 2)

- `domain/AppliedHouse.java`(새): 신청 기록의 실제 신청 대상 VO(`naturalKey`, `houseType`). `LinkedRecord.actualTarget`, `ApplicationTargetQueryRepository`, `JdbcApplicationRecordWriter.toActualTarget`, `JdbcApplicationTargetQueryRepository`가 `LikedHouse` 대신 쓴다
- `domain/CurrentHouses.java`: 「찜」 전용 설명을 「지금 차수의 주택 ↔ 주택 키」로 고치고, 이름표·주택형으로 찾는 메서드를 둬 찜(`LikedHouse`)과 신청 대상(`AppliedHouse`)이 같은 기준으로 찾는다. `CurrentHousesService` 설명도 같이 고친다
- B10 옮겨 적기: `HousingApplicationRecordService`가 `HouseLikeQueryRepository`를 쓰지 않고, 저장한 주택 쪽 입구 `SavedHouseService.findAppliedHouse(memberId, noticeId)`만 부른다. 「저장한 주택 → 신청 대상」 바꾸기는 그 한 곳에만 있다
- `HouseLikeQueryRepository.findSavedHouse`: 위 메서드만 쓰게 되면 그대로 두고 설명만 고친다
- 테스트: `HousingApplicationRecordRulesTest`(옮겨 적기 확인을 새 입구로), `MyApplicationServiceTest`(`AppliedHouse`), `CurrentHousesTest`(이름표·주택형으로 찾기). 동작 확인용 `SavedHouseIntegrationTest`·`MultiNoticeHouseFlowIntegrationTest`는 고치지 않고 그대로 통과해야 한다
- 문서: `domain/README.md` housingapplication 줄, `backend/docs/애그리거트구조.mmd`에 신청 기록의 「실제 신청 대상」 VO(-674가 같은 파일을 고치므로 머지 순서 확인), ADR 0021 「복사한다」 줄에 타입 분리 한 줄(결정은 그대로)
- 하지 않음: API·DB·FE 변경, `CurrentHouses` 패키지 옮기기(-674), 찜 식별 방식 변경

8. 그 밖에 대조에서 나온 차이. 고칠 파일은 대조 뒤 이 계획서에 더하고 알린다. BE·명세 변경이 필요하면 멈추고 묻는다.
9. 결과 문서 `docs/result/frontend/S15P31A303-561-saved-house-connect.md`, `features/houseLike/api.ts` 첫 줄 주석(「F4~F6 실서버 확인은 -561이다」)을 확인 결과로 바꾼다.

## 검증 — 단계 → 확인 방법

- BE(3차) → `backend/`에서 `.\gradlew.bat build`(`JAVA_TOOL_OPTIONS=-Dfile.encoding=UTF-8`, Docker 켬). 동작 그대로인지는 손대지 않은 `SavedHouseIntegrationTest`·`MultiNoticeHouseFlowIntegrationTest` 통과와 B2·B3·B10 OpenAPI 차이 없음으로 본다
- FE 정적 검사 → `frontend/`에서 `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test -- --ci`
- 실서버(Android 에뮬레이터, 테스트 계정) → 1차 3~5번 대조표의 각 행을 화면과 응답으로 확인
- 저장 실패 문구 → mock에서 409·404를 내 문구·F1 다시 받기·공고 상세로 돌아가기 확인(실서버에서는 일부러 만들기 어려움)
- 저장 취소 → 실서버에서 06 「저장 취소」 → 확인 창 → F5 200 → 06이 입구 한 줄로, 05 저장됨 카드 사라짐, 찜(F1 `likeCount`)은 그대로

## 하지 않을 것

- 찜(F1~F3)·월드컵 대진·카드 제목·화면 디자인 변경(-560·594 범위)
- B10 요청 바꾸기
- 신청 기록의 주택 복사 빼기·「주택 바로보기 ›」 없애기(기능 변경, 11/11 하지 않기로 함)
- -560 배포 뒤 실서버 보충(N-LH-0000061206 하트, 과천 S12 카드 제목)은 -560 결과 문서에 한다. 다만 같은 날 하면 같은 대조 중에 본다
- 대조 중 본 이 티켓 밖 문제는 결과 문서에만 적는다

## 열린 질문

없음

### 정해진 것(11/11)

- 실서버 테스트 저장·신청 기록은 만들어도 되고, 남는 데이터는 신경 쓰지 않는다
- 저장 실패 문구는 409·404를 나눠 제안대로 쓴다
- 저장 취소 버튼은 제안안대로 만든다(피드백 받음, FE 담당이 나중에 따로 봄)
- 3차 구조는 제안안(신청 대상 VO `AppliedHouse` 분리 + 옮겨 적기 입구 하나 + `CurrentHouses` 공통 부품)으로 한다
- -674와의 순서는 신경 쓰지 않는다(나중에 머지되는 쪽이 rebase)
- 신청 기록 카드의 「주택 바로보기 ›」 등 기능은 바꾸지 않는다. 찜·신청 기록의 BE 코드 결합은 561 3차에서 기능을 그대로 두고 정리한다
- -560이 머지되어 `origin/develop`에서 분리했다
