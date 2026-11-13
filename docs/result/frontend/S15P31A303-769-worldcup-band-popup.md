# S15P31A303-769 — [FE][NTC] 주택 탭 월드컵 띠 통일과 찜 0·1개 팝업

## 1. 머리말

- 티켓: [S15P31A303-769](https://ssafy.atlassian.net/browse/S15P31A303-769)
- 브랜치: `feat/S15P31A303-769-worldcup-band-popup`
- 계획서: [S15P31A303-769-worldcup-band-popup.md](../../plan/frontend/S15P31A303-769-worldcup-band-popup.md)
- 한 줄 요약: 주택 탭 월드컵 띠를 찜 개수와 상관없이 🏆 「주택 이상형 월드컵」 하나로 두고, 찜 0·1개면 가운데 팝업으로 이유를 알린다. 찜 1개로 바로 저장하는 길을 없앴다.

## 2. 구조

- `houseLike/likeEntry.ts`: 띠 문구 상수(`LIKE_ENTRY_TITLE`·`LIKE_ENTRY_DESCRIPTION`), 누름 동작 `getLikeEntryAction`(0개 · 1개 · 2개 이상), 팝업 문구 `getWorldCupNeedMoreCopy`. `getLikedPopupCopy`는 찜 1개면 `primaryLabel: null`.
- `houseLike/worldCup.ts`: 단지 이름만 `getHouseName`(기존 `getHouseTitle`이 이걸 쓰고 주택형을 붙인다), 팝업 한 줄 `getHouseSummaryLine`(「영통구 · 전용 21㎡ · 6평」).
- 새 `houseLike/components/WorldCupNeedMoreDialog.tsx`: 가운데 팝업. 🏆 48 · 제목 · 설명 · (1개면) 찜한 주택 한 줄 · 버튼.
- `houseLike/components/HouseLikeEntry.tsx`: 띠를 늘 🏆·연한 남색·누를 수 있게. 0·1개면 팝업, 2개 이상이면 월드컵. 저장한 주택 상자는 그대로.
- `houseLike/components/HouseLikedSheet.tsx`: 찜 1개면 「더 둘러볼게요」 하나가 기본 버튼.
- 공용 `components/Tossface.tsx`: 크기 48 허용(한 줄).
- 테스트: `likeEntry.test.ts`(누름 동작·팝업 문구·찜 직후 시트 문구), `worldCup.test.ts`(한 줄 글자).

## 3. 코드

- 띠가 할 일은 문구와 분리해 `getLikeEntryAction`이 정한다. 화면은 2개 이상이면 `openWorldCup`, 아니면 팝업을 연다.
- 팝업 겉 틀은 기존 가운데 창(`DeleteConfirmDialog`)처럼 `Modal` + 어두운 뒤 화면이고, 치수는 Figma 그대로다(좌우 32, 모서리 24, 위 28 · 좌우 아래 20, 사이 16, 버튼 56). 버튼·뒤 화면 모두 닫기만 해서 주택 탭에 그대로 있는다.
- 찜한 주택 한 줄은 찜(F1)에 동이 없어 자치구까지만 쓴다(계획서 열린 질문, 「강동구 · 전용 36.71㎡ · 11평」 형태로 정함). 이름 줄은 Figma처럼 주택형 없이 단지 이름만.
- 찜 직후 시트 설명은 시안 줄바꿈대로 「지금 찜한 주택은 1개예요.」/「1개 더 찜하면 주택 이상형 월드컵을 할 수 있어요.」.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 깨끗한 worktree(HEAD + 이 변경)에서 `npm ci` | 성공 |
| `npm run lint` | 성공(exit 0) |
| `npm run format:check` (frontend 전체) | 성공 |
| `npm run typecheck` | 처음엔 `Tossface` 크기 48 오류 → 공용 타입에 48 추가 뒤 성공(exit 0) |
| `npx expo export --platform android` | 성공 |
| `npm test -- --ci` | 99개 묶음 · 1,063개 테스트 통과 |
| 웹 mock 375×812 · 찜 1개(수원광교) 띠 누름 | 「하나 더 찜하면 시작할 수 있어요」 팝업, 찜한 주택 「수원광교 행복주택 / 영통구 · 전용 21㎡ · 6평」, 팝업 32 · 235 · 311×342(Figma 32 · 237 · 311×342), 「하나 더 찜하기」로 닫힘 |
| 웹 mock · 찜 0개 띠 누름 | 「찜한 주택이 아직 없어요」 팝업, 「주택 둘러보기」로 닫힘 |
| 웹 mock · 첫 찜 직후 시트 | 「지금 찜한 주택은 1개예요.」 + 「더 둘러볼게요」 하나(Figma `2311:21215`) |
| 웹 mock · 찜 2개 | 찜 직후 시트 「찜한 주택 2개로 이상형 월드컵 하기」, 띠 누르면 월드컵 시작 화면 |

- 생략·실행 불가 항목과 이유: 로컬 작업 폴더의 「… 2.tsx」 중복 파일 때문에 로컬 웹 번들이 깨져, 웹 mock은 깨끗한 worktree(포트 8082)에서 봤다. 폰 확인은 다음 빌드에서.
- 최신 기준 브랜치 반영 여부: `origin/develop` d7e94c5b에서 분리했고, 커밋 전 다시 받아 봐도 d7e94c5b 그대로다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 남은 작업·위험: 월드컵 화면은 주소로 직접 들어오면 찜 1개로도 열린다(이번 범위 밖, 월드컵 화면 티켓에서). 공용 `Tossface` 크기 타입에 48을 더했다.
- 전달 상태: 커밋 전. 커밋·push·MR은 각각 확인받는다.
