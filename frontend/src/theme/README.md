# src/theme

색·글꼴·간격·반경 같은 디자인 상수를 둔다. 화면 흐름(IA)·공통 컴포넌트 티켓(S15P31A303-60)에서 Figma 기준으로 채운다.

- 둘 것: `colors.ts`, `typography.ts`, `spacing.ts`처럼 값만 가진 상수 모듈.
- 두지 말 것: 컴포넌트. 상수를 쓰는 컴포넌트는 `components/`에 둔다.
- 화면 코드에 색상 코드나 픽셀 값을 직접 쓰지 않고 이 폴더의 상수를 가져다 쓴다.
- 예외: 지도 마커(`features/announcementDetail/complexMap.ts`)와 안내 그림(`features/onboarding/components/HouseholdScopeGuide.tsx`)의 색은 그 파일 안 상수로 둔다.

## Figma와 맞추는 규칙 (S15P31A303-697)

- 기준은 Figma Foundations(`2:59`)와 그 안의 「07 홈 기준 규칙 · 11/11」이다.
- `textStyles`는 Figma 텍스트 스타일과 1:1이다. 새 글자 스타일이 필요하면 Figma에 먼저 올리고 같은 이름으로 더한다. Foundations에 있는 단계만 쓰고, 15·13·17px 같은 사이 크기나 SemiBold는 새로 만들지 않는다. 짝수·홀수는 따지지 않는다(Caption/11은 작아도 읽혀야 하는 글자용으로 유지). Caption/10은 달력 막대처럼 아주 좁은 곳에만 쓴다.
- 아이콘을 글자(×·›·‹·✓)로 그리지 않는다. `components/Icon`·`components/LinkLabel`을 쓴다(-698).
- `radius`: 화면 흰 면 위쪽 28 · 시트·팝업 24 · 카드 20 · 팝오버 16 · 카드 속 상자 12 · 팝오버 안 줄 10 · 칩·검색창 `full`. 2~8은 막대·체크칸·점 같은 작은 요소에만 쓴다.
