# S15P31A303-195 — [FE][NTC·APP·PRE] NTC-03 Home 화면

## 티켓·완료 기준

- 티켓: [S15P31A303-195](https://ssafy.atlassian.net/browse/S15P31A303-195)
- 브랜치: `feat/S15P31A303-195-home-screen` (`origin/develop` 94f3c91에서 분리)
- 이번 범위: Figma '06 최종 Wireframes' 홈 섹션(`328:147`)의 **화면 UI만** 구현한다. API 연결은 하지 않고 타입이 정해진 목 데이터로 띄운다.
- 이번 범위의 완료 기준:
  - [ ] Figma 토큰(색·타이포·간격·모서리)을 `src/theme`에 옮긴다.
  - [ ] Noto Sans KR(400·500·700)을 로딩한다.
  - [ ] 홈 화면과 카드 컴포넌트를 구현하고, 목 데이터로 상태를 전환해 볼 수 있다.
  - [ ] 목 데이터 타입이 한 파일에 모여 있다.
  - [ ] 마스코트·기관 로고·아이콘은 Figma에서 내보낸 파일을 쓴다.
  - [ ] 주변 화면 이동은 빈 화면 또는 TODO 자리만 둔다.
  - [ ] lint·typecheck 통과, Expo로 화면이 뜨는지 확인한다.
- Jira 본문의 완료 기준 중 이번에 충족하지 않는 것: "3칸 숫자가 01 목록 결과와 같음"(API 필요), "판정 상태 변형 3종"(열린 질문 1), "'지원 가능'을 눌러 01로 감"(01은 빈 화면). 티켓은 이 작업으로 완료되지 않는다.

크기: 보통. 화면·컴포넌트 파일이 여럿 생기지만 공통 계약(API·라우팅 구조)은 바꾸지 않는다.

## 왜 필요한가

홈은 앱의 첫 화면이다. 디자인이 확정됐으니 백엔드 API(S15P31A303-247 등)를 기다리지 않고 화면을 먼저 만들어, API가 나오면 목 데이터만 응답으로 바꾸면 되게 한다. 이 과정에서 테마 토큰과 폰트도 처음 들어가므로 이후 화면 티켓이 그대로 재사용한다.

## Figma에서 확인한 홈 상태

| 상태 | 프레임 | 목 시나리오 |
| --- | --- | --- |
| 진행 중 신청 있음 · 단지형·호별형(4단계, 정정 배지, 중복신청 안내) | `284:6`, `299:20` | `inProgressComplex` |
| 진행 중 · 물색형(3단계) | `325:124` | `inProgressSearch` |
| 진행 중 · 대기자 모집(3단계) | `325:156` | `inProgressWaitlist` |
| 계약 완료 · 확인 전(축하 카드, '신청 이력으로 옮기기') | `339:271`, `339:121` | `contractCompleted` |
| 진행 중 신청 없음(확인 후 종료 보관) | `339:446` | `noApplication` |
| 스크랩만 보기 켬 | `312:67`, `312:209` | 화면 안 토글(목 일정의 `isScrapped`로 거름) |

## 할 일 — 파일 단위

### 의존성 (`npx expo install`로 SDK 57 호환 버전 설치)

- `@expo-google-fonts/noto-sans-kr`: Noto Sans KR 400·500·700. Android는 커스텀 폰트에 `fontWeight`가 적용되지 않으므로 굵기별 `fontFamily`를 쓴다.
- `expo-linear-gradient`: 상단 240px 그라데이션(Blush `#F4E5E8` → Mist `#EEF2F8`). React Native에 기본 그라데이션이 없다.
- (구현 중 추가, 사용자 확인) devDependency `eslint-import-resolver-typescript@^3.10.1`: develop의 lint 설정이 이 resolver를 쓰지만 `eslint-config-expo` 안쪽에만 설치돼 `@/` 별칭 import에서 lint가 실패한다. 루트에 설치해 해결한다. 별도 커밋으로 나눈다.
- SVG 아이콘은 이미 설치된 `expo-image`로 그린다(`react-native-svg` 추가 안 함).
- `frontend/package.json`, `frontend/package-lock.json`: 위 설치 결과.

### 테마 (`frontend/src/theme/`)

- `colors.ts`: Foundations 색 변수. `color/text/accent #19244D`, `pressed #101936`, `blush #F4E5E8`, `color/bg/info #EEF2F8`, `color/bg/subtle #F7F8FA`, `text/primary #303844`, `text/secondary #5E6774`, `text/disabled #98A0AA`, `border #E1E5EC`, `surface #FFFFFF`, `text/inverse`, `status/success #227552`·`success-bg #EAF5EF`, `status/error #BB3449`·`error-bg #FFF0F2`. 연노랑은 정의하지 않는다.
- `typography.ts`: 폰트 패밀리 이름과 텍스트 스타일(Display/40, Title/28·22·18, Body/18·16·14, Caption/12·11, Button/16의 굵기 조합). 자간은 Figma `-1%` → `fontSize × -0.01`.
- `spacing.ts`: 간격 `4·8·12·16·20·24·32·40`, 모서리 `8·12·16·20·full` 및 홈에서 쓰는 `10·14·24`(Figma 실제 값).

### 공통 컴포넌트 (`frontend/src/components/`)

- ~~`Badge.tsx`~~: 구현 중 제외. 홈 디자인에 Badge(`5:27`) 인스턴스가 없다. 정정 배지는 Badge 변형이 아닌 진한 빨강 바탕 별도 도형이라 카드 안에서 그린다. Badge는 처음 쓰는 화면 티켓에서 만든다.
- `Button.tsx`: Figma Button(`4:14`)의 Dark(남색, Button/16). 높이 56·52·44px, 눌림·비활성 상태. 홈에서는 '신청 이력으로 옮기기'와 관심 지역 시트의 'N개 지역 적용'에 쓴다.
- `ChoiceRow.tsx`(범위 변경으로 추가): Figma Choice Row(`4:25`). 시트 목록용(46px 회색 칸)과 팝오버용(42px 투명 칸).
- `BottomNavigation.tsx`: 홈·공고·신청 관리·내 정보 탭 바 **모양만**. `activeTab` prop으로 활성 표시, 누름 동작은 없다(실제 탭 구조는 S15P31A303-192).
- `PlaceholderScreen.tsx`: 아직 만들지 않은 화면의 빈 자리. 제목과 "준비 중" 문구, 뒤로 가기.

### 홈 (`frontend/src/features/home/`)

- `types.ts`: 홈에 필요한 데이터 타입 전부. `HomeData`(관심 지역, 공고 요약 3칸, 일정, 내 공고 목록), `InterestRegion`·`RegionOption`(시·도/시·군·구), `AnnouncementSummary`, `ScheduleEvent`, `MyApplication`(기관, 공급 유형 `complex | search | waitlist`, 진행 단계 목록, 진행 단계 수정 선택지·현재 선택지, 다음 일정, 정정 여부, 중복신청 안내), `NextSchedule`(확정 날짜 또는 "추후 공지"/"개별 안내" 같은 미정 문구). 나중에 API 응답 타입으로 바꿀 자리라는 주석을 단다.
- `mocks.ts`: 위 표의 시나리오 5개, 공급 유형별 진행 단계 선택지, 관심 지역 시·도 목록(서울·경기만 시·군·구). 오늘 날짜를 2026-10-28로 고정해 Figma와 같은 주가 보이게 한다.
- `region.ts`(범위 변경으로 추가): 관심 지역 이름 만들기, 선택 켜기·끄기 규칙(전국은 단독, 시·도 전체와 그 시·군·구는 함께 고르지 않음).
- `screens/HomeScreen.tsx`: 그라데이션 + Top App Bar + Hero + 흰 표면(내게 맞는 공고 / 공고 일정 / 내 공고) + 하단 탭 바. `ScrollView`로 세로 스크롤, 탭 바는 하단 고정.
- `components/HomeTopBar.tsx`: '어디살까' + 검색·알림 아이콘(누르면 TODO).
- `components/HomeHero.tsx`: 문구 + 마스코트(`pig-gentle-tilt`).
- `components/AnnouncementSummaryStats.tsx`: 접수 전 / 접수 중 / 공급계획 3칸(`color/bg/info`). 접수 전·접수 중은 공고 목록 빈 화면으로 이동, 공급계획은 Figma대로 누를 수 없음.
- `components/InterestRegionButton.tsx`: 관심 지역 버튼(`color/bg/subtle`). 누르면 관심 지역 선택 시트가 열린다.
- `components/InterestRegionSheet.tsx`(범위 변경으로 추가): 관심 지역 선택 시트(`305:75`). 지역 검색, 선택 칩(누르면 빠짐), 시·도/시·군·구 목록, 'N개 지역 적용'(0개면 비활성). 적용해야 홈에 반영되고, 닫으면 버린다. 저장 API 연결은 TODO.
- `components/ScheduleCalendar.tsx`: 주간 달력. 이전·다음 주 이동, 일정 점 표시, 오늘 남색 원, 날짜 선택 시 아래 칸에 그날 일정 표시, 일정을 누르면 공고 상세 빈 화면. '스크랩만 보기' 토글은 이 컴포넌트의 상위(HomeScreen)에서 상태를 갖는다.
- `components/MyApplicationCard.tsx`: 기관 로고, 공고명, 정정 배지, 요약 문구, 진행 단계 막대(3·4단계), 다음 일정 문구, '진행 단계 수정', 중복신청 안내(하늘색 `color/bg/info` — 할 일이 있는 안내).
- `components/ProgressEditMenu.tsx`(범위 변경으로 추가): 진행 단계 수정 팝오버(`325:92`·`325:124`·`325:156`). 버튼 아래 오른쪽 끝에 맞춰 뜬다. 진행 단계를 고르면 막대가 바뀌고, 계약 완료면 축하 안내로, 미선정·취소·포기면 카드가 빠지고 종료 안내(`338:374`)가 보인다. 서버 저장은 TODO(S15P31A303-208).
- `components/ContractCompleteNotice.tsx`: 계약 완료 축하(하늘색) + 마스코트(축하 포즈) + '신청 이력으로 옮기기' 버튼. 누르면 홈 목록에서 카드가 빠진다(서버 저장은 TODO).
- `components/EmptyApplicationCard.tsx`: "진행 중인 신청이 없어요"(연회색 `color/bg/subtle` — 읽기 전용). 이력으로 옮긴 뒤(`339:580`)와 미선정·취소·포기 뒤(`338:374`) 문구가 다르다.
- `components/MockScenarioSwitcher.tsx`: `__DEV__`에서만 보이는 시나리오 전환 칩. 릴리스 빌드에서는 렌더링하지 않는다.

### 라우트 (`frontend/src/app/`)

- `_layout.tsx`: `useFonts`로 Noto Sans KR 로딩, 로딩 전에는 스플래시 유지(`expo-splash-screen`).
- `index.tsx`: `HomeScreen`을 렌더링한다.
- `announcements/index.tsx`, `announcements/[id].tsx`, `applications/index.tsx`: 공고 목록(01)·공고 상세(02)·내 신청 목록(07)의 `PlaceholderScreen` 자리. 화면은 각 티켓(196·197·206)에서 채운다.

### 에셋 (`frontend/assets/`)

Figma `get_design_context`가 준 원본을 그대로 내려받는다. 새로 만들거나 고쳐 그리지 않는다.

- `images/mascot/pig-gentle-tilt.png`, `images/mascot/<계약 완료 포즈>.png`: Brand/Mascot(`157:102`)의 해당 포즈.
- `images/agency/lh.png`: 기관 로고 · LH 카드용.
- `icons/*.svg`: 검색, 알림, 관심 지역 펼치기, 전체 보기 화살표, 진행 단계 수정 화살표, 일정 점, 선택 원(켜짐·꺼짐), 시트 검색 아이콘(18px), 탭 아이콘 4종(Figma에 그려진 홈 활성·나머지 비활성). 일정 없는 날의 점은 Figma에서 투명(opacity 0) 도형이라 내려받지 않고 빈 자리만 둔다.

### 문서

- `docs/result/frontend/S15P31A303-195-home-screen.md`: 결과 문서.
- `docs/README.md`: 계획·결과 문서 색인에 한 줄 추가.

## 검증 — 단계 → 확인 방법

- 설치 → `frontend/`에서 `npm ci` 후 `npx expo install`로 의존성 추가, `npx expo install --check` 경고 없음.
- 타입 → `npm run typecheck`.
- 린트·형식 → `npm run lint`, `npm run format:check`.
- 번들 → `npx expo export --platform android`로 Android JS 번들 생성 성공.
- 화면 → `npx expo start --web`을 Browser 패널(375×812)로 열어 시나리오 5개와 스크랩 토글을 Figma 스크린샷과 나란히 비교한다. 폰트가 Noto Sans KR로 바뀌었는지, 에셋 위치·크기가 맞는지 확인한다.
- Android 실기기·에뮬레이터 → 이 PC에서 직접 확인할 수 없으면(Expo Go 실기기 없음, `ANDROID_HOME` 미설정) 그렇게 결과 문서에 적는다.
- 형식 → `git diff --check`, 새 파일 LF·UTF-8.

## 하지 않을 것

- API 연결, react-query·zustand 같은 상태·통신 라이브러리 설치.
- 실제 하단 탭 구조(expo-router Tabs)와 탭 간 이동. S15P31A303-192에서 한다.
- 공고 목록·상세·내 신청 화면의 실제 내용.
- 관심 지역·진행 단계의 서버 저장. 화면 안 상태로만 바뀐다.
- 다크 모드. Figma에 없다.
- Figma 디자인 수정.
- 커밋·push·MR은 각각 허락 후 수행. 머지는 사람이 한다.

## 열린 질문

> 2026-10-29 사용자 확인: 1~3 모두 제안대로 진행한다. 구현 중 lint 오류 해결 방법(devDependency 추가)도 확인받았다.
>
> 2026-10-29 범위 변경: 사용자가 로컬에서 확인한 뒤 "관심지역 변경 안되는 것, 진행단계수정 안뜨는것"을 고칠 점으로 요청해, 2번을 뒤집어 관심 지역 선택 시트와 진행 단계 수정 선택창을 이번에 구현한다.

1. **Jira 본문과 Figma가 다르다.** Jira는 3칸을 "지원 가능 / 정보 입력 필요 / 확인 필요", 판정 상태 변형 3종(프로필 등록 전·갱신 중·분석 실패)을 요구하지만, 확정 Figma 홈은 "접수 전 / 접수 중 / 공급계획"이고 판정 변형 프레임이 없다. 제안: **Figma를 따르고**, Jira 완료 기준은 사용자가 Figma에 맞게 고치거나 후속으로 남긴다.
2. **관심 지역 선택 시트(`305:75`)와 진행 단계 수정 선택창(`326:99` 등, Figma에서 숨김)**을 이번에 만들까? 제안: 이번에는 버튼까지만 두고 누르면 TODO. 시트는 별도 작업으로 뺀다.
3. **의존성 2개 추가**(`@expo-google-fonts/noto-sans-kr`, `expo-linear-gradient`)를 허락하는가? 대안은 폰트 파일을 직접 받아 `assets/fonts`에 두는 것과 그라데이션을 PNG로 내보내는 것인데, 둘 다 관리가 번거로워 제안하지 않는다.
