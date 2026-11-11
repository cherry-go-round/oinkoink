# S15P31A303-699 — [FE][COM] 공통 컴포넌트를 홈 기준으로 고치기

## 1. 머리말

- 티켓: [S15P31A303-699](https://ssafy.atlassian.net/browse/S15P31A303-699)
- 브랜치: `refactor/S15P31A303-699-common-components`
- 계획서: [S15P31A303-699-common-components.md](../../plan/frontend/S15P31A303-699-common-components.md)
- 한 줄 요약: 선택 줄의 회색 동그라미를 ✓로 바꾸고, 진행 단계 팝오버·검색창·중복신청 안내를 홈 기준으로 맞췄다. 공통 `InfoBox`·`RemovableChip`과 빈 상태 카드 모양을 더했다.

## 2. 구조

- `frontend/src/components/ChoiceRow.tsx`: Figma 「Selectable Row」 모양(44px, 고른 줄만 하늘 바탕 + 굵은 남색 + ✓).
- `frontend/src/components/ProgressEditMenu.tsx`: 폭 160, 여백 6, 연한 테두리, 구분선 여백.
- `frontend/src/components/SearchField.tsx`: 둥근 Full, Lucide `search` 아이콘.
- `frontend/src/components/InfoBox.tsx`(새 파일): 카드 속 안내 상자(`tone` info·neutral).
- `frontend/src/components/RemovableChip.tsx`(새 파일): 고른 값 + ✕ 칩.
- `frontend/src/components/EmptyState.tsx`: `size="card"`(Figma E4) 추가.
- `frontend/src/components/Icon.tsx`·`frontend/assets/icons/lucide/search.svg`: `search` 아이콘 추가.
- `frontend/src/components/InterestRegionSheet.tsx`: 고른 지역 칩을 `RemovableChip`으로.
- `frontend/src/features/onboarding/components/OptionRow.tsx`·`frontend/src/features/announcementDetail/components/TrackSelectSheet.tsx`: 동그라미 → 고른 줄만 ✓.
- `frontend/src/features/onboarding/components/InfoCard.tsx`: 그라데이션 → `InfoBox tone="info"`.
- `frontend/src/features/multipleApplication/components/MultipleApplicationNoticeRow.tsx`: 상자를 `InfoBox`로, 링크 Caption/12 Bold 남색.
- `frontend/src/theme/spacing.ts`: `popoverWidth` 216 → 160, `choiceRowHeight` 46 → 44(42짜리 `choiceRowCompactHeight`·`choiceDot` 삭제).
- `frontend/assets/icons/choice-on.svg`·`choice-off.svg`·`search-field.svg`: 쓰는 곳이 없어 지웠다.
- `frontend/src/components/README.md`: 선택·안내 컴포넌트 규칙.

## 3. 코드

- **선택 줄 이름 정리(11/11 결정):** 코드 `ChoiceRow`(시트·팝오버 목록) = Figma 「Selectable Row」(44px · Body/14). 코드 `OptionRow`(온보딩 큰 선택지) = Figma 「Choice Row」(56px · Body/16). 두 곳 다 고른 줄에만 ✓를 둔다.
- **ChoiceRow `menu`:** 예전에는 팝오버 안 고른 줄에 바탕이 없고 진한 동그라미만 있었다. 이제 `list`와 같이 하늘 바탕을 쓰고 모서리만 10(팝오버 16 − 여백 6)이다. 두 모양 모두 44px이라 높이 토큰을 하나로 합쳤다.
- **팝오버 높이 계산:** 팝오버를 위로 띄울지 정하는 `menuHeight`를 새 여백(6)·줄 높이(44)·구분선 여백(위아래 4)에 맞춰 고쳤다.
- **InfoBox:** 「안내 카드 배경색 기준」대로 할 일이 있으면 `info`(하늘), 읽기만 하면 `neutral`(연회색). 제목·본문을 받거나 `children`을 받는다. 중복신청 안내는 꼬리표·문장·범위·링크가 있어 `children`으로 쓴다.
- **EmptyState `card`:** 홈 내 공고 자리의 빈 상태(흰 카드, 모서리 20, 가운데 글자, 카드 너비 `Button light small`). 홈에 붙이는 것은 -701.
- **유형 선택 시트:** 왼쪽 동그라미를 빼고 「추천」 옆 오른쪽에 ✓를 둔다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` (`frontend/`) | 성공(경고 0) |
| `npx tsc --noEmit` (`frontend/`) | 추적 중인 파일 오류 없음(오류는 추적하지 않는 `* 2.ts`·`components 3/` 중복 파일에서만) |
| `npx prettier --write` → 바뀐 파일 | 정렬 반영 |
| `npm test` (`frontend/`) | 71개 스위트, 871개 테스트 통과 |
| 웹 mock(375×812) 진행 단계 팝오버(신청 관리 카드) | 폭 160, 고른 줄 하늘 + ✓, 진행·종료 사이 구분선, 넘침 없음 |
| 웹 mock 중복신청 안내(신청 관리 카드) | 하늘 상자 모서리 12, 「제한 내용 확인 ›」 남색 |
| 웹 mock 관심 지역 시트 | 고른 지역 칩(하늘 + ✕), 시·군·구 줄 고른 줄만 ✓ |
| 웹 mock 공고 검색 | 둥근 검색창 + Lucide 돋보기 |
| 웹 mock 유형 선택 시트(공고 상세) | 동그라미 없이 고른 줄 「추천 ✓」 |

- 생략·실행 불가 항목과 이유:
  - 온보딩(OptionRow·InfoCard)은 이미 끝낸 계정이라 웹 mock에서 열지 못했다.
  - 종료 기록 팝오버(「그 외 종료」·「현재 상태 모름」·안내 한 줄), 신청 등록 선택 시트, 서류 상태 시트는 열어 보지 못했다.
  - `EmptyState size="card"`는 쓰는 화면이 아직 없어(-701) 화면에서 보지 못했다.
  - iOS·Android는 확인하지 않았다.
- 최신 기준 브랜치 반영 여부: `git fetch` 후 `origin/develop`(e3c70cd6)에 앞선 커밋이 없다.

## 5. 남은 것·위험

- 미충족 완료 기준: 「바뀐 컴포넌트를 쓰는 화면을 웹 mock에서 확인」 중 위 생략 항목은 확인하지 못했다.
- 남은 작업·위험:
  - 관심 지역 전체 화면·지역 순서(-700), 홈에 빈 상태 카드·모션 적용(-701).
  - `InfoBox`로 아직 바꾸지 않은 화면별 안내 상자가 남아 있다. 그 화면을 고칠 때 옮긴다.
- 전달 상태: 커밋·push·MR 전. 커밋 허락이 필요하다.
