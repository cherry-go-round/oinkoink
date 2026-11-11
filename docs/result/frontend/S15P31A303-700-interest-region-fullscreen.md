# S15P31A303-700 — [FE][COM·USR] 관심 지역 선택을 전체 화면으로 바꾸고 지역 순서 정리

## 1. 머리말

- 티켓: [S15P31A303-700](https://ssafy.atlassian.net/browse/S15P31A303-700)
- 브랜치: `feat/S15P31A303-700-interest-region-fullscreen`
- 계획서: [S15P31A303-700-interest-region-fullscreen.md](../../plan/frontend/S15P31A303-700-interest-region-fullscreen.md)
- 한 줄 요약: 관심 지역 선택을 페이드로 열리는 전체 화면으로 바꾸고, 시·도는 수도권부터·시·군·구는 가나다순으로 보이게 했다.

## 2. 구조

- `frontend/src/utils/region/regionData.ts`: `PROVINCE_ORDER`(시·도 코드 순서), `compareProvinceCode`, `compareDistrictName`, `provinceEntries`를 더하고 `regionOptions`를 이 순서로 만든다. `regions.json`은 그대로.
- `frontend/src/utils/region/region.test.ts`: 순서 테스트 2건.
- `frontend/src/components/InterestRegionSheet.tsx`: 바텀 시트 → 전체 화면 `Modal`(페이드). 이름·props는 그대로라 홈·공고 목록·내 정보가 그대로 쓴다.
- `frontend/src/features/onboarding/components/RegionField.tsx`: 시·도·시·군·구를 같은 순서로.
- `frontend/src/theme/spacing.ts`: `provinceListWidth` 100 → 108, 쓰지 않게 된 `sheetTopOffset`·`searchBoxHeight`·`searchIcon` 삭제.
- `frontend/assets/icons/search-small.svg`: 쓰는 곳이 없어 지웠다.
- `frontend/src/components/README.md`: 전체 화면 모달 규칙에 관심 지역 선택(페이드)을 더했다.
- Figma(커밋 대상 아님): 확정 화면 제목을 「관심 지역 선택」으로 고침(`2012:1301`).

## 3. 코드

- **순서:** 시·도는 서울·경기·인천 → 부산·대구·대전·울산·세종·전남광주 → 강원·충북·충남·전북·경북·경남·제주. 목록에 없는 새 시·도가 생기면 맨 뒤에 코드 순서로 붙는다. 시·군·구는 `localeCompare('ko')` 가나다순이고 「OO 전체」는 화면이 맨 위에 둔다.
- **저장 값:** 화면 순서만 바꿨다. 저장·API에 쓰는 `province`·`code`는 그대로다(테스트로 확인).
- **열리는 모양(11/11 결정):** 처음에는 아래에서 올라오게 했으나, 앱 바까지 있는 꽉 찬 페이지가 시트처럼 밀려 올라와 어색해서 `animationType="fade"`로 바꿨다. 공고 목록 필터 시트(아래에서 올라옴)를 같이 맞출지는 따로 정한다.
- **전체 화면:** 앱 바(✕ · 「관심 지역 선택」) → 설명 → `SearchField` → `RemovableChip` → 시·도 / 시·군·구 두 칸(남은 높이) → 아래 고정 「N곳 적용하기」(위 얇은 선, 안전 영역 여백). 두 칸은 줄 높이 44·간격 2·위아래 여백 6을 맞춰 줄이 나란히 온다. 시·군·구는 `ChoiceRow variant="menu"`(고른 줄만 하늘 + ✓).
- **긴 시·도 이름:** 「전남광주통합특별시」는 두 줄이 되므로 시·도 줄은 최소 높이 44로 둔다. 짧은 이름은 다른 티켓에서 한다(11/11 결정).
- **문구:** 설명은 Figma대로 「살고 싶은 지역의 공고를 모아 볼게요. / 여러 곳을 고를 수 있어요.」, 검색창은 「시·군·구 이름으로 찾기」, 버튼은 「N곳 적용하기」.
- 검색·선택 규칙(`toggleRegionInSelection`, 검색 결과 목록)은 바꾸지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` (`frontend/`) | 성공(경고 0) |
| `npx tsc --noEmit` (`frontend/`) | 추적 중인 파일 오류 없음(오류는 추적하지 않는 `* 2.ts`·`components 3/` 중복 파일에서만) |
| `npx prettier` (바뀐 파일) | 통과 |
| `npm test` (`frontend/`) | 71개 스위트, 873개 테스트 통과(새 순서 테스트 2건 포함) |
| 웹 mock(375×812) 홈 지역 버튼 | 전체 화면이 페이드로 열림, 시·도 순서 전국·서울·경기·인천…, 경기 시·군·구 가나다순(경기 전체 → 가평군 → 고양시…), 두 칸 줄 맞춤, 고른 줄 ✓·칩 표시, 적용 후 홈 버튼 「경기」 |
| 웹 mock 내 정보 › 관심 지역 | 같은 전체 화면이 열리고 ✕로 닫힘 |

- 생략·실행 불가 항목과 이유:
  - 공고 목록 지역 칩에서 여는 경우는 열어 보지 않았다(같은 컴포넌트).
  - 온보딩 거주지 칸(RegionField)은 이미 끝낸 계정이라 웹 mock에서 열지 못했다.
  - 키보드가 올라온 상태(iOS·Android)는 확인하지 않았다(웹 mock은 키보드 없음).
- 최신 기준 브랜치 반영 여부: -699 머지 뒤 `origin/develop`(8cdb3baf)으로 rebase했고, 그 뒤 앞선 커밋이 없다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음(온보딩 거주지 칸은 단위 정렬만 같고 화면은 미확인).
- 남은 작업·위험:
  - 「전남·광주」 짧은 표시 이름은 다른 티켓.
  - 홈 화면 확정 디자인(-701).
- 전달 상태: 커밋·push·MR 전. 커밋 허락이 필요하다.
