# S15P31A303-748 — [FE][NTC] 주택 상세 면적 단위 ㎡ ↔ 평 바꾸기

## 티켓·완료 기준

- 티켓: [S15P31A303-748](https://ssafy.atlassian.net/browse/S15P31A303-748)
- 브랜치: `feat/S15P31A303-748-area-unit` (`origin/develop` ba883568에서 분리, -751 머지 뒤)
- 완료 기준(Jira):
  - [ ] 누르면 주택형 탭 이름이 평으로(26A → 8평A, 전용면적 ÷ 3.3058 반올림), 버튼 글자는 「⇄ ㎡」. 다시 누르면 ㎡로
  - [ ] 평면도 크게 보기 제목도 같은 단위
  - [ ] 고른 단위는 앱을 닫을 때까지 다른 주택 상세에도 유지
  - [ ] 0.15초 페이드(Figma 주석 ②), 변환 함수 단위 테스트

크기: 보통. 변환 함수 하나, 앱 안에서만 유지하는 단위 값 하나, 탭 줄 오른쪽 버튼 하나, 평면도 크게 보기 제목.

## 왜 필요한가

- 주택형 이름(26A, 36A)은 ㎡ 기준이라 평으로 생각하는 사람은 크기를 바로 알기 어렵다. 마이홈 단지정보처럼 버튼 하나로 평으로 바꿔 본다.
- Figma: 06 주택 상세 확정 섹션(`2164:5189`) 「면적 단위 버튼 · 두 상태」(`2170:6146`), A·B 화면의 탭 줄 오른쪽 버튼(`면적 단위 바꾸기`), 동작 주석 ②.

## 할 일 — 파일 단위

- `frontend/src/features/announcementDetail/areaUnit.ts`(새)
  - `toPyeong(m2)`: ㎡ ÷ 3.3058 반올림.
  - `getHouseTypeAreaLabel(label, unit, exclusiveAreaM2?)`: ㎡면 그대로. 평이면 이름 앞 숫자를 「n평」으로 바꾼다(26A → 8평A, 36 → 11평). 전용면적(A17 `exclusiveAreaM2`)이 있으면 그 값으로, 없으면 이름 앞 숫자로 센다. 앞 숫자가 없는 이름(「공통」, 호별 주택 이름)은 그대로.
  - 앱 안 단위 값: 모듈 변수 + `useSyncExternalStore`로 `useAreaUnit()` → `{ unit, toggleUnit }`. 기기에 저장하지 않으므로 앱을 다시 열면 ㎡(기본).
- `frontend/src/features/announcementDetail/areaUnit.test.ts`(새): 26A → 8평A, 36A → 11평A, 44B → 13평B, 전용면적 우선(26A + 26.37㎡ → 8평A), 소수 이름(59.9A), 묶음 이름(21A/A-1), 앞 숫자 없는 이름은 그대로, ㎡ 단위면 그대로.
- `frontend/src/features/announcementDetail/components/housing/HouseTypeTabs.tsx`: 탭 줄 오른쪽 끝에 「⇄ 평 / ⇄ ㎡」 버튼(연회색 알약, Lucide 화살표 14 + Caption/12 Bold, Figma 그대로). 탭은 버튼 왼쪽에서 가로로 넘긴다. 탭 이름·버튼 글자는 `useCrossfadeText`로 0.15초 페이드, 「동작 줄이기」면 바로 바뀜.
- `frontend/src/features/announcementDetail/screens/HousingDetailScreen.tsx`: `useAreaUnit()`으로 탭 이름을 바꿔 넘기고 버튼을 연결한다.
- `frontend/src/features/announcementDetail/components/housing/FloorPlanViewer.tsx`: 제목(「26A 평면도」)을 같은 단위로. 평면도(A30)는 전용면적이 없으므로 이름 앞 숫자로 센다.
- `frontend/src/features/houseLike/components/HouseTypeLikeSheet.tsx`·`likeEntry.ts`: 주택형 찜 시트 줄 이름을 「26A · 8평」으로(㎡ 이름은 굵게 그대로, 「· 8평」은 Medium 회색). 면적 단위 버튼과 상관없이 늘 둘 다 보인다(Figma L·M, 11/12 사용자 결정). 평은 같은 주택형 A17 행의 전용면적, 없으면 이름 앞 숫자로 센다. 앞 숫자가 없으면 이름만.
- `frontend/assets/icons/lucide/arrow-left-right.svg`(새): Lucide 원본(ISC, 같은 폴더 `LICENSE`).

## 검증 — 단계 → 확인 방법

- 정적 검사 → 깨끗한 worktree에서 CI와 같게 `npm ci` → `npm run lint` → `npm run format:check`(frontend 전체) → `npm run typecheck` → `npx expo export --platform android` → `npm test -- --ci`
- 단위 테스트 → 위 `areaUnit.test.ts`
- 웹 mock(375×812) → 주택형 여러 개 단지에서 버튼을 누르면 탭 이름·버튼 글자가 바뀌는지, Figma 「두 상태」와 좌표 대조, 다른 주택 상세로 가도 평이 유지되는지, 평면도 크게 보기 제목, 찜 시트 줄 「26A · 8평」(Figma L·M)
- 실서버(배포 뒤) → 화성 동탄 A4-1(16A), 여수 미평

## 하지 않을 것

- 단위를 기기에 저장(앱을 다시 열면 ㎡)
- 주택 상세 밖(공고 상세 「주택」 탭 카드의 「전용 36㎡」, 신청 기록 등)의 면적 표기. 찜 시트는 위처럼 둘 다 보이기만 한다
- 공급면적·계약면적 표시

## 열린 질문

- 없음. 찜 시트는 단위를 바꾸지 않고 「26A · 8평」으로 둘 다 보이기로 정함(11/12).
