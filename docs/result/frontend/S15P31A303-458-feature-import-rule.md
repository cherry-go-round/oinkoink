# S15P31A303-458 — 기능 간 import 규칙을 실제 구조에 맞추기

## 1. 머리말

- 티켓: [S15P31A303-458](https://ssafy.atlassian.net/browse/S15P31A303-458)
- 브랜치: `docs/S15P31A303-458-feature-import-rule`
- 계획서: [S15P31A303-458-feature-import-rule.md](../../plan/frontend/S15P31A303-458-feature-import-rule.md)
- 한 줄 요약: `features/README.md`의 「도메인끼리 직접 import하지 않는다」를 실제 구조에 맞는 규칙으로 바꿨다. 다른 기능의 타입·라벨·API·query key·mock·조립용 컴포넌트는 가져와도 되고, 화면은 가져오지 않는다. 코드는 옮기지 않았다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/README.md` | 폴더 예시를 실제 폴더(`announcements/`)로 바꿨다. 「예상 도메인」을 실제 기능 폴더 13개 표로 바꿨다. 「기능 사이 import」 절을 새로 썼다 |
| `docs/plan/frontend/S15P31A303-458-feature-import-rule.md` | 계획서 |
| 이 문서 | 결과 문서 |

## 3. 코드

**조사.** develop `38b39de`에서 `frontend/src/features/<기능>/` 파일이 다른 기능 폴더를 import하는 줄을 모두 셌다(테스트 파일 제외). 티켓을 만들 때(11/04, `ac53c7e`) 25곳이던 것이 148곳, 34묶음이었다.

| 가져가는 기능 → 가져오는 기능 | 곳 | 주로 가져오는 것 |
| --- | --- | --- |
| profile → onboarding | 37 | 질문 정의·프로필 변환·입력 컴포넌트 |
| additionalQuestions → onboarding | 18 | 날짜 처리·입력 컴포넌트·타입 |
| announcementDetail → evidence | 15 | 근거 타입·시트·API·경로 인자 |
| announcementDetail → additionalQuestions | 7 | 추가 질문 시트·흐름·hook |
| announcementDetail → announcements | 6 | 접수 상태·타입·query key |
| application → announcementDetail | 6 | 라벨·타입·API·query key |
| 그 밖의 28묶음 | 59 | 타입·라벨·query key·mock·조립용 컴포넌트 |

가져가는 것은 모두 `types`·`labels`·`api`·`queryKeys`·`mocks`이거나, 다른 화면 안에 끼워 쓰는 컴포넌트·hook이다. 다른 기능의 `screens/`를 가져오는 곳은 없다.

**규칙을 이렇게 정한 이유.**

- 지금 코드가 이미 따르는 선이 「화면은 안 가져오고, 계약(타입·API)과 끼워 쓰는 부품은 가져온다」였다. 이 선을 규칙으로 적으면 코드를 바꾸지 않고 문서와 코드가 맞는다.
- 공고 상세 안에서 근거 시트를 열고, 홈에서 결과 확인 시트를 여는 것처럼, 한 화면이 다른 기능의 시트를 띄우는 것은 이 앱의 기본 흐름이다. 이런 컴포넌트를 공통 폴더로 올리면 기능 폴더가 화면만 남은 껍데기가 된다.
- 화면 이동은 이미 모두 `src/app` 라우트를 거친다. 화면 import를 막는 규칙은 지금 상태를 그대로 지킨다.

**고르지 않은 선택지.**

- 묶음마다 공통 위치로 옮기기: 148곳 중 대부분이 내 정보·추가 질문·신청 관리 파일이다. 이번 주 S2~S4 연동 작업과 충돌하고, 화면 동작은 바뀌지 않는다.
- 온보딩 입력 컴포넌트 12개만 `components/`로 옮기기: 다섯 기능이 함께 쓰는 진짜 공통 UI라 옮길 가치는 있다. 하지만 약 30개 파일의 import가 바뀐다. README에 「그 기능을 고칠 때 옮긴다」로 적어 두었다.

**README 구성.** 처음 읽는 사람이 폴더 → 맡는 기능 → import 규칙 순서로 보게 했다. 폴더 예시는 `api.ts`·`queryKeys.ts`·`labels.ts`·`mocks.ts`까지 실제 파일 이름으로 보여 준다. 이것이 다른 기능이 가져가도 되는 파일이다. 예전 예시의 「단수」 이름 규칙은 실제 폴더(`announcements`, `additionalQuestions`)와 맞지 않아 뺐다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `features/` 아래에서 다른 기능의 `@/features/<기능>/screens`를 import하는 줄 검색 | 0줄. 새 규칙과 어긋나는 import가 없다 |
| `ls -d features/*/`와 README 표의 폴더 이름 비교 | 13개 모두 같다 |
| 예시의 훅 이름(`useNoticeList`, `useNoticeCount`) | `features/announcements/hooks/`에 있다 |
| `prettier --check src/features/README.md`(프로젝트 prettier 3.9.10) | 성공 |

- 생략·실행 불가 항목과 이유: 문서만 바뀌어 lint·typecheck·test는 실행하지 않았다.
- 최신 기준 브랜치 반영 여부: `origin/develop` `38b39de`에서 브랜치를 만들었다. 커밋 직전에 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 티켓 본문의 「옮기거나」와 「타입 검사·린트·테스트 통과」는 코드를 옮기지 않기로 해서(계획서 「티켓과 달라지는 점」) 해당하지 않는다.
- 남은 작업·위험
  - 온보딩 입력 컴포넌트(FieldBox·DateField·OptionRow 등)는 여전히 `onboarding/components`에 있다. 내 정보·추가 질문·로그인·신청 기록을 고칠 때 `components/`로 옮겨야 한다.
  - 규칙을 자동으로 막는 lint는 없다. MR 리뷰에서 확인해야 한다.
  - 기능 사이 순환 import(공고 상세 ↔ 근거, 공고 상세 ↔ 추가 질문 등)는 그대로다. 지금 동작에 문제는 없다.
- 전달 상태: 미커밋. 커밋·push·MR은 각각 승인이 필요하다.
