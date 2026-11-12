# src/components

도메인과 무관하게 여러 화면에서 재사용하는 UI 컴포넌트를 둔다. 예: `Button`, `Badge`, `EmptyState`, `TopBar`.

- 둘 것: props만으로 동작하는 순수 UI 컴포넌트.
- 두지 말 것: 특정 도메인(공고·회원 등)의 데이터를 직접 조회하는 컴포넌트. 그것은 `features/<도메인>/components/`에 둔다.
- 컴포넌트 이름은 `PascalCase`, 파일명은 컴포넌트 이름과 같게 한다.

## 바텀시트

바텀시트는 새 라이브러리 없이 공통 틀 `components/SheetModal`로 만든다. 뒤 어두운 막(`colors.overlay`)은 서서히 어두워지고 시트만 아래에서 올라온다(`Modal animationType="slide"`는 막까지 같이 올라와 쓰지 않는다). 시트 모양은 `sheetStyle`로 각 시트가 정하고, 시트 안 닫기 버튼은 `children`으로 넘겨받는 `close`를 불러 닫힘 애니메이션을 보인다. 예: 근거 시트(`features/evidence/components/EvidenceSheet`), 신청 유형 시트(`features/announcementDetail/components/TrackSelectSheet`). 내용이 많아 화면 전체를 덮는 것은 `transparent` 없이 전체 화면 `Modal`로 띄운다. 공고 목록 필터 시트는 아래에서 올라오고(`slide`), 관심 지역 선택(`components/InterestRegionSheet`)은 꽉 찬 페이지라 페이드(`fade`)로 바뀐다. 시트는 열 때마다 새로 그려 닫으면 고르던 값을 버리고, 확정 버튼을 눌러야 화면에 반영한다.

## 아이콘

아이콘은 글자(×·›·‹·✓·⌄·⌃·−)로 그리지 않고 `components/Icon`을 쓴다(S15P31A303-698). 원본은 Lucide SVG(ISC, `assets/icons/lucide/LICENSE`)이고 Figma 「Icons · Lucide」(`1966:60`)와 같다. 새 의존성 없이 `expo-image`로 그리고 `tintColor`로 색을 바꾼다.

- 크기: 시트 닫기·뒤로 24, 이동 화살표 20, 줄 끝·펼치기·체크 16, 글자 옆 링크 14.
- 선 두께: 기본 2, 작은 링크 화살표(`chevron-*-bold`) 2.5. 새 아이콘은 lucide-static의 SVG를 `stroke="#000000"`으로 바꿔 넣는다.
- 「공고문에서 보기 ›」 같은 글자 링크는 `components/LinkLabel`을 쓴다. 화살표는 글자색을 따른다.
- 아이콘은 화면 낭독기에서 숨긴다. 누르는 버튼이면 버튼에 `accessibilityLabel`을 단다.

## 선택·안내 컴포넌트 (S15P31A303-699)

- `ChoiceRow`: 시트·팝오버에서 하나를 고르는 줄(Figma 「Selectable Row」, 44px · Body/14). 고른 줄만 하늘 바탕 + 굵은 남색 + ✓. 온보딩의 큰 선택지(Figma Choice Row, 56px · Body/16)는 `features/onboarding/components/OptionRow`다. 회색 동그라미 선택 표시는 쓰지 않는다.
- `InfoBox`: 카드 속 안내 상자. 사용자가 할 일이 있으면 `tone="info"`(하늘), 읽기만 하면 `tone="neutral"`(연회색).
- `RemovableChip`: 고른 값을 보여 주고 ✕로 빼는 칩.
- `EmptyState size="card"`: 홈 내 공고처럼 카드 자리의 빈 상태(흰 카드 + 카드 너비 보조 버튼).
