# S15P31A303-560 — [FE][FUT] 주택 찜 저장·해제·목록 API 연동

## 1. 머리말

- 티켓: [S15P31A303-560](https://ssafy.atlassian.net/browse/S15P31A303-560)
- 브랜치: `feat/S15P31A303-560-house-like-connect`(worktree `.claude/worktrees/S15P31A303-560`, `origin/develop` 480d0108 기준)
- 계획서: [S15P31A303-560-house-like-connect.md](../../plan/frontend/S15P31A303-560-house-like-connect.md)
- 한 줄 요약: 실서버(`https://oinkoink.kr/api`)에서 F1~F3와 월드컵 출퇴근(A29)을 필드별로 대조했어요. SH·QA·LH(정선사북·과천 S12) 공고에서 찜·풀기·시트·팝업·입구 문구·다시 열기·사진·출퇴근이 맞았어요. 대조로 나온 세 가지를 고쳤어요. ① 대결 카드 금액 잘림 ② 가격표(A17)에 주택형이 없는 공고는 찜이 막힘 → BE A15에 배정 주택형 `houseTypes`를 더하고 FE가 그걸로 주택형을 고름 ③ 같은 단지의 주택형끼리 대결하면 카드 제목이 같음 → 기획(Figma 09)대로 카드 제목을 늘 「단지 · 주택형」으로 바꿈. ②의 실서버 확인은 BE 배포 뒤에 해요.

## 2. 구조

| 파트 | 파일 | 바뀐 것 |
| --- | --- | --- |
| BE | `notice/application/dto/response/RecruitUnitsResponse.java` | `Unit`에 `houseTypes`(배정 주택형) |
| BE | `notice/application/NoticeDetailService.java` | `toUnit`이 그 모집단위 배정에서 주택형을 뽑음 |
| BE | `notice/presentation/api/NoticeDetailExamples.java` | A15 Swagger 예시에 `houseTypes` |
| BE 테스트 | `NoticeDetailServiceTest.java` | 단지형 29S 한 번, 신청 구분 거르기, 물색형 `[]` |
| 명세 | `docs/api/notice-analysis-api.md` | 변경 이력 「11/11 A15 배정 주택형 (-560)」, A15 예시·필드 표, F1~F3 FE 연동 메모 「01 하트 누름」 행·404 설명 |
| FE | `announcementDetail/types.ts`, `announcementDetail/mocks.ts` | `RecruitUnit.houseTypes`, mock 단지 3곳 |
| FE | `houseLike/likeEntry.ts`(+테스트) | `listHouseTypeOptions(houseTypes, rows)`: 주택형은 A15, 면적·금액은 A17 |
| FE | `houseLike/hooks/useHouseLikes.ts` | `listHouseTypes(recruitUnitId, houseTypes)`. A17 실패해도 주택형만으로 시트 |
| FE | `houseLike/components/HouseLikeButton.tsx`, `HousingTab.tsx`, `HousingDetailScreen.tsx` | 하트에 그 단지 `houseTypes`를 넘김 |
| FE | `houseLike/worldCup.ts`(+테스트) | `getHouseTitle`: 늘 「단지 · 주택형」(숫자뿐이면 ㎡), `getHouseTypeLabel` 추가 |
| FE | `houseLike/screens/WorldCupScreen.tsx` | 04 시작 카드 제목을 `getHouseTitle`로, 아래 줄은 자치구만 |
| FE | `houseLike/mocks.ts` | mock F2를 BE처럼 A15 `houseTypes`로 확인, F1 금액은 그 주택형 행 없으면 주택형 없는 행 |
| FE | `houseLike/components/WorldCupDuelCard.tsx` | 금액 칸 `flexShrink: 1` |
| FE | `houseLike/api.ts` | 첫 줄 주석을 확인 결과로 |

임시 응답·요청 수 로그(`src/api/client.ts`)는 확인 뒤 지웠어요(diff 없음).

## 3. 코드

- **가격표에 주택형이 없는 공고의 찜(BE·FE).** FE는 F2 주소의 `{houseType}`을 A17 `rows[].houseType`에서 골랐어요. 실서버 N-LH-0000061206은 금액 미기재 공고라 A17 행이 `houseType: null` 하나뿐이어서 요청을 만들 수 없었어요. BE F2는 공급 배정의 주택형으로 확인하므로(`CurrentHousesService`), 같은 배정에서 주택형을 뽑아 A15에 실었어요. A15 `toUnit`이 이미 그 모집단위·신청 구분의 배정을 모으고 있어 거기서 `distinct()`만 했어요. 샘플 DB에서도 A17은 29, 배정은 29S라 A17로 고르면 404였는데(명세의 「찜할 수 없는 주택형」 예) 이것도 함께 풀려요.
  - FE 시트의 면적·금액은 A17에서 같은 주택형 행, 없으면 주택형 없는 행으로 보여요. F1 금액 고르기(명세 「그 주택형 행, 없으면 주택형이 없는 행」)와 같은 기준이에요. A17이 실패해도 찜에는 주택형만 있으면 돼서, 금액 없이 시트를 보여요.
  - F2 404 처리(「찜할 수 없는 주택형」)는 재추출 등으로 생길 수 있어 그대로 뒀어요. mock 구리 59B로 계속 볼 수 있어요.
- **카드 제목(기획대로).** 과천 S12(단지 하나, 16A·26A·36A·36C)는 F1 `exclusiveAreaM2`가 `null`이라 대결 카드·저장 확인·06 상자 제목이 모두 「B04-1」이었어요. 기획(-538 「단지 × 공급유형」, Figma 09 04 「강동리엔파크 14단지 · 36㎡」, 04-1 「방화스카이포레 · 전용 29㎡」, 04-2는 따로 「전용면적 29.09㎡」)은 제목으로 **주택형**을 가르는데, 594 구현이 실제 전용면적 숫자를 붙이면서 달라졌어요. 면적이 같은 주택형(36A·36C)도 제목이 같아지는 문제가 있었어요. 그래서 제목을 늘 「단지 · 주택형」으로 바꾸고, 주택형이 숫자뿐이면(「29」) 와이어프레임처럼 「29㎡」로 보여요. 04 시작 카드도 와이어프레임처럼 제목을 「단지 · 주택형」으로 하고, 아래 줄은 자치구만 남겼어요. 실제 면적은 저장 확인의 「전용면적」 줄에 그대로 있어요. 백엔드는 `houseType`을 주고 있어 BE 변경은 없어요.
- **대결 카드 금액 잘림.** `rentRange`(창경궁롯데캐슬 「11,424만~13,440만 원」·「43만 7,000~51만 4,000원」)는 두 칸 합이 카드보다 길어 월 임대료가 잘렸어요. 칸이 줄며 줄바꿈되게 `flexShrink: 1`만 더했어요.
- **BE 가독성.** 새 칸은 기존 `toUnit` 생성자 인자 순서(배정에서 나온 `houseCount` 바로 뒤)에 두고, 왜 내리는지 한 줄 주석을 달았어요. 새 메서드·타입은 만들지 않았어요.

### 필드 대조 — F1 `likes[]`(실서버)

| 필드 | 화면에서 쓰는 곳 | 실서버 값 | mock | 결과 |
| --- | --- | --- | --- | --- |
| `likeCount` | 입구 줄·팝업 | 0·1·2·4 | 같음 | 맞음 |
| `recruitUnitId`·`houseType` | 하트 채움, F2·F3 주소 | `RU-c8036b71-B08-2-02`/`29`, `RU-b15afec4-B04-1-01`/`16A` 등 | 같음 | 맞음 |
| `name`·`regionLabel` | 카드 제목·자치구 | 과천 `B04-1`·`경기도 과천시`, 정선사북 `31A`·`null` | 값 있음 | `null`이면 자치구 없이 보임 |
| `exclusiveAreaM2` | 저장 확인 「전용면적」 줄 | SH 값 있음, QA13·과천 `null` | 값 있음 | 제목은 주택형으로 바꿔 `null`이어도 구분됨 |
| `rent` | 카드 금액 | `{deposit: 84960000, monthlyRent: null}`(SH 11단지) | 둘 다 값 | 월 「공고에서 확인」 |
| `rentRange`·`rentConditional` | 범위 + 「조건에 따라 달라요」 | 창경궁 `true` | 있음 | 잘림 고침 |
| `saved` | 06 상자·띠, 찜 풀기 확인 창 | F4 뒤 `true` | 있음 | 맞음 |
| `likedAt` | 대진 순서 | ISO 시각 | 있음 | 맞음 |
| `complex` | 출퇴근·어필·사진 | SH 11단지·디에이치·과천·정선사북 있음, 창경궁 `null` | 모두 있음 | `null` 카드는 출퇴근·말풍선 숨김 |
| `complex.nearby[].nearestDistanceM` | 어필 한 마디 | 개수 0인 종류는 `null`(지하철역 등) | 값 있음 | 비교에서 빠짐(594 규칙대로) |
| `complex.photo` | 카드 사진 | 과천 단지조감도(서명 주소 5분), SH·정선 `null` | 있음 | 사진·집 아이콘 맞음 |

### 필드 대조 — F2·F3·A29

| 항목 | 실서버 | 결과 |
| --- | --- | --- |
| F2 `PUT …/house-likes/{recruitUnitId}/{houseType}?trackId=` | 200, `likeCount` 증가(과천 시트 4개 모두 200) | 팝업 1개·2개 문구 맞음 |
| F3 `DELETE` | 200, `likeCount` 감소 | 하트 빔, 입구 줄 갱신(주택 상세에서 풀어도 같음) |
| 저장한 주택 F3 | 확인 창 → F3 → 06 상자·띠 사라짐 | 맞음 |
| `trackId` | 공고 상세에서 고른 신청 구분이 F1~F3·A17에 같이 감 | 맞음 |
| A29 `POST /me/commutes` | 월드컵 시작 때 한 번, 「직장」 기준 49분·25분·45분 | 카드 줄과 같음, 좌표 없는 카드는 줄 숨김 |

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` (`frontend/`) | 성공 |
| `npm run lint` | 성공(exit 0) |
| `npm run format:check` | 성공 |
| `npm test -- --ci` | 68개 스위트, 845개 테스트 통과 |
| `.\gradlew.bat build` (`backend/`, `JAVA_TOOL_OPTIONS=-Dfile.encoding=UTF-8`, Docker 켬) | BUILD SUCCESSFUL(checkstyle·NullAway 컴파일·테스트 포함) |
| 실서버 N-SH428: 11단지·창경궁 하트 | F2 200, 팝업 1개 → 2개 문구 |
| 실서버 월드컵 결승 | 출퇴근 49분, 창경궁 줄 없음, 금액 잘림 → 고친 뒤 줄바꿈 확인 |
| Expo Go 강제 종료 후 다시 열기 | 하트 채움 그대로 |
| 실서버 저장한 주택 찜 풀기 | 확인 창 → F3 200 → 06 상자·띠 사라짐 |
| 실서버 N-QA13 신청 유형 대학생 → 청년 | 대학생 0곳, 청년에서 F2 200 |
| 실서버 정선사북 31A 하트, 주택 상세 하트 | F2 200, 상세 하트 「찜함」, 상세에서 풀면 입구 줄 0개 문구 |
| 실서버 과천 S12 B04-1 하트 | 주택형 시트 4개(16A·26A·36A·36C), 네 개 모두 F2 200, 월드컵 4강·단지조감도 사진·출퇴근 45분, 대결 카드 제목이 둘 다 「B04-1」(→ 고침) |
| 실서버 N-LH-0000061206 하트(고치기 전) | A17 행 `houseType: null` → 「찜할 수 있는 주택형이 없어요」, F2 안 감 |
| mock(Expo Go) 구리 A-1 하트(고친 뒤) | 시트 5개가 A15 `houseTypes` 순서, 면적·금액은 A17 |
| mock(Expo Go) 수원광교를 잠깐 LH 리츠처럼(A17 주택형 없음·금액 미기재, 배정 21A·26B) | 시트 21A·26B(금액 줄 없음), 26B 찜 → 팝업 2개 → 월드컵 시작 「수원광교 행복주택 · 21A / 26B」·영통구, 결승 카드 제목 같음, 06 상자 「수원광교 행복주택 · 21A」. 확인 뒤 임시 mock은 되돌림 |

- 생략·실행 불가 항목과 이유:
  - **N-LH-0000061206 찜(고친 뒤) 실서버 확인**: BE 변경이 배포돼야 A15에 `houseTypes`가 와요. 머지·배포 뒤 이 문서에 보충해요(계획서 열린 질문 5).
  - **고친 제목 실서버 확인**: mock·단위 테스트로 봤어요. 배포 뒤 과천 S12 대결 카드로 함께 봐요.
  - **F2 404 실서버**: A15 `houseTypes`로 고르면 생기지 않아 실서버에서 볼 수 없어요. mock 구리 59B로 갈음해요.
- 최신 기준 브랜치 반영 여부: 아직 안 함. `origin/develop`이 앞서 있어 커밋 뒤 rebase하고 검사를 다시 해요.

### 테스트 데이터(실서버, 테스트 계정)

- N-SH428: 창경궁롯데캐슬(`RU-c8036b71-B07-02`/`39`)·디에이치 아너힐즈 찜 남음. 11단지 찜은 풀었음. 창경궁 저장(F4, 1회)은 찜 풀기 확인 때 함께 풀렸고 그 뒤 다시 찜만 함
- N-QA13: 강동리엔파크 11단지(`RU-QA13-gangdong-11`/`29`, 청년) 찜 남음
- N-LH-2015122300020960(과천 S12): B04-1 16A·26A·36A·36C(청년) 찜 남음
- N-LH-2015122300020995(정선사북): 31A 찜했다 풂

## 5. 남은 것·위험

- 미충족 완료 기준: SH·QA·LH(주택형 있는 공고)에서는 세 기준 모두 충족했어요. **N-LH-0000061206처럼 가격표에 주택형이 없는 공고는 BE 배포 뒤 실서버로 확인해야 충족**이에요.
- 남은 작업·위험:
  - BE 배포 뒤 실서버 확인(N-LH-0000061206 하트, 과천 S12 대결 카드 제목)
  - BE·FE를 한 MR로 올려요. 머지하면 BE가 배포되고, 이미 깔린 앱은 새 칸 `houseTypes`를 무시해 그대로 동작해요. 새 FE는 `houseTypes`가 있는 BE를 전제하므로, 배포 전 BE에 새 FE를 붙여 쓰지 않아요
- 이 티켓 밖에서 찾은 것(따로 다룸):
  - 실서버 429: Nginx `/api/` 제한(IP당 10r/s, burst 20)에 공고 상세 하나가 2초에 21~29요청을 써서, 공고를 빠르게 넘기면 걸려요. burst 100으로 올리는 것을 인프라 담당(-129 이가은)에 전달하기로 함
  - 공고 상세 단지 지도가 다른 공고 위치(평택·공주)에 머무는 경우(A28)
  - N-SH428 내 분석 추첨 단계 문구 「(nullundefined 유효)」
  - 공고 상세가 신청 구분을 알기 전에 A15·A16·F1을 `trackId` 없이 한 번 더 부름(A3 판정을 기다리지 않고 다른 탭을 먼저 보이려는 설계라 고치지 않음)
- 전달 상태: 11/11 커밋 3개(BE·명세 / FE / 문서). push·MR 전이에요. push·MR은 따로 승인이 필요해요.
