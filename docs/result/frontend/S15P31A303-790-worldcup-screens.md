# S15P31A303-790 — [FE][NTC] 주택 이상형 월드컵 화면을 확정 시안으로 다듬기

## 1. 머리말

- 티켓: [S15P31A303-790](https://ssafy.atlassian.net/browse/S15P31A303-790)
- 브랜치: `feat/S15P31A303-790-worldcup-screens`
- 계획서: [S15P31A303-790-worldcup-screens.md](../../plan/frontend/S15P31A303-790-worldcup-screens.md)
- 한 줄 요약: 월드컵 시작·대결·결승을 11/13 확정 시안대로 바꿨다. 사진을 빼고 두 주택을 같은 기준(금액·면적·출퇴근·가까운 역·주변 시설)으로 견주게 하고, 생활환경 11가지 비교 시트와 결승 저장 흐름을 더했다.

## 2. 구조

- 새 `houseLike/worldCupCompare.ts`: 가까운 역 가르기, 비교 네 줄과 차이 글자, 주변 시설 네 칸, 생활환경 11가지 묶음. 테스트 `worldCupCompare.test.ts`(12개).
- `houseLike/components/WorldCupDuelCard.tsx`: 사진·어필 말풍선 없이 이름 → 가까운 역 → 비교 네 줄 → 구분선 → 시설 네 칸으로 다시 썼다. 글자 단은 공고 상세 주택 카드(`RecruitUnitCard`)와 같게 이름 16 Bold · 금액 값 14 Bold다(Figma 시안 18/16보다 한 단 작다).
- 새 `houseLike/components/LifestyleCompareSheet.tsx`: 전체 높이 비교 시트(열 제목 고정, 묶음 다섯·줄 11개). 묶음 제목은 연회색 알약(`bgSubtle` · 모서리 6 · 좌우 10 · 위아래 4 · Caption/12 Bold)에 담고, 띠 바로 아래에 첫 줄을 붙인 뒤 묶음 사이를 32로 띄웠다(11/13 시안 A·B·C 중 C 채택, 11/14). 줄 이름과 글자 크기가 비슷해 바탕이 없으면 제목이 묻혔다. 줄 높이는 `sizes.lifestyleRow`(36)로 맞춘다.
- `houseLike/screens/WorldCupScreen.tsx`: 시작(🏆·참가 주택 줄·「주택 더 보기」), 대결(안내 Title/18·VS 가는 선·「생활환경 모두 비교하기」), 결승(박수 돼지·「내가 고른 1위」·조건 카드·「주택 상세 보기」·저장/다시 비교하기).
- `assets/images/mascot/pig-world-cup-win.png`: Figma `2338:27298`의 원본 이미지(1140×1140, 투명 배경). 프레임을 내보내면 회색(#F5F5F5) 배경이 함께 들어와서 원본 이미지로 다시 받았다.
- 신청 유형 넘기기: `NoticeDetailScreen` → `HousingTab`(새 prop `applicantType`) → `HouseLikeEntry`·`HouseLikeButton` → `openWorldCup` → 주소 → `WorldCupScreen`. 주택 상세(`HousingDetailScreen`)도 같은 값을 받아 하트에 넘긴다. `noticeDetail/routeParams.ts`에 `readApplicantType` 추가.
- `theme/spacing.ts`: `fineSpacing[18]`, `sizes.lineBadge`·`duelRowLabel`·`worldCupStartTrophy`, `worldCupMascot` 96 → 120.
- 시작 버튼은 찜 개수와 상관없이 「시작하기」다(11/13). 회차로 말하던 `getWorldCupStartLabel`을 상수 `WORLD_CUP_START_LABEL`로 바꿨다.
- 지운 것(사진이 빠져 안 쓰게 됨): `worldCup.ts`의 `getAppealText`·`findCardFloorPlan`, `components/HousePhoto.tsx`와 그 테스트.

## 3. 코드

- 비교 줄 값은 네 가지로 나뉜다: 하나로 정한 금액(차이 비교 가능) · 범위(값만) · 임대조건 행은 있는데 금액이 없으면 「공고문 확인」 · 행 자체가 없으면 「정보 없음」. 차이 글자는 양쪽 모두 숫자일 때만 적는다.
- 가까운 역은 F1 `nearby` SW8의 가장 가까운 곳 이름에서 노선을 가른다(「김포공항역 5호선」 → 배지 「5」). 1km 안에 역이 없으면 생활환경 비교 시트와 같은 말로 「지하철역 1km 밖」을 흐리게 보인다(11/13 결정, Figma 메모의 「구 동」 대신). 노선 배지 색은 서울교통공사 노선 색을 코드에 두고, 모르는 노선은 남색이다.
- 주변 시설 네 번째 칸은 신청 유형으로 가른다(신혼부부·한부모 어린이집, 그 밖 편의점). 유형을 모르면 편의점이다. 카드 칸이 좁아 버스 정류장은 Figma 대결 카드처럼 「버스」로 줄여 쓴다(시트에서는 「버스 정류장」 그대로).
- 결승 조건 카드는 대결과 같은 계산을 쓰되 자기 자신과 견줘 차이 글자가 나오지 않게 했다.
- 평은 찜 시트·주택형 탭과 같은 `calculatePyeong`(-748, ㎡ ÷ 3.3058 반올림)을 쓴다. 그래서 29.09㎡는 Figma 표기(8평)와 달리 9평으로 보인다. 화면마다 값이 달라지지 않도록 앱 기준을 따랐다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 깨끗한 worktree(HEAD + 이 변경)에서 `npm ci` | 성공 |
| `npm run lint` | 성공(exit 0) |
| `npm run format:check` (frontend 전체) | 성공 |
| `npm run typecheck` | 성공(exit 0) |
| `npx expo export --platform android` | 성공 |
| `npm test -- --ci` | 100개 묶음 · 1,068개 테스트 통과(rebase 뒤 다시 돌려 100개 묶음 · 1,073개 통과) |
| 웹 목 · 시작 | 🏆 · 「찜한 주택 3개 중 / 가장 마음에 드는 주택을 골라요」 · 참가 주택 줄(이름 + 지역 · 전용면적 · 평) · 「시작하기」 · 「주택 더 보기」 |
| 웹 목 · 대결 | 사진 없이 이름 → 가까운 역(「8 다산역 580m」) → 비교 네 줄 → 시설 네 칸(「버스 210m」), 나은 값 옆 「5㎡ 더 넓음」, VS 가는 선 |
| 웹 목 375×812 · 네 화면 높이 | 시작·대결·결승·1위 모두 스크롤 없이 한 화면에 들어간다(대결 카드 291) |
| 웹 목 360×800(S20+) · 네 화면 높이 | 네 화면 모두 스크롤 없음. 대결은 내용 740 · 자리 744다(글자 단을 낮추기 전에는 756으로 12 모자랐다) |
| 웹 목 · 생활환경 모두 비교하기 | 전체 높이 시트, 열 제목 두 단지, 교통·장보기·의료·아이·교육·그 밖의 생활 11줄, 가까운 쪽 굵게·반경 밖 「1km 밖」 |
| 웹 목 · 생활환경 묶음 제목(11/14 추가분) | 다섯 묶음 제목이 연회색 띠로 보이고, 띠 아래 첫 줄이 붙고 묶음 사이가 벌어진다 |
| 웹 목 · 결승(찜 1개로 바로 들어간 경우) | 박수 돼지 · 「내가 고른 1위」 · 단지 이름 · 조건 카드(값 없으면 「정보 없음」) · 「주택 상세 보기」 · 「신청 관리에 저장」 |

- 띠 제목까지 더한 뒤 `origin/develop` c58426d7로 rebase하고, 깨끗한 worktree(`b5a9047e` + 아래 도우미 정리)에서 다섯 검사를 다시 돌렸다: `npm ci` 성공 · `npm run lint` 경고 0 · `npm run format:check` 성공 · `npm run typecheck` 성공 · `npm test -- --ci` 1,073개 통과 · `npx expo export --platform android` 성공(android 번들 6.1MB).
- rebase 중 `HousingDetailScreen.tsx` 수입 줄이 부딪혔다(develop의 `getRentConditionLabel`, 이 브랜치의 `ApplicantType`). 둘 다 남겼다.
- 사진 테스트를 지우면서 `worldCup.test.ts`에 쓰이지 않는 도우미(`createNearby`·`withNearby`)가 남아 lint 경고가 났다. 함께 지웠다.
- 생략·실행 불가 항목과 이유: 로컬 작업 폴더의 「… 2.tsx」 중복 파일 때문에 로컬 웹 번들이 깨져, 웹 목은 깨끗한 worktree(포트 8082)에서 봤다. 폰 확인은 다음 빌드에서. 저장 뒤 완료 시트는 이번에 바꾸지 않아 따로 보지 않았다.
- 최신 기준 브랜치 반영 여부: `origin/develop` e33327ea에서 분리했고, 11/14에 c58426d7로 rebase했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 세로 800인 폰(S20+)에서 대결 화면이 12 모자랐는데, 간격은 다른 화면과 통일해야 해서 줄이지 않고(11/13 결정) 글자 단을 낮춰 맞췄다. 카드 안 글자는 360에서도 줄바꿈이 없어 글자 수로는 높이가 줄지 않는다. 낮춘 단은 공고 상세 주택 카드(`RecruitUnitCard`)와 같은 이름 16 Bold · 금액 값 14 Bold이고, 가까운 역 줄에 겹쳐 있던 안쪽 `marginTop: 4`도 지웠다(배지와 글자가 세로 가운데로 맞는다). 카드 303·295 → 291, 화면 756 → 740이다.
- Figma 확정 프레임의 글자 단(이름 18 · 금액 값 16)은 아직 코드(16 · 14)와 다르다. 시안도 함께 고쳐야 한다.
- 평 표기는 위 3절처럼 Figma와 한 군데 다르고, 가까운 역이 없을 때 문구는 Figma 메모(「구 동」)와 달리 「지하철역 1km 밖」이다(11/13 사용자 결정).
- 남은 작업·위험: 대결 화면은 740으로 자리 744에 4만 남는다(위 12 + 안내 26 + 12 + 카드 291 + 12 + vs 18 + 12 + 카드 291 + 12 + 비교 링크 34 + 아래 20). 더 낮은 폰이 나오면 안내 문구(−38)나 시설 칸 한 줄(−30)처럼 줄 하나를 빼야 한다. 단지 이름이 길어 두 줄이 되면 그만큼 더 스크롤된다. 환승역 노선을 모두 보여 주려면 BE가 같은 역의 노선 목록을 줘야 한다(티켓 「하지 않을 것」). 월드컵 화면은 주소로 직접 들어오면 찜 1개로도 열린다(입구에서는 -769가 막는다).
- 이 비교 시트는 11/14 결정으로 다음 티켓([S15P31A303-796](https://ssafy.atlassian.net/browse/S15P31A303-796))에서 페이지로 바뀐다. 묶음 제목 띠·줄 높이는 그대로 옮겨 간다.
- 전달 상태: 커밋함(`0ad21d21` 포함 5개). push·MR은 따로 확인받는다.
