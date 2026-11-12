# S15P31A303-516 — [FE][COM] 앱·디자인 폰트를 Noto Sans KR에서 Pretendard로 교체

## 1. 머리말

- 티켓: [S15P31A303-516](https://ssafy.atlassian.net/browse/S15P31A303-516)
- 브랜치: `feat/S15P31A303-516-pretendard-font` (`origin/develop` ddc1c31에서 분리)
- 계획서: [S15P31A303-516 계획](../../plan/frontend/S15P31A303-516-pretendard-font.md)
- 한 줄 요약
  - 앱 폰트를 Pretendard Regular·Medium·Bold로 바꾸고, Noto Sans KR 의존성을 지웠다.
  - Figma 텍스트 스타일 교체는 Pretendard 설치를 기다리는 중이다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/assets/fonts/Pretendard-Regular.otf`, `-Medium.otf`, `-Bold.otf` | 새로 넣음. Pretendard v1.3.9 공식 배포본(`Pretendard-1.3.9.zip`)의 `public/static/`에서 꺼냄. 개당 약 1.6MB |
| `frontend/assets/fonts/Pretendard-LICENSE.txt` | 새로 넣음. 배포본의 `LICENSE.txt`(SIL OFL 1.1) 원문 |
| `frontend/src/theme/typography.ts` | `fontFamilies` 값을 `Pretendard-Regular` / `Pretendard-Medium` / `Pretendard-Bold`로 바꿈 |
| `frontend/src/app/_layout.tsx` | `@expo-google-fonts/noto-sans-kr` import를 지우고 `useFonts`에서 `require('@/assets/fonts/Pretendard-*.otf')`로 불러옴 |
| `frontend/package.json`, `frontend/package-lock.json` | `@expo-google-fonts/noto-sans-kr` 의존성 삭제 |

## 3. 코드

- **폰트 이름 한 곳만 바꿈**
  - 화면들은 모두 `fontFamilies`·`textStyles`를 거쳐 폰트를 쓴다. 그래서 `typography.ts`의 이름과 `_layout.tsx`의 불러오기만 바꿔서 앱 전체가 바뀐다.
  - `fontFamily`를 직접 쓰는 화면 12곳도 손대지 않았다.
- **굵기마다 다른 이름 유지**: Android는 커스텀 폰트에 `fontWeight`를 적용하지 않는다. 그래서 굵기마다 별도 폰트 이름을 쓰는 기존 방식을 그대로 뒀다. 크기·줄 높이·자간도 그대로다.
- **lock 파일은 해당 항목만 지움**
  - `npm uninstall`을 그대로 쓰면 로컬 npm 버전 차이로 다른 패키지의 `libc` 항목까지 지워졌다.
  - 그래서 lock 파일을 되돌린 뒤 `@expo-google-fonts/noto-sans-kr` 두 군데(루트 의존성, 패키지 항목)만 지웠다. diff는 7줄 삭제뿐이다.
- **폰트 파일만 저장소에 넣음**: 47.3MB 압축 파일은 저장소 밖 임시 폴더에 풀었고, 저장소에는 OTF 3개와 라이선스만 넣었다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `grep -rn "NotoSansKR\|noto-sans-kr" frontend/src frontend/package.json` | 결과 없음 |
| `npx expo lint --no-cache` | 성공(exit 0) |
| `npm test` | 34개 스위트, 508개 테스트 모두 통과 |
| `npm run typecheck` | 오류 38건. 모두 저장소에 없는 로컬 중복 파일(`mocks 2.ts`, `labels 3.ts` 등 이름에 「 2」「 3」이 붙은 미추적 파일)에서 나옴. 이번 변경 파일과 추적 파일에는 오류 없음 |
| `npm run format:check` | 경고 1건. 로컬 미추적 파일 `types 3.ts`만 해당. 이번 변경 파일은 통과 |
| 웹(375×812) mock 모드 · 글꼴 | 화면 글자의 계산된 `font-family`가 `Pretendard-Regular/Medium/Bold` 세 가지뿐이고, 세 폰트 모두 `loaded` 상태 |
| 웹 mock · 화면 | 스플래시, 홈, 공고 목록, 공고 상세(신청 유형 시트, 판정 요약), 내 분석(신청 자격·순위)에서 글자 잘림 없음. 콘솔 오류 없음 |

- 줄바꿈 관찰: 공고 상세 제목 「제주 청년 매입임대주택 입주자 모집 공고」가 「공 / 고」로 한 글자만 다음 줄로 넘어간다. 폰트 폭 차이 때문인지 기존에도 그랬는지는 비교하지 않았다. 고칠지는 따로 정한다(계획서 「하지 않을 것」).
- 생략·실행 불가 항목
  - 온보딩 화면: mock 모드가 로그인·온보딩 완료 상태라 `/onboarding`이 홈으로 넘어가서 열어 보지 못했다.
  - 기기(iOS·Android) 확인: Expo Go SDK 버전 문제(SDK 57)로 하지 않았다.
  - typecheck·format:check의 로컬 미추적 파일 오류는 CI(깨끗한 checkout)에서는 나오지 않는다. 다만 로컬에서 깨끗한 checkout으로 다시 돌려 보지는 않았다.
- 최신 기준 브랜치 반영: `origin/develop` ddc1c31에서 분리했고, 그 뒤로 develop은 바뀌지 않았다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - **「Figma 텍스트 스타일 16개가 Pretendard다」**: Figma에서 아직 Pretendard를 쓸 수 없다(사용 가능 글꼴 목록에 없음). 예원님 컴퓨터에 Pretendard를 설치한 뒤 이 브랜치와 별개로 Figma를 바꾼다.
  - 「주요 화면 줄바꿈·잘림 없음」: 온보딩은 확인하지 못했다. 공고 상세 제목의 한 글자 줄바꿈은 위에 기록했다.
- 위험
  - 앱 용량이 폰트 파일만큼(약 4.7MB) 커진다.
  - Figma를 여는 팀원도 Pretendard를 설치해야 「폰트 없음」으로 보이지 않는다. 팀 공지가 필요하다.
- 공용 코드 변경: `src/app/_layout.tsx`, `src/theme/typography.ts`, `package.json`·`package-lock.json`
- 전달 상태: 커밋·push·MR 전.
