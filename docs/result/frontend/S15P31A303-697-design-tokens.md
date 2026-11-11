# S15P31A303-697 — [FE][COM] 디자인 토큰을 홈 기준 파운데이션에 맞추기

## 1. 머리말

- 티켓: [S15P31A303-697](https://ssafy.atlassian.net/browse/S15P31A303-697)
- 브랜치: `refactor/S15P31A303-697-design-tokens`
- 계획서: [S15P31A303-697-design-tokens.md](../../plan/frontend/S15P31A303-697-design-tokens.md)
- 한 줄 요약: 코드 글자 스타일을 Figma 텍스트 스타일과 1:1로 맞추고(37개 → 24개), 모서리·검색창 높이 토큰을 홈 기준 규칙에 맞췄다.

## 2. 구조

- `frontend/src/theme/typography.ts`: Figma 텍스트 스타일과 같은 목록만 남기고 스타일마다 Figma 이름을 주석으로 달았다. 아이콘 대신 쓰던 `symbol*` 3개는 -698까지 둔다.
- `frontend/src/theme/spacing.ts`: `radius`에 28을 더하고 14를 뺐다. `sizes.searchFieldHeight` 48 → 44.
- `frontend/src/theme/README.md`: Figma와 맞추는 규칙(1:1, Foundations 단계만 사용, `symbol*` 예외, 모서리 용도)을 적었다.
- 화면·컴포넌트 39개 파일: 지운 스타일 이름을 옮길 스타일 이름으로 바꾸고, `radius[14]` 13곳을 12 또는 16으로 바꿨다.
- Figma(커밋 대상 아님): 텍스트 스타일 `Caption/10 Medium`·`Caption/10 Bold`·`Number/24 Bold` 추가. Input Field·Top App Bar·Choice Card의 15·13px 글자를 Body/16·Caption/12 스타일에 연결. Number Stepper 숫자를 `Number/24 Bold`에 연결.

## 3. 코드

### 글자 스타일

| 지운 스타일 | 옮긴 곳 | 이유 |
| --- | --- | --- |
| `body15Regular`·`Medium`·`Bold` | `body16*` | Figma Choice Row·Input Field가 16 |
| `body13Regular`·`body13Bold`·`label13Medium` | `caption12Regular`·`Bold`·`Medium` | 홈 확정·Figma Info Card가 12 |
| `title30Bold`·`title17Bold`·`title17SemiBold` | `title28Bold`·`title18Bold` | 시스템 크기로 |
| `body16SemiBold`·`body15SemiBold`·`caption12SemiBold`·`caption11SemiBold`(일정 줄) | 같은 크기 Bold(15는 16) | SemiBold를 쓰지 않는다 |
| `caption11SemiBold`(일정 달력 막대) | `caption10Bold` | 막대 글자가 이미 커서 키우지 않고 10으로 줄였다(11/11 결정) |
| `caption10SemiBold`(일정 달력 「+n」) | `caption10Medium` | 크기 그대로, SemiBold만 정리 |

- `body16Medium` 줄 높이 22 → 24(Figma Body/16 Medium과 같게).
- `caption10Medium`·`caption10Bold`는 처음 계획에서 지우려 했으나, 달력 막대 전용으로 남기고 Figma에도 올렸다. 막대 글자 자간은 10px에 맞춰 -0.2로 고쳤다.
- `fontFamilies.semiBold`와 SemiBold 글꼴 로딩은 `symbol18SemiBold`(일정 탭 「‹ 오늘」)가 아직 써서 남겼다. -698에서 아이콘으로 바뀌면 함께 지운다.

### 모서리 14 → 12·16

- 카드·팝오버(16): `DocumentPreviewCard`, `AdditionalQuestionEntryCard`, `HouseholdScopeGuide` 카드, `ProgressEditMenu` 팝오버
- 카드 속 상자·목록(12): `AnnouncementSummaryStats` 칸, `StatusConfirmationSheet` 답 상자, `AnalysisStatePanel` 뼈대, `TrackIdentificationBlock`·`RankStep`·`PointsStep`·`PostApplyConditions`·`EligibilityStep`·`DirectCheckList` 목록

### 검색창

- 높이 토큰만 44로 바꿨다. 둥근 모서리(Full)·Lucide 아이콘은 공통 컴포넌트 티켓(-699)에서 바꾼다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` (`frontend/`) | 성공 |
| `npm run typecheck` (`frontend/`) | 추적 중인 파일은 오류 없음. 오류 41건은 모두 추적하지 않는 중복 파일(`* 2.ts(x)`·`* 3.ts`·`components 3/`)에서 난다 |
| `npx prettier --check` (바뀐 파일) | 통과 |
| `npm test` (`frontend/`) | 71개 스위트, 871개 테스트 통과 |
| 지운 이름 검색 (`git ls-files src`에서 `body15`·`body13`·`label13`·`title30`·`title17`·`*SemiBold`·`radius[14]`) | 남은 곳 없음(`symbol18SemiBold` 제외) |
| 웹 mock(375×812) 일정 탭 | 달력 날짜(12 Medium)·막대 글자(10 Bold)·「+n」이 잘리거나 넘치지 않음. 그날 카드 날짜 28 Bold |
| 웹 mock 홈 | 접수 현황 칸 모서리 12, 공고 일정 보조 글자 12 |
| 웹 mock 상태 확인 시트 | 선택지 글자 16, 답 상자 모서리 12 |
| 웹 mock 내 정보 | 메뉴 보조 글자 12 |

- 생략·실행 불가 항목과 이유:
  - 온보딩(선택지·입력칸·스테퍼)·서류 체크·신청 등록·알림 설정·공고 상세는 웹 mock에서 열어 보지 못했다. 온보딩은 이미 끝낸 계정이라 홈으로 넘어간다. 이름만 바뀌었고 타입 검사·테스트는 통과했다.
  - iOS·Android는 확인하지 않았다.
- 최신 기준 브랜치 반영 여부: `git fetch` 후 `origin/develop`(bc355628)에 앞선 커밋이 없다.

## 5. 남은 것·위험

- 미충족 완료 기준: 「바뀐 화면을 웹 mock에서 확인」은 위 4개 화면만 확인했다(온보딩 등은 미확인).
- 남은 작업·위험:
  - 글자 크기가 15 → 16, 13 → 12로 바뀐 화면은 줄바꿈이 달라질 수 있다. 확인하지 못한 화면에서 넘침이 보이면 -699에서 함께 고친다.
  - `symbol*` 3개와 SemiBold 글꼴 로딩: -698에서 지운다.
- 전달 상태: 커밋·push·MR 전. 커밋 허락이 필요하다.
