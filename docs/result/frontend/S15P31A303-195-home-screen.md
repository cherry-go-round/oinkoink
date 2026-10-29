# S15P31A303-195 — [FE][NTC·APP·PRE] NTC-03 Home 화면

## 1. 머리말

- 티켓: [S15P31A303-195](https://ssafy.atlassian.net/browse/S15P31A303-195)
- 브랜치: `feat/S15P31A303-195-home-screen` (`origin/develop` 94f3c91 기준)
- 계획서: [S15P31A303-195-home-screen.md](../../plan/frontend/S15P31A303-195-home-screen.md)
- 한 줄 요약: Figma 확정 홈 화면을 목 데이터로 구현했다. 상태 5가지와 스크랩 토글은 화면에서 바꿔 볼 수 있고, 관심 지역 선택 시트와 진행 단계 수정 선택창도 화면 안에서 동작한다. API 연결은 하지 않았다.
- 범위 변경: 처음 계획은 관심 지역 시트·진행 단계 선택창을 TODO로 두는 것이었으나, 사용자가 로컬 확인 후 고칠 점으로 요청해 이번에 구현했다.

## 2. 구조

| 경로 | 내용 |
| --- | --- |
| `frontend/src/theme/colors.ts` | Foundations 색 변수, 홈 상단 그라데이션, 팝오버 그림자 |
| `frontend/src/theme/typography.ts` | Noto Sans KR 굵기별 폰트 이름, 텍스트 스타일 16종 + 닫기 기호용 1종 |
| `frontend/src/theme/spacing.ts` | 4/8 그리드 간격, 세부 간격, 모서리, 컴포넌트 크기 |
| `frontend/src/app/_layout.tsx` | 폰트 로딩, 로딩 전 스플래시 유지 |
| `frontend/src/app/index.tsx` | `HomeScreen` 연결 |
| `frontend/src/app/announcements/index.tsx`, `announcements/[id].tsx`, `applications/index.tsx` | 공고 목록·공고 상세·신청 관리 빈 화면(TODO) |
| `frontend/src/components/Button.tsx` | Figma Button Dark(56·52·44px), 눌림·비활성 |
| `frontend/src/components/ChoiceRow.tsx` | Figma Choice Row. 시트 목록용·팝오버용 |
| `frontend/src/components/BottomNavigation.tsx` | 하단 탭 바 모양만 |
| `frontend/src/components/PlaceholderScreen.tsx` | 준비 중 화면 공통 |
| `frontend/src/features/home/types.ts` | 홈 데이터 타입 전부(API 응답으로 바꿀 자리) |
| `frontend/src/features/home/mocks.ts` | 목 시나리오 5개, 고정 오늘 날짜, 진행 단계 선택지, 관심 지역 시·도 목록 |
| `frontend/src/features/home/region.ts` | 관심 지역 이름·선택 규칙 |
| `frontend/src/features/home/screens/HomeScreen.tsx` | 홈 화면 조립, 시나리오·스크랩·관심 지역·내 공고 상태 |
| `frontend/src/features/home/components/*.tsx` | Top bar, Hero, 관심 지역 버튼·선택 시트, 3칸 요약, 주간 달력, 내 공고 카드·진행 단계 수정 팝오버, 계약 완료 안내, 빈 상태 2종, 개발용 시나리오 전환 |
| `frontend/src/utils/date.ts` | `YYYY-MM-DD` 날짜 계산·표시 |
| `frontend/assets/icons/*.svg` (13개) | Figma 아이콘 원본 |
| `frontend/assets/images/mascot/*.png`, `agency/lh.png` | 마스코트 2포즈, LH 로고 원본 |
| `frontend/package.json`, `package-lock.json` | `@expo-google-fonts/noto-sans-kr`, `expo-linear-gradient`, devDependency `eslint-import-resolver-typescript` |

## 3. 코드

- **토큰**: 색은 Foundations 이름(`textAccent`, `bgInfo`, `bgSubtle` 등)으로 두고, 하늘색·연회색의 쓰임을 주석으로 남겼다. 연노랑은 정의하지 않았다. 자간은 Figma `-1%`를 `fontSize × -0.01`로 옮겼다. Display/40·Title/28·Body/18·Body/16 Regular의 줄 높이는 Foundations 샘플 텍스트 높이에서 가져왔다.
- **간격**: `spacing[16]`처럼 키가 곧 값인 객체로 두어 4/8 그리드 밖 값을 쓰면 타입 오류가 난다. Figma 카드 안쪽의 2·3·5·6·10·14px은 `fineSpacing`에 따로 모아 그리드 밖 값임을 드러냈다.
- **폰트**: `@expo-google-fonts/noto-sans-kr`를 굵기별 하위 경로(`/400Regular` 등)로 가져와 쓰는 3종만 번들에 넣는다. Android는 커스텀 폰트에 `fontWeight`가 먹지 않아 굵기마다 `fontFamily`를 바꾼다.
- **목 데이터**: `types.ts`의 `HomeData` 하나만 화면에 들어간다. `HomeScreen`의 `mockScenarios[scenario].data` 한 줄을 API 응답으로 바꾸면 된다. 오늘 날짜를 2026-10-28로 고정해 Figma와 같은 주가 보인다.
- **상태 전환**: `__DEV__`에서만 보이는 칩으로 진행 중(단지형·물색형·대기자), 계약 완료, 신청 없음을 바꾼다. 릴리스 빌드에서는 렌더링하지 않는다.
- **카드 색 규칙**: 중복신청 안내·계약 완료 안내는 할 일이 있어 하늘색, 신청 없음은 읽기 전용이라 연회색이다. 연초록·연빨강은 쓰지 않았다.
- **정정 배지**: Figma에서 Badge 컴포넌트가 아니라 진한 빨강(`#BB3449`) 바탕·흰 글자 도형이다. 그대로 카드 안에 그렸고, 쓰이지 않는 `Badge.tsx`는 만들지 않았다(계획서 수정).
- **진행 단계 라벨**: Figma에서 현재 단계 라벨의 색이 화면마다 달라(남색 Bold / 회색 Bold) 남색 Bold로 통일했다.
- **함수 네이밍**: 커밋 전에 [함수 네이밍 컨벤션](../../conventions/frontend/function-naming.md)으로 다시 점검해 고쳤다.
  - 같은 개념에는 같은 용어: '공고'는 라우트·`features/README.md`처럼 `announcement`로 통일했다(`AnnouncementSummary`, `announcementId`, 탭 key `announcement`). `notice`는 '안내'(`ContractCompleteNotice`, `duplicateNotice`) 뜻으로만 쓴다.
  - 동사 뜻: 날짜 계산은 컬렉션 추가(`add`)가 아니라 `shiftDate`, 조건에 맞는 지역들 고르기는 `filterRegionsByQuery`.
  - 화면 목록에서만 빼는 동작은 대상을 이름에 넣었다: `removeApplicationFromHome`, `toggleRegionInSelection`.
  - 로컬 `find`는 없으면 `undefined`를 돌려준다(`findFirstEventDate`). 화면의 '선택 없음' state는 `null`로 둔다.
- **에셋**: `get_design_context`가 준 원본을 그대로 받았다. SVG는 설치돼 있던 `expo-image`로 그려 `react-native-svg`를 추가하지 않았다. 일정 없는 날의 점은 Figma에서 투명 도형이라 빈 `View`로 자리만 둔다.
- **관심 지역 선택 시트**: RN `Modal`로 아래에서 올라온다. 열 때 홈의 관심 지역을 복사해 고르고, '적용'을 눌러야 홈에 반영된다. 닫으면 버린다. 전국은 단독으로만, 시·도 전체와 그 시·군·구는 함께 고를 수 없다(`region.ts`). 검색어가 있으면 모든 시·도에서 이름이 맞는 지역을 '경기 구리시'처럼 보여 준다. 시·군·구 목록은 서울·경기만 목 데이터에 넣었다(경기는 Figma 순서).
- **진행 단계 수정 팝오버**: 버튼 위치를 `measureInWindow`로 재서 버튼 아래 오른쪽 끝에 띄우고, 아래 공간이 모자라면 위로 띄운다. Android에서는 `measureInWindow`가 상태 표시줄 아래를 0으로 재는 반면 `statusBarTranslucent` Modal은 화면 맨 위를 0으로 그려서, 에뮬레이터에서 팝오버가 약 50dp 위로 떴다. `StatusBar.currentHeight`만큼 내려 맞췄다(웹은 0).
- **진행 단계 데이터**: 단지형 팝오버에는 '당첨'과 '예비입주자'가 따로 있지만 막대는 '당첨·예비' 한 칸이다. 그래서 선택지(`progressOptions`)와 막대(`steps`)를 나누고 선택지가 막대 위치(`stepIndex`)를 가리키게 했다. 계약 완료를 고르면 축하 안내로 바뀌고, 미선정·취소·포기를 고르면 카드가 빠지며 종료 안내(`338:374`) 문구가 보인다. '신청 이력으로 옮기기'를 누르면 카드가 빠지고 `339:580` 문구가 보인다. 서버 저장은 하지 않는다(TODO S15P31A303-208).
- **이동**: 접수 전·접수 중 → `/announcements?status=…`, 달력 일정 → `/announcements/[id]`, 전체 보기 → `/applications`. 검색·알림·제한 내용 확인은 누를 수 있는 모양만 두고 TODO 주석을 달았다. 하단 탭은 모양만 있다(S15P31A303-192).
- **lint 설정**: develop에서 `eslint-config-expo`가 `import/resolver.typescript`를 켜 두었지만 resolver가 `eslint-config-expo/node_modules` 안에만 있어 루트의 `eslint-module-utils`가 찾지 못했다. 그래서 `@/` 별칭 import가 처음 들어오자 `typescript with invalid interface loaded as resolver`로 실패했다. expo가 쓰는 것과 같은 `^3.10.1`을 devDependency로 올려 해결했다(사용자 확인).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm ci` | 성공 |
| `npx expo install @expo-google-fonts/noto-sans-kr expo-linear-gradient` | 성공. `0.4.4`, `~57.0.2` |
| `npm install -D eslint-import-resolver-typescript@^3.10.1` | 성공 |
| `npm run typecheck` | 성공(exit 0) |
| `npm run lint` | 성공(exit 0, 경고 0). resolver 추가 전에는 위 오류로 실패 |
| `npm run format:check` | 성공. 처음에 3개 파일이 어긋나 `prettier --write`로 맞춤 |
| `npx expo install --check` | 이번에 추가한 패키지는 문제 없음. develop에 있던 `expo 57.0.30→~57.0.31`, `@expo/ui`, `expo-router` 패치 업데이트 권고가 남음(범위 밖) |
| `npx expo export --platform android` | 성공. Hermes 번들 2.7MB, 프로젝트 SVG 10개·PNG·폰트 포함 |
| `npx expo start --web` + Browser 패널 375×812 | 홈 기본·전체, 진행 중 3종, 계약 완료, 신청 없음, 스크랩만 보기 켬, 다음 주 이동이 Figma 스크린샷과 같은 배치로 보임. Noto Sans KR 3종이 `loaded` 상태. 콘솔 오류 없음 |
| 화면 이동(웹) | 접수 전 → `/announcements?status=beforeReceipt`, 달력 일정 → `/announcements/announcement-lh-jeju`(이름 변경 전 웹 확인 때는 `notice-lh-jeju`), 전체 보기 → `/applications`, 뒤로 가기 → 홈 |
| `git diff --check`, CRLF 검사 | 문제 없음 |
| Android 에뮬레이터(`Pixel_8` AVD, API 36, Expo Go) + `npx expo start --android` | 번들 성공. 홈 기본 상태에서 Noto Sans KR, 상태 표시줄 뒤까지 이어지는 그라데이션, 마스코트·LH 로고·SVG 아이콘, 하단 탭 바가 Figma와 같은 배치로 보임 |
| 에뮬레이터 · 관심 지역 시트 | 시트가 Figma와 같은 배치로 열림. 인천 선택 → 인천 전체만 보임 → 선택, 서울 칩 눌러 빼기 → '2개 지역 적용' → 홈 버튼이 '경기 · 인천'으로 바뀜. 검색칸 안내 문구 윗부분이 잘려 `TextInput`의 줄 높이를 빼서 고침 |
| 에뮬레이터 · 진행 단계 수정 | 팝오버가 버튼 바로 아래 오른쪽 끝에 뜸(위치 보정 후). 계약 완료 선택 → 막대 4칸 채움·축하 안내 → 옮기기 → 빈 상태(`339:580`). 취소·포기 선택 → 빈 상태(`338:374`) |
| 웹 · 진행 단계 수정 | 팝오버가 버튼 아래 오른쪽 끝에 뜸 |
| 범위 변경 후 `npm run typecheck`, `npm run lint`, `npm run format:check`, `npx expo export --platform android` | 모두 성공. 번들 2.8MB |

- 생략·실행 불가 항목과 이유: Android 실기기에서는 확인하지 못했다. 에뮬레이터에서 관심 지역 검색에 한글을 입력해 보지는 못했다(`adb input text`가 한글을 지원하지 않음). 검색 결과 표시는 코드로만 확인했다. `ANDROID_HOME`이 환경 변수에 없어 실행할 때만 `%LOCALAPPDATA%\Android\Sdk`로 지정했다.
- 최신 기준 브랜치 반영 여부: 커밋 후 `git fetch origin`, `git rebase origin/develop`으로 f2fece1(브랜치 기준 94f3c91 이후 S15P31A303-226·270 머지) 위에 충돌 없이 올렸다. develop의 새 커밋은 `ai/`·문서만 바꿔 `frontend/`와 겹치지 않는다. rebase 후 `npm run typecheck`, `npm run lint`, `npm run format:check`, `npx expo export --platform android`(번들 2.8MB), `git diff --check`를 다시 실행해 모두 통과했다.

## 5. 남은 것·위험

- 미충족 완료 기준(Jira 본문 기준):
  - "3칸 숫자가 01 목록 결과와 같음": API 연결 전이라 확인할 수 없다.
  - "판정 상태 변형 3종": 확정 Figma 홈에 해당 프레임이 없다. 3칸 이름도 Jira("지원 가능 / 정보 입력 필요 / 확인 필요")와 Figma("접수 전 / 접수 중 / 공급계획")가 다르다. 사용자 결정대로 Figma를 따랐다. Jira 본문 수정 또는 후속 티켓이 필요하다.
  - "'지원 가능'을 눌러 01로 감": 01은 빈 화면이다. 접수 전·접수 중에서 01 빈 화면으로 이동하는 것까지만 확인했다.
  - "신청 기록이 없을 때 내 공고 칸 빈 상태"는 목 데이터로 충족했다.
- 남은 작업·위험:
  - Android 실기기 확인, 관심 지역 한글 검색 확인.
  - 관심 지역을 3개 시·도 이상 고르면 홈 버튼(Figma 고정 너비 135px)에서 '서울 · 경기 · …'처럼 잘린다. Figma에 이 경우가 없어 말줄임으로 두었다.
  - 스크롤하면 내용이 상태 표시줄 아래로 지나가 시계·배터리 아이콘과 겹쳐 보인다. Figma에 스크롤 상태가 없어 그대로 두었다.
  - 에셋 용량: Figma 원본 PNG가 크다(LH 로고 3296×2268 2.2MB, 마스코트 1254px 각 1.1MB). 표시 크기는 32×22, 128, 78px이다. 앱 용량과 OTA 업데이트 크기를 줄이려면 Figma에서 표시 크기에 맞춘 배율로 다시 내보내는 결정이 필요하다.
  - 폰트 3종이 각 6.2MB라 번들이 커진다. 서브셋 폰트를 쓸지는 별도 결정이 필요하다.
  - 상단 그라데이션 좌표는 375px 너비 기준으로 계산했다. 넓은 화면에서는 각도가 조금 달라 보인다.
  - 관심 지역·진행 단계·이력 옮기기는 화면 안 상태로만 바뀌고 저장되지 않는다. 앱을 다시 열면 목 데이터로 돌아간다.
  - 다크 모드는 다루지 않았다. 기기가 다크 모드면 상태 표시줄 글자가 밝게 나올 수 있다.
- 전달 상태: 사용자 허락을 받아 커밋 4개(chore 1, feat 2, docs 1)를 만들었다. 미push·MR 없음. push·MR은 따로 허락을 받은 뒤 진행한다. Jira는 '진행 중'이고, 머지 후에도 위 미충족 기준 때문에 완료 처리 대상이 아니다.
