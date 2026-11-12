# S15P31A303-699 — [FE][COM] 공통 컴포넌트를 홈 기준으로 고치기

## 티켓·완료 기준

- 티켓: [S15P31A303-699](https://ssafy.atlassian.net/browse/S15P31A303-699)
- 브랜치: `refactor/S15P31A303-699-common-components` (`origin/develop` e3c70cd6에서 분리)
- 완료 기준(Jira):
  - [ ] ChoiceRow: 회색 동그라미를 없애고 고른 줄만 하늘 바탕 + 굵은 남색 + ✓
  - [ ] SearchField: 높이 44, 둥근 Full, Lucide 검색 아이콘, Body/16 Regular
  - [ ] 진행 단계 팝오버(ProgressEditMenu): Selectable Row(P1) 모양, 오른쪽 맞춤, 진행·종료 사이 구분선
  - [ ] 안내 박스: 할 일이 있으면 하늘(color/bg/info), 읽기만 하면 연회색. 제목 Body/14 Bold · 본문 Caption/12 Regular · 링크 Caption/12 Bold + 화살표
  - [ ] EmptyState: 카드 + 보조 버튼 모양(E4)
  - [ ] 선택 칩(지우기) 컴포넌트
  - [ ] 바뀐 컴포넌트를 쓰는 화면을 웹 mock에서 확인한다

크기: 큼. 공용 컴포넌트 여섯 가지와 그것을 쓰는 화면에 영향이 간다.

## 왜 필요한가

- Figma Components를 홈 기준으로 고쳤다(Choice Row·Search Field·Info Card, 새 「홈 기준 컴포넌트 · 11/11」 `2021:1043`). 코드 공통 컴포넌트가 아직 예전 모양이다.
- 회색 동그라미 선택 표시가 ChoiceRow·온보딩 OptionRow·유형 선택 시트 세 곳에 따로 있다. 고른 것만 보이는 규칙(Foundations 07)으로 맞춘다.
- -700(관심 지역)·-701(홈)이 이 컴포넌트를 쓴다.

## 할 일 — 파일 단위

### 선택 줄 (회색 동그라미 → ✓)

- `frontend/src/components/ChoiceRow.tsx`: Figma 「Selectable Row」와 같게.
  - 동그라미 이미지를 빼고, 고른 줄만 `check` 16 아이콘(남색)을 오른쪽에 둔다.
  - `menu`(팝오버 안): 높이 42 → 44, 모서리 6 → 10, 고른 줄 하늘 바탕(`surfaceSelected`) + Body/14 Bold 남색. 지금은 고른 줄 바탕이 없다.
  - `list`(시트 목록): 높이 46 → 44, 모서리 8 → 12. 바탕·글자 규칙은 그대로(연회색, 고르면 하늘 + 굵은 남색).
  - 글자는 Body/14 그대로 둔다(열린 질문 1).
- `frontend/src/features/onboarding/components/OptionRow.tsx`(Figma Choice Row `4:25`): 동그라미를 빼고 고른 줄만 `check` 20. 높이·글자(16)는 그대로.
- `frontend/src/features/announcementDetail/components/TrackSelectSheet.tsx`: 유형 줄의 동그라미를 빼고 고른 줄만 `check` 20.
- `frontend/assets/icons/choice-on.svg`·`choice-off.svg`: 쓰는 곳이 없어지면 지운다.

### 진행 단계 팝오버

- `frontend/src/components/ProgressEditMenu.tsx`: 줄은 위 ChoiceRow `menu`를 그대로 쓴다. 바깥 여백 8 → 6, 연한 테두리(`border`) 1, 구분선 좌우 6 여백.
- `frontend/src/theme/spacing.ts`: `sizes.popoverWidth` 216 → 160(Figma P1), `choiceRowCompactHeight` 42 → 44, `choiceRowHeight` 46 → 44, `choiceDot` 삭제.

### 검색창

- `frontend/assets/icons/lucide/search.svg`(Lucide, -698과 같은 방식)와 `Icon`에 `search` 추가.
- `frontend/src/components/SearchField.tsx`: 모서리 12 → `full`, 돋보기를 `Icon search` 20(`iconInactive`)으로. 높이 44·글자 Body/16은 -697에서 맞췄다. 지우기 버튼은 그대로.

### 안내 박스

- `frontend/src/components/InfoBox.tsx`(새 파일): `tone`(`info` 하늘 = 할 일 있음, `neutral` 연회색 = 읽기만), 모서리 12, 여백 14·16, 줄 간격 4. 제목(Body/14 Bold)·본문(Caption/12 Regular)을 받거나 `children`을 받는다.
- `frontend/src/features/onboarding/components/InfoCard.tsx`: 그라데이션을 빼고 `InfoBox tone="info"`로 그린다(Figma Info Card를 단색으로 바꿈).
- `frontend/src/features/multipleApplication/components/MultipleApplicationNoticeRow.tsx`(중복신청 안내, 홈·신청 관리·신청 상세·공고 상세가 같이 씀): 상자를 `InfoBox tone="info"`로, 모서리 10 → 12. 문장 Caption/12 Regular, 링크 둘 다 Caption/12 Bold 남색 + 화살표(-698 `LinkLabel`).

### 빈 상태

- `frontend/src/components/EmptyState.tsx`: `size="card"`를 더한다. 흰 카드(모서리 20, 여백 20), 가운데 정렬 제목 Body/16 Bold · 설명 Body/14 Regular, 버튼은 카드 너비의 연회색 보조 버튼(Figma E4). 기존 `screen`·`inline`은 그대로. 홈에 붙이는 건 -701.

### 선택 칩

- `frontend/src/components/RemovableChip.tsx`(새 파일): 하늘 바탕(`bgInfo`), 둥근 Full, Body/14 Bold 남색 + `x` 14. 누르면 뺀다(`accessibilityLabel`「○○ 빼기」).
- `frontend/src/components/InterestRegionSheet.tsx`: 고른 지역 칩을 `RemovableChip`으로.

### 문서

- `frontend/src/components/README.md`: InfoBox·RemovableChip·ChoiceRow 규칙 한 줄씩.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run lint`, `npx tsc --noEmit`, `npx prettier --check`, `npm test` (`frontend/`)
- 웹 mock(375×812)
  - 진행 단계 팝오버: 홈 내 공고 카드·신청 관리 카드·신청 상세(종료 기록 포함)에서 열어 폭 160, 고른 줄 하늘 + ✓, 넘침 없음
  - 시트 목록: 관심 지역 시트(칩·시군구 줄), 신청 등록 선택 시트, 서류 상태 시트
  - 유형 선택 시트(공고 상세), 공고 검색(검색창)
  - 중복신청 안내: 홈 카드·신청 관리 카드
  - 온보딩 OptionRow·InfoCard는 웹 mock에서 열 수 없으면 실행 불가로 기록

## 하지 않을 것

- 관심 지역을 전체 화면으로 바꾸기·지역 순서(-700)
- 홈 화면에 새 빈 상태·안내 박스 붙이기, 모션(-701)
- 버튼(`Button`) 모양 변경

## 열린 질문

1. **ChoiceRow 글자 크기:** 코드 ChoiceRow는 시트·팝오버용이라 Figma 「Selectable Row」(Body/14, 44px)에 맞추려고 해요. Figma 「Choice Row」(Body/16, 56px)는 온보딩 OptionRow 쪽이에요. 이렇게 나눠도 될까요?
2. **팝오버 폭 160:** 종료 기록의 「현재 상태 모름」·안내 한 줄까지 160에 들어가요. 안내 한 줄은 두세 줄로 줄바꿈될 수 있어요.
