# S15P31A303-516 — [FE][COM] 앱·디자인 폰트를 Noto Sans KR에서 Pretendard로 교체

## 티켓·완료 기준

- 티켓: [S15P31A303-516](https://ssafy.atlassian.net/browse/S15P31A303-516)
- 브랜치: `feat/S15P31A303-516-pretendard-font` (`origin/develop` ddc1c31에서 분리)
- 완료 기준(Jira):
  - [ ] 앱 전체 글자가 Pretendard Regular·Medium·Bold로 보인다
  - [ ] Figma 텍스트 스타일 16개가 Pretendard다
  - [ ] 주요 화면(온보딩, 공고 상세, 내 분석)에서 줄바꿈·잘림이 없다
  - [ ] lint·typecheck·format·단위 테스트를 통과한다

크기: 보통. 공용 코드(`_layout.tsx`, `typography.ts`)와 의존성이 바뀐다.

## 왜 필요한가

- 지금 앱과 Figma는 Noto Sans KR을 쓴다. 한글과 영문·숫자를 섞으면 크기가 고르지 않다. 우리 화면에는 금액·날짜·D-day 같은 숫자가 많다.
- Pretendard는 Noto Sans CJK를 바탕으로 영문·숫자(Inter)를 다듬은 폰트다. 국내 서비스 앱에서 많이 쓰고, 상업용 무료(OFL 1.1)다.
- 개발 초기라 지금 바꾸면 화면 재확인 부담이 적다.

## 할 일 — 파일 단위

### 앱

- `frontend/assets/fonts/` (새로 만듦)
  - `Pretendard-Regular.otf`, `Pretendard-Medium.otf`, `Pretendard-Bold.otf`: 공식 GitHub 배포본에서 내려받는다.
  - `Pretendard-LICENSE.txt`: OFL 1.1 라이선스 원문. 폰트를 함께 배포할 때 넣어야 한다.
- `frontend/src/theme/typography.ts`: `fontFamilies` 값을 `Pretendard-Regular` / `Pretendard-Medium` / `Pretendard-Bold`로 바꾼다. 굵기마다 다른 이름을 쓰는 방식(Android가 커스텀 폰트에 `fontWeight`를 적용하지 않음)은 그대로 둔다.
- `frontend/src/app/_layout.tsx`: `@expo-google-fonts/noto-sans-kr` import 대신 `require('@/assets/fonts/Pretendard-*.otf')`로 불러온다. `useFonts` 키는 `fontFamilies`를 그대로 쓴다.
- `frontend/package.json`, `frontend/package-lock.json`: `@expo-google-fonts/noto-sans-kr` 의존성을 지운다(`npm uninstall`).
- `fontFamily`를 직접 쓰는 화면 12곳은 모두 `fontFamilies`·`textStyles`를 거치므로 바꾸지 않는다. 바꾼 뒤 `NotoSansKR` 문자열이 남지 않았는지 검색으로 확인한다.

### Figma

- 텍스트 스타일 16개(Display/Title/Body/Button/Caption)의 글꼴을 Pretendard로 바꾼다. 굵기는 지금과 같게 대응한다(Regular→Regular, Medium→Medium, Bold→Bold). 크기·줄 높이·자간은 그대로 둔다.
- 스타일을 쓰지 않고 Noto Sans KR을 직접 지정한 글자도 같은 굵기의 Pretendard로 바꾼다. 범위는 화면 페이지(01~10), 시안·검토, Components다. Archive 페이지는 바꾸지 않는다.
- 선행 조건: 예원님 컴퓨터에 Pretendard가 설치돼 Figma에서 보여야 한다. 지금은 Figma 사용 가능 글꼴 목록에 없다.

## 검증 — 단계 → 확인 방법

- 의존성·문자열 → `grep -rn "NotoSansKR\|noto-sans-kr" frontend/src frontend/package.json` 결과 없음
- 정적 검사 → `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test`
- 웹(375×812) mock 모드
  - 개발자 도구에서 글자의 계산된 `font-family`가 Pretendard인지 확인한다.
  - 온보딩, 공고 상세(요약·주택·일정·공고 정보), 내 분석 화면을 열어 줄바꿈·잘림을 스크린샷으로 확인한다.
- Figma → 스크립트로 텍스트 스타일 16개의 글꼴을 읽어 Pretendard인지 확인하고, 화면 몇 개를 스크린샷으로 본다. 남은 Noto Sans KR 글자 수를 센다.
- 기기(iOS·Android) 확인은 Expo Go SDK 문제로 이번에는 생략할 수 있다. 하면 결과 문서에 남긴다.

## 하지 않을 것

- 글자 크기·줄 높이·자간 조정. 폰트만 바꾸고, 줄바꿈 문제가 생긴 화면만 결과 문서에 기록한다(고칠지는 따로 정함).
- SemiBold 등 새 굵기 추가
- Archive 페이지의 글꼴 변경
- 웹 전용 가변 폰트·동적 서브셋 적용

## 열린 질문

1. **폰트 파일 내려받기**: Pretendard 공식 GitHub 릴리스(`orioncactus/pretendard`)의 배포 압축 파일에서 OTF 3개와 라이선스를 꺼내 넣으려고 합니다. 받는 파일과 크기는 받기 직전에 다시 알려 드립니다. 이 방식으로 괜찮을까요? 다른 방법은 npm `pretendard` 패키지를 의존성으로 넣는 것인데, 웹용 파일까지 함께 들어와 무겁습니다.
2. **Figma 설치**: Pretendard를 컴퓨터에 설치해 주셔야 Figma 작업을 할 수 있습니다. 팀원도 설치해야 Figma에서 글자가 「폰트 없음」으로 보이지 않습니다. 팀 공지는 예원님이 해 주실까요?
3. **앱 용량**: OTF 3개로 앱이 약 4~6MB 커집니다. 문제없으면 그대로 진행합니다.
