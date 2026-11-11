# S15P31A303-697 — [FE][COM] 디자인 토큰을 홈 기준 파운데이션에 맞추기

## 티켓·완료 기준

- 티켓: [S15P31A303-697](https://ssafy.atlassian.net/browse/S15P31A303-697)
- 브랜치: `refactor/S15P31A303-697-design-tokens` (`origin/develop` bc355628에서 분리)
- 완료 기준(Jira):
  - [ ] 코드 글자 스타일별 사용처·사용 횟수 표를 만든다
  - [ ] 파운데이션에 올릴 것과 기존 스타일로 옮길 것을 정하고, 올릴 것은 Figma 텍스트 스타일에도 추가한다
  - [ ] 코드 글자 스타일 이름·값이 Figma 텍스트 스타일과 1:1로 맞는다 (Body/16 Medium 포함)
  - [ ] 검색창 크기 44 · 모서리 Full, 모서리 체계(28·24·20·16·12·10·Full)를 코드 토큰에 반영한다
  - [ ] 바뀐 화면을 웹 mock에서 확인한다

크기: 큼. 공통 토큰(`src/theme`)을 바꾸면 거의 모든 화면에 영향이 간다.

## 왜 필요한가

- 앞으로 모든 화면을 Figma 「NTC-03 홈 · 확정 (11/11 새 버전)」과 같은 시스템으로 만든다. 기준은 Figma Foundations(`2:59`)와 그 안의 「07 홈 기준 규칙 · 11/11」이다.
- 지금 `textStyles`는 37개인데 Figma 텍스트 스타일은 17개다. 화면마다 15·13·17·30·10px, SemiBold가 섞여 같은 역할의 글자가 다르게 보인다.
- 토큰을 먼저 맞춰야 다음 티켓(-698 아이콘, -699 공통 컴포넌트, -700 관심 지역, -701 홈)이 같은 값을 쓴다.

## 사용처 표 (11/11, 추적하지 않는 `* 2.ts(x)` 중복 파일 제외)

### Figma에 있는 스타일 — 그대로 둔다

| 코드 이름 | Figma | 사용 횟수(파일) |
| --- | --- | --- |
| `display40Bold` | Display/40 Bold | 0 |
| `title28Bold` | Title/28 Bold | 0 |
| `title22Bold` | Title/22 Bold | 27 (24) |
| `title18Bold` | Title/18 Bold | 37 (35) |
| `body18Medium` | Body/18 Medium | 4 (3) |
| `body16Regular` | Body/16 Regular | 12 (10) |
| `body16Medium` | Body/16 Medium | 1 (1) · **줄 높이 22 → 24로 고침** |
| `body16Bold` | Body/16 Bold | 47 (37) |
| `body14Regular`·`Medium`·`Bold` | Body/14 | 68·43·68 |
| `caption12Regular`·`Medium`·`Bold` | Caption/12 | 133·48·62 |
| `caption11Medium`·`Bold` | Caption/11 | 13·25 |
| `button16Bold` | Button/16 Bold | 3 (3) |

### Figma에 없는 스타일 — 옮긴다 (제안)

| 코드 이름 | 쓰는 곳 | 횟수 | 옮길 곳 |
| --- | --- | --- | --- |
| `body15Regular`·`Medium`·`Bold` | 온보딩 선택지·입력칸, 알림 설정, 신청 등록 단계 | 2·5·5 | `body16Regular`·`Medium`·`Bold` (Figma Choice Row는 이미 16) |
| `body13Regular` | 안내 카드 본문, 홈·일정 달력 보조 글자, 내 정보 | 12 | `caption12Regular` (홈 확정·Info Card와 같음) |
| `body13Bold` | 달력 날짜, 서류 상태, 최종 확인 요약 | 8 | `caption12Bold` |
| `label13Medium` | 온보딩 단계 표시·입력칸 이름, 서류 체크 | 10 | `caption12Medium` |
| `title30Bold` | 일정 탭 그날 카드 날짜 | 1 | `title28Bold` |
| `title17Bold`·`title17SemiBold` | 일정 탭 달 이름, 일정 줄 | 1·1 | `title18Bold` |
| `body16SemiBold`·`body15SemiBold` | 일정 탭 그날 카드·일정 줄 | 1·1 | `body16Bold` |
| `caption12SemiBold`·`caption11SemiBold` | 일정 줄 | 1·1 | `caption12Bold`·`caption11Bold` |
| `caption11SemiBold`(달력 막대 글자)·`caption10SemiBold`(달력 「+n」) | 일정 탭 달력 | 1·1 | `caption10Bold`·`caption10Medium` (11/11 결정: 막대 글자가 이미 커서 키우지 않고 10으로 줄인다) |
| `symbol18SemiBold` | 일정 탭 「‹ 오늘」 기호 | 1 | -698에서 Lucide 아이콘으로 바뀔 때 지운다. 이번에는 둔다 |
### Figma에 새로 올린다

| 코드 이름 | 역할 | 처리 |
| --- | --- | --- |
| `number24Bold` | 인원 스테퍼 숫자 | Figma에 `Number/24 Bold`로 추가. 「큰 숫자」 역할이 분명하다 |
| `caption10Medium`·`caption10Bold` | 일정 탭 달력 막대 글자·「+n」 | Figma에 `Caption/10 Medium`·`Caption/10 Bold`로 추가. 좁은 막대 안 글자 전용 |

### 글자 크기 단계 (11/11 결정)

- 짝수·홀수가 아니라 「Foundations에 있는 단계만 쓴다」를 기준으로 한다. 사이 크기(13·15·17 등)는 새로 만들지 않는다.
- `Caption/11 Medium`·`Bold`(코드 38곳)는 그대로 둔다. 진행 단계·배지·탭처럼 작아도 읽혀야 하는 글자이고, 한글은 10px부터 읽기 어렵다.
- `Caption/10`은 달력 막대처럼 아주 좁은 곳 전용 예외다.

### 아이콘이 되면 없어질 것 — 이번에는 두고 -698에서 지운다

- `symbol20Medium`(스테퍼 −·+, 일정 탭 화살표), `symbol22Regular`(시트 닫기 ×, 7곳), `symbol18SemiBold`

## 할 일 — 파일 단위

- `frontend/src/theme/typography.ts`
  - 위 「옮긴다」 스타일을 지우고, `body16Medium` 줄 높이를 24로 고친다.
  - 남는 스타일마다 Figma 이름을 주석으로 단다. SemiBold `fontFamilies.semiBold`는 쓰는 곳이 없어지면 지우고, `src/app/_layout.tsx`의 글꼴 로딩·`assets/fonts/Pretendard-SemiBold.otf`는 그대로 둔다(글꼴 파일 제거는 하지 않는다).
- `frontend/src/theme/spacing.ts`
  - `radius`에 `28`을 더한다. `radius[14]`(14곳)는 쓰는 곳마다 카드 속 상자면 12, 카드면 16으로 옮기고 지운다. `radius[2]`~`[8]`은 막대·체크칸·점처럼 작은 요소용이라 둔다.
  - `sizes.searchFieldHeight` 48 → 44.
- 위 스타일을 쓰는 화면·컴포넌트(약 45개 파일): 이름만 바꾼다. 줄 높이가 달라져 넘치는 곳(일정 막대 등)만 높이를 맞춘다.
- `frontend/src/theme/README.md`: Figma 텍스트 스타일과 1:1이라는 규칙과 「작은 요소 모서리 2~8」 예외를 적는다.
- Figma(파일 수정, 커밋 대상 아님): 텍스트 스타일 `Number/24 Bold` 추가. 아직 15·13px인 Figma 컴포넌트(Choice Card·Input Field·Top App Bar 단계 표시)를 위 표대로 맞춘다.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test` (`frontend/`)
- 지운 스타일 이름이 남지 않음 → `grep -rn "body15\|body13\|label13\|SemiBold\|title30\|title17\|caption10" frontend/src` (추적하지 않는 `* 2.ts(x)` 제외)
- 웹 mock(375×812) 눈으로 확인 → 홈, 공고 찾기, 일정 탭(달력 막대·그날 카드), 온보딩(선택지·입력칸·스테퍼), 서류 체크, 신청 등록, 내 정보, 알림 설정. 글자 잘림·넘침이 없는지 본다

## 하지 않을 것

- 아이콘 교체·`symbol*` 스타일 삭제(-698)
- 공통 컴포넌트 모양 변경(ChoiceRow 체크·SearchField 둥근 모서리 등, -699). 이번에는 검색창 높이 토큰만 바꾼다
- 색 토큰 정리. 이미 Figma 변수와 맞아 있다
- 글꼴 파일 추가·삭제

## 열린 질문

1. **일정 탭(-670)의 SemiBold·30·17·10px:** 시스템 스타일로 옮긴다(SemiBold → Bold, 30 → 28, 17 → 18, 15 → 16). 달력 막대 글자(11 SemiBold)와 「+n」(10 SemiBold)은 Caption/10 Bold·Medium으로 둔다. (11/11 확인 · 막대 글자는 처음 제안한 11에서 10으로 바꿈)
2. **13px:** 안내 카드 본문·달력 보조 글자·입력칸 이름 같은 13px을 모두 12px(Caption/12)로 내리려고 해요. 홈 확정과 Figma Info Card는 이미 12px이에요. 14px(Body/14)로 올리는 쪽이 낫다고 보시면 알려 주세요.
3. **`number24Bold`:** 인원 스테퍼 숫자만 쓰지만 역할이 분명해서 Figma에 `Number/24 Bold`로 올리려고 해요.
