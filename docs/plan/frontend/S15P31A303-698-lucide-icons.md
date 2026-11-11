# S15P31A303-698 — [FE][COM] Lucide 아이콘 도입

## 티켓·완료 기준

- 티켓: [S15P31A303-698](https://ssafy.atlassian.net/browse/S15P31A303-698)
- 브랜치: `feat/S15P31A303-698-lucide-icons` (`origin/develop` f3b468c1에서 분리)
- 완료 기준(Jira):
  - [ ] lucide-react-native 의존성을 추가한다(새 의존성이라 계획서에서 승인받는다. 라이선스 확인) — **아래 열린 질문 1에 따라 바꿀 수 있음**
  - [ ] 공통 아이콘 사용 방식(크기 24·20·16·14, 선 두께 2, 작은 화살표 2.5)을 정해 한곳에서 쓴다
  - [ ] 글자로 넣은 ×·›·‹·✓·⌄·⌃를 Lucide 아이콘으로 바꾼다
  - [ ] iOS·웹에서 아이콘이 보이는지 확인한다

크기: 큼. 공용 컴포넌트를 새로 두고 약 35개 파일의 글자 아이콘을 바꾼다.

## 왜 필요한가

- Figma는 Foundations 「07 홈 기준 규칙」에서 아이콘을 Lucide 선 아이콘(선 두께 2, 작은 화살표 2.5)으로 정했다. 컴포넌트 「Icons · Lucide」(`1966:60`)에 12개가 있다.
- 코드에는 ×·›·‹·✓·⌄·⌃·− 글자로 아이콘을 대신한 곳이 55곳 있다(주석 제외, 추적 중인 파일). 글꼴·크기에 따라 굵기와 위치가 화면마다 다르다.
- 이 작업 뒤에 공통 컴포넌트(-699)와 홈(-701)이 같은 아이콘을 쓴다.

## 방식 결정 (열린 질문 1)

| | A. `lucide-react-native` | B. Lucide SVG 파일 + `expo-image` (추천) |
| --- | --- | --- |
| 새 의존성 | `lucide-react-native` + `react-native-svg`(네이티브 모듈) | 없음 |
| 앱 빌드 | `react-native-svg`가 네이티브 모듈이라 `runtimeVersion: fingerprint`가 바뀐다. 새 EAS 빌드가 필요하고, 이미 깔린 앱에는 OTA 업데이트가 가지 않는다 | 그대로. 이미 42개 파일이 `assets/icons/*.svg`를 `expo-image`로 그리고 `tintColor`로 색을 바꾼다(예: `ScheduleTimeline`, `HomeScreen`) |
| 선 두께 | 숫자로 바꿀 수 있다 | 파일마다 고정. 2와 2.5(작은 화살표) 두 벌만 둔다 |
| 아이콘 추가 | 이름만 쓰면 된다 | Lucide에서 SVG를 받아 `assets/icons/lucide/`에 넣는다 |
| 라이선스 | ISC | ISC(Lucide 원본 SVG). 파일과 같은 폴더에 `LICENSE`를 둔다 |

- 추천: **B**. v1.1.0 릴리스(11/12) 직전에 네이티브 빌드를 새로 만들 위험 없이 같은 결과를 낸다. 쓰는 아이콘이 열 개 안팎이라 파일로 관리해도 부담이 적다.
- B로 정하면 Jira 완료 기준 1을 「Lucide SVG(ISC)를 `assets/icons/lucide/`에 두고 라이선스를 함께 둔다」로 고친다.
- 참고: Lucide 라이선스는 MIT가 아니라 **ISC**다. Figma 보드 이름 「Icons · Lucide (MIT, lucide.dev)」를 ISC로 고친다.

## 할 일 — 파일 단위 (B 기준)

### 아이콘·공용 컴포넌트

- `frontend/assets/icons/lucide/`(새 폴더): Lucide 원본 SVG. `x`, `chevron-left`, `chevron-right`, `chevron-down`, `chevron-up`, `check`, `minus`, `plus`(선 두께 2)와 작은 링크 화살표용 `chevron-right-bold`(2.5). `stroke="#000000"`으로 두고 색은 `tintColor`로 바꾼다. `LICENSE`(ISC 원문) 포함.
- `frontend/src/components/Icon.tsx`(새 파일): `<Icon name size color />`. 이름은 위 목록, 크기는 24·20·16·14만 받는다. 기본은 화면 낭독기에서 숨기고(장식), 누르는 버튼 쪽에서 `accessibilityLabel`을 단다.
- `frontend/src/components/README.md`: Icon 사용 규칙(크기·두께·색, 글자로 아이콘을 쓰지 않는다)을 적는다.

### 글자 아이콘 바꾸기 (55곳)

- 시트 닫기 `×`(7곳): `InterestRegionSheet`, `QuestionSheetLayout`, `TrackSelectSheet`, `FilterSheet`, `PlaceAddSheet`, `WorldCupScreen`, `StatusConfirmationSheet` → `x` 24
- 칩 지우기 `지역 ×`: `InterestRegionSheet` → 글자 + `x` 14
- 앞뒤 화살표 `‹`·`›`(홈·일정 탭 달·주 이동, 그날 카드 「‹ 오늘」, 뒤로): `ScheduleCalendar`, `ScheduleScreen`, `DayScheduleCard`, `PlaceholderScreen` → `chevron-left`·`chevron-right` 20(뒤로 24)
- 줄 끝 화살표 `›`(눌러서 들어가는 줄): `NoticeInfoTab`, `HouseLikeEntry`, `SavedHouseSheet`, `ScheduleDayRow` 등 → `chevron-right` 16
- 링크 글자 끝 `… ›`(「공고문에서 보기 ›」 등 약 25곳): 글자와 `chevron-right-bold` 14를 가로로 놓는다
- 펼치기·접기 `⌄`·`⌃`: `HousingDetailScreen`, `DocumentPreviewSection` → `chevron-down`·`chevron-up` 16
- 체크 `✓`: `TermAgreementList`, `DocumentChecklistScreen`, onboarding `Checkbox` → `check` 16(흰색)
- 스테퍼 `−`·`+`: onboarding `CountStepperRow` → `minus`·`plus` 20

### 토큰 정리

- `frontend/src/theme/typography.ts`: 쓰는 곳이 없어지는 `symbol18SemiBold`·`symbol20Medium`·`symbol22Regular`와 `fontFamilies.semiBold`를 지운다.
- `frontend/src/app/_layout.tsx`: SemiBold 글꼴 로딩을 지운다. `assets/fonts/Pretendard-SemiBold.otf` 파일은 두고(열린 질문 3), 지우기로 하면 함께 지운다.
- `frontend/src/theme/README.md`: `symbol*` 예외 문장을 지운다.

### Figma (커밋 대상 아님)

- 보드 이름의 라이선스 표기를 ISC로 고친다. 이번에 더하는 `minus`·`chevron-right-bold`를 컴포넌트로 더한다.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test` (`frontend/`)
- 남은 글자 아이콘 → 추적 중인 `.tsx`에서 ×·›·‹·✓·⌄·⌃·− 검색(주석 제외) 결과 0
- Icon 단위 테스트 → 이름·크기 목록 밖 값을 받지 않는지(타입), 접근성 기본값
- 웹 mock(375×812) → 홈(주 이동), 일정 탭(달 이동·그날 카드), 관심 지역 시트(닫기·칩), 공고 상세(유형 선택 시트·「공고문에서 보기」), 서류 체크(체크·펼치기), 신청 상세(「서류 체크 ›」), 알림 동의 시트, 회원가입 약관 체크
- iOS → 시뮬레이터에서 `expo-image` SVG `tintColor`가 보이는지 한 화면 이상 확인. 개발 빌드를 띄울 수 없으면 실행 불가로 기록한다

## 하지 않을 것

- 하단 탭·마스코트 등 이미 SVG/이미지로 그리는 아이콘 교체
- 아이콘을 쓰는 컴포넌트의 모양 변경(ChoiceRow 체크 표시·SearchField 등, -699)
- 홈 화면 디자인 반영(-701)

## 열린 질문

1. **방식:** B(Lucide SVG 파일 + `expo-image`, 새 의존성 없음)로 할까요? A(`lucide-react-native`)는 네이티브 모듈이 같이 들어와 새 앱 빌드가 필요해요.
2. **링크 글자 끝 `›`(약 25곳):** 「공고문에서 보기 ›」처럼 글자 안에 있던 화살표도 글자 + 아이콘으로 바꾸려고 해요. 가로 배치로 바뀌어 줄바꿈 모양이 조금 달라질 수 있어요.
3. **SemiBold 글꼴 파일:** 쓰는 곳이 없어지면 로딩은 지워요. `Pretendard-SemiBold.otf` 파일도 지울까요, 남겨 둘까요?
