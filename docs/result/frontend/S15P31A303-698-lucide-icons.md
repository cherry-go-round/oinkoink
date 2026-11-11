# S15P31A303-698 — [FE][COM] Lucide 아이콘 도입

## 1. 머리말

- 티켓: [S15P31A303-698](https://ssafy.atlassian.net/browse/S15P31A303-698)
- 브랜치: `feat/S15P31A303-698-lucide-icons`
- 계획서: [S15P31A303-698-lucide-icons.md](../../plan/frontend/S15P31A303-698-lucide-icons.md)
- 한 줄 요약: 글자(×·›·‹·✓·⌄·⌃·−)로 그리던 아이콘을 Lucide SVG 아이콘으로 바꿨다. 새 의존성 없이 `expo-image`로 그린다.

## 2. 구조

- `frontend/assets/icons/lucide/`(새 폴더): Lucide 원본 SVG 11개(`x`, `chevron-left`·`right`·`down`·`up`, `chevron-left-bold`·`chevron-right-bold`, `check`, `minus`, `plus`)와 `LICENSE`(ISC). lucide-static v1.72.0에서 받아 `stroke`를 `#000000`으로 바꿨다. `*-bold`는 선 두께 2.5.
- `frontend/src/components/Icon.tsx`(새 파일): `<Icon name size color />`. 크기는 24·20·16·14만 받는다.
- `frontend/src/components/LinkLabel.tsx`(새 파일): 「공고문에서 보기 ›」 같은 글자 링크. 글자 + 14px 굵은 화살표, 화살표 색은 글자색을 따른다. `direction="back"`(앞 ‹), `hasArrow`(「닫기」처럼 화살표 없을 때).
- 화면·컴포넌트 38개 파일: 글자 아이콘을 `Icon`·`LinkLabel`로 바꿨다.
- `frontend/src/theme/typography.ts`: `symbol18SemiBold`·`symbol20Medium`·`symbol22Regular`와 `fontFamilies.semiBold`를 지웠다.
- `frontend/src/app/_layout.tsx`: SemiBold 글꼴 로딩을 지웠다(글꼴 파일은 남김).
- `frontend/src/components/README.md`·`frontend/src/theme/README.md`: 아이콘 규칙.
- Figma(커밋 대상 아님): 보드 이름 「Icons · Lucide (ISC, lucide.dev) · 11/11」로 고침. `Minus`·`Chevron Right Bold`·`Chevron Left Bold` 컴포넌트 추가.

## 3. 코드

### 방식 (11/11 결정)

- `lucide-react-native`는 네이티브 모듈 `react-native-svg`가 함께 필요하다. 앱이 `runtimeVersion: fingerprint`라 넣으면 새 앱 빌드가 필요하고 이미 깔린 앱에는 OTA가 가지 않는다.
- 이 앱은 이미 `assets/icons/*.svg`를 `expo-image`로 그리고 `tintColor`로 색을 바꾼다. 같은 방식으로 Lucide 원본 SVG만 넣었다. 선 두께는 파일마다 고정이라 2와 2.5 두 벌만 둔다.
- Jira 완료 기준 1번 문구를 이 결정에 맞게 고쳤다.

### 바꾼 곳

| 글자 | 바꾼 것 | 곳 |
| --- | --- | --- |
| 시트 닫기 `×` | `x` 24 | 관심 지역·추가 질문·유형 선택·필터·장소 추가·상태 확인 시트, 월드컵 화면 |
| 지역 칩 `×` | 글자 + `x` 14 | 관심 지역 시트 |
| 앞뒤 이동 `‹ ›` | `chevron-left`·`right` 20(뒤로 24, 그날 카드 「오늘」 16) | 홈 공고 일정, 일정 탭 달 이동·그날 카드, 준비 중 화면 |
| 줄 끝 `›` | `chevron-right` 16 | 공고 정보 탭, 찜 입구, 저장한 주택 시트, 일정 줄, 결격 목록 이름 |
| 글자 링크 `… ›`·`‹ …` | `LinkLabel` | 공고문에서 보기(8곳), 서류 체크, 공고 상세 보기, 주택 바로보기, 입력하기 등 약 25곳 |
| `⌄ ⌃` | `chevron-down`·`up` 16·14 | 주택 상세 조건 펼치기, 다음 단계 서류 미리 보기 |
| 체크 `✓` | `check` 16(흰색) | 약관 동의, 서류 체크, 온보딩 체크박스 |
| 스테퍼 `− +` | `minus`·`plus` 20 | 온보딩 인원 스테퍼 |

- 「주택 바로보기 ›」 버튼 글자는 버튼에 화살표를 넣지 않는 규칙이라 `›`만 지웠다.
- 그대로 둔 것: 알림 동의 시트 문장 속 메뉴 경로 「내 정보 › 알림 설정」(문장의 일부), 가점 표시의 수학 기호 「−5점」.
- 아이콘은 화면 낭독기에서 숨긴다. 누르는 영역은 기존 `Pressable`의 `accessibilityLabel`을 그대로 쓴다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` (`frontend/`) | 성공(경고 0) |
| `npx tsc --noEmit` (`frontend/`) | 추적 중인 파일 오류 없음(오류는 추적하지 않는 `* 2.ts`·`components 3/` 중복 파일에서만) |
| `npx prettier --write` → 바뀐 파일 | 정렬 반영 |
| `npm test` (`frontend/`) | 71개 스위트, 871개 테스트 통과 |
| 남은 글자 아이콘 검색(추적 중인 `.tsx`, 주석 제외) | 알림 동의 시트 문장 속 메뉴 경로 1곳만 남음(의도) |
| 웹 mock(375×812) | 신청 관리(주택 바로보기 ›), 신청 상세(공고 상세 보기·서류 체크 ›), 서류 체크(체크 표시·공고문에서 보기 ›), 일정 탭(달 이동 ‹ ›), 공고 상세(유형 선택 시트 ×, 조건 펼침 「공고문에서 보기 ›」, 결격 목록 이름 ›)에서 아이콘이 보이고 글자색을 따름 |

- 생략·실행 불가 항목과 이유:
  - iOS: 켜진 시뮬레이터가 없고 이 브랜치의 개발 빌드를 새로 만들지 않아 확인하지 못했다. 같은 방식(`expo-image` SVG + `tintColor`)이 이미 하단 탭·일정 타임라인에서 iOS에 쓰이고 있다.
  - Android: 확인하지 않았다.
  - `Icon` 단위 테스트: 저장소에 화면 렌더 테스트 도구가 없어(jest-expo, 로직 테스트만) 쓰지 않았다. 이름·크기는 타입으로 막는다.
  - 웹 mock에서 홈 공고 일정 화살표·온보딩(스테퍼·체크박스)·관심 지역 칩은 열어 보지 못했다.
- 최신 기준 브랜치 반영 여부: `git fetch` 후 `origin/develop`(f3b468c1)에 앞선 커밋이 없다.

## 5. 남은 것·위험

- 미충족 완료 기준: 「iOS·웹에서 아이콘이 보이는지 확인」 중 iOS는 확인하지 못했다.
- 남은 작업·위험:
  - ChoiceRow 회색 동그라미, 유형 선택 시트의 라디오 모양은 이번 범위가 아니다(-699).
  - 새 아이콘이 필요하면 lucide-static SVG를 받아 `stroke="#000000"`으로 바꿔 넣고 `Icon`에 이름을 더한다.
- 전달 상태: 커밋·push·MR 전. 커밋 허락이 필요하다.
