# src/components

도메인과 무관하게 여러 화면에서 재사용하는 UI 컴포넌트를 둔다. 예: `Button`, `Badge`, `EmptyState`, `TopBar`.

- 둘 것: props만으로 동작하는 순수 UI 컴포넌트.
- 두지 말 것: 특정 도메인(공고·회원 등)의 데이터를 직접 조회하는 컴포넌트. 그것은 `features/<도메인>/components/`에 둔다.
- 컴포넌트 이름은 `PascalCase`, 파일명은 컴포넌트 이름과 같게 한다.

## 바텀시트

바텀시트는 새 라이브러리 없이 공통 틀 `components/SheetModal`로 만든다. 뒤 어두운 막(`colors.overlay`)은 서서히 어두워지고 시트만 아래에서 올라온다(`Modal animationType="slide"`는 막까지 같이 올라와 쓰지 않는다). 시트 모양은 `sheetStyle`로 각 시트가 정하고, 시트 안 닫기 버튼은 `children`으로 넘겨받는 `close`를 불러 닫힘 애니메이션을 보인다. 예: 근거 시트(`features/evidence/components/EvidenceSheet`), 신청 유형 시트(`features/noticeDetail/components/TrackSelectSheet`). 내용이 많아 화면 전체를 덮는 것은 `transparent` 없이 전체 화면 `Modal`로 띄운다. 공고 목록 필터 시트는 아래에서 올라오고(`slide`), 관심 지역 선택(`components/InterestRegionSheet`)과 시·군·구 하나를 고르는 지역 선택(`form/RegionSelectScreen`)은 꽉 찬 페이지라 페이드(`fade`)로 바뀐다. 두 화면은 왼쪽 시·도·오른쪽 시·군·구 두 칸(`components/RegionColumns`)을 같이 쓴다. 시트는 열 때마다 새로 그려 닫으면 고르던 값을 버리고, 확정 버튼을 눌러야 화면에 반영한다. 입력칸이 있는 시트는 `avoidsKeyboard`를 켜서 키보드 위로 올린다. 키보드 위치는 앱 루트의 `KeyboardProvider`(`react-native-keyboard-controller`)가 알려 주며, Modal 창의 키보드까지 따라가려면 앱 시작부터 켜 둬야 한다. 예: 추가 질문 시트, 자녀 추가 시트(`BottomSheet`의 `avoidsKeyboard`). 통근 장소 추가 시트는 `hooks/useKeyboardHeight`로 따로 띄운다(-746).

손잡이·제목이 있는 기본 시트는 `components/BottomSheet`다(Figma `ON 4-1-1a`). `SheetModal` 위에 손잡이(`colors.sheetHandleStatic`)·제목·아래 여백을 붙인 것으로, 자녀 추가·내 정보 저장 확인 시트가 쓴다.

## 입력 칸 (`form/`, S15P31A303-719)

온보딩·내 정보 수정·추가 질문·로그인·신청 기록 등록이 같이 쓰는 입력 칸이다. 처음엔 온보딩 화면에서 만들었다(Figma ON 화면). 날짜·금액 표기는 `utils/dateInput`·`utils/amount`를 쓴다.

- `FieldBox`·`fieldTextStyle`: 회색 테두리 입력 칸 틀. 아이디·비밀번호 칸도 이것으로 그린다.
- `DateField`(`YYYY.MM.DD`), `AmountField`(만원 단위 표기), `CountField`(숫자), `RegionField`(누르면 지역 선택 전체 화면): `FieldBox` 위에 만든 칸.
- `Checkbox`·`CheckLine`: 체크박스 네모와 체크박스 한 줄(Figma Selection Control `4:32`).
- `OptionRow`: 큰 선택 줄(Figma Choice Row, 56px).
- `YesNoCards`: 마스코트가 있는 예/아니오 카드 두 장.

온보딩 질문 정의(`features/onboarding/questions`)에 기대는 `QuestionInput`·`ChildAddSheet`는 `features/onboarding/components`에 남아 있고, 내 정보 수정·추가 질문이 거기서 가져다 쓴다.

## 아이콘

아이콘은 글자(×·›·‹·✓·⌄·⌃·−)로 그리지 않고 `components/Icon`을 쓴다(S15P31A303-698). 원본은 Lucide SVG(ISC, `assets/icons/lucide/LICENSE`)이고 Figma 「Icons · Lucide」(`1966:60`)와 같다. 새 의존성 없이 `expo-image`로 그리고 `tintColor`로 색을 바꾼다.

- 크기: 시트 닫기·뒤로 24, 이동 화살표 20, 줄 끝·펼치기·체크 16, 글자 옆 링크 14.
- 선 두께: 기본 2, 작은 링크 화살표(`chevron-*-bold`) 2.5. 새 아이콘은 lucide-static의 SVG를 `stroke="#000000"`으로 바꿔 넣는다.
- 「공고문에서 보기 ›」 같은 글자 링크는 `components/LinkLabel`을 쓴다. 화살표는 글자색을 따른다.
- 아이콘은 화면 낭독기에서 숨긴다. 누르는 버튼이면 버튼에 `accessibilityLabel`을 단다.

## 선택·안내 컴포넌트 (S15P31A303-699)

- `ChoiceRow`: 시트·팝오버에서 하나를 고르는 줄(Figma 「Selectable Row」, 44px · Body/14). 고른 줄만 하늘 바탕 + 굵은 남색 + ✓. 온보딩의 큰 선택지(Figma Choice Row, 56px · Body/16)는 `components/form/OptionRow`다. 회색 동그라미 선택 표시는 쓰지 않는다.
- `InfoBox`: 카드 속 안내 상자. 사용자가 할 일이 있으면 `tone="info"`(하늘), 읽기만 하면 `tone="neutral"`(연회색).
- `RemovableChip`: 고른 값을 보여 주고 ✕로 빼는 칩.
- `EmptyState size="card"`: 홈 내 공고처럼 카드 자리의 빈 상태(흰 카드 + 카드 너비 보조 버튼).
