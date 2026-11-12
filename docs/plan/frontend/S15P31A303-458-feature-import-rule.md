# S15P31A303-458 — 기능 간 import 규칙을 실제 구조에 맞추기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-458
- 브랜치: `docs/S15P31A303-458-feature-import-rule`
- 크기: 큼(공통 규칙을 정하는 설계 결정). 바뀌는 파일은 문서뿐이다.
- 완료 기준(티켓 본문과 다른 점은 아래 「티켓과 달라지는 점」):
  - [ ] 묶음마다 공통 위치로 옮길지, README에 허용으로 적을지 정하고 이유를 기록한다
  - [ ] 정한 대로 `frontend/src/features/README.md`를 고친다. 코드는 바꾸지 않는다
  - [ ] 고친 README 규칙과 어긋나는 import가 남지 않는다

### 티켓과 달라지는 점

티켓은 「옮길지, 예외로 적을지」를 묶음마다 정하기로 했다. 조사해 보니 직접 import가 25곳에서 148곳으로 늘었고, 대부분이 같은 모양이다. 그래서 묶음마다 예외를 두지 않고, **허용하는 것과 허용하지 않는 것을 규칙 하나로 다시 쓴다**(11/09 담당자 결정). 코드는 옮기지 않는다.

## 왜 필요한가

- README는 「도메인끼리 직접 import하지 않는다」고 하지만, develop `38b39de`에는 기능 간 직접 import가 148곳 있다. 11/04에 티켓을 만들 때는 25곳이었다.
- 가져가는 것은 대부분 다른 기능의 `types`, `labels`, `api`, `queryKeys`, `mocks`, 조립용 컴포넌트다. 다른 기능의 화면(`screens/`)을 가져오는 곳은 없다.
- 11/13 팀 미팅(-588)에서 FE 패키지 구조를 설명한다. 문서 규칙이 실제 코드와 반대이면 설명이 맞지 않는다.
- 148곳을 공통 위치로 옮기면 이번 주 S2~S4 연동 작업(내 정보·추가 질문·신청 관리)과 충돌이 많고, 화면 동작은 바뀌지 않는다.

### 현재 묶음 (develop `38b39de`, 테스트 파일 제외)

| 가져가는 기능 → 가져오는 기능 | 곳 | 주로 가져오는 것 |
| --- | --- | --- |
| profile → onboarding | 37 | 질문 정의·프로필 변환·입력 컴포넌트 |
| additionalQuestions → onboarding | 18 | 날짜 처리·입력 컴포넌트·타입 |
| announcementDetail → evidence | 15 | 근거 타입·시트·API·경로 인자 |
| announcementDetail → additionalQuestions | 7 | 추가 질문 시트·흐름·hook |
| announcementDetail → announcements | 6 | 접수 상태·타입·query key |
| application → announcementDetail | 6 | 라벨·타입·API·query key |
| 그 밖의 28묶음 | 59 | 타입·라벨·query key·mock·조립용 컴포넌트 |

## 할 일 — 파일 단위

- `frontend/src/features/README.md`
  - 「도메인끼리 직접 import하지 않는다」를 아래 규칙으로 바꾼다.
    - 다른 기능에서 가져와도 되는 것: 타입(`types`), 화면 문구(`labels`), API 함수(`api`), query key(`queryKeys`), mock, 다른 화면 안에 끼워 쓰도록 만든 컴포넌트(예: 근거 시트, 추가 질문 시트, 상태 확인 시트)
    - 가져오지 않는 것: 다른 기능의 화면(`screens/`). 화면 이동은 `src/app` 라우트로 한다.
    - 둘 이상의 기능이 같이 쓰는 범용 UI(입력 칸·바텀시트 같은 것)와 기능과 상관없는 유틸은 새로 만들 때 `components/`·`hooks/`·`utils/`에 둔다. 이미 기능 폴더에 있는 것은 그 기능을 고칠 때 옮긴다.
  - 「예상 도메인」 목록을 실제 폴더 13개(`additionalQuestions`, `announcementDetail`, `announcements`, `application`, `applicationRecord`, `auth`, `documentCheck`, `evidence`, `home`, `onboarding`, `profile`, `schedule`, `statusConfirmation`)와 한 줄 설명으로 바꾼다.
- `docs/result/frontend/S15P31A303-458-feature-import-rule.md`: 결과 문서. 조사 방법, 묶음 표, 고르지 않은 선택지와 이유를 적는다.

## 검증 — 단계 → 확인 방법

- 규칙과 어긋나는 import가 없는지 → `git grep`으로 `features/` 사이 import 중 `screens/`를 가져오는 줄이 0개인지 확인한다
- 폴더 목록 → `git ls-tree origin/develop frontend/src/features/`와 README 목록이 같은지 확인한다
- 문서만 바뀌므로 lint·typecheck·test는 생략하고, 그 이유를 결과 문서에 적는다

## 하지 않을 것

- 코드 이동. 온보딩 입력 컴포넌트 12개(FieldBox·DateField·OptionRow 등)를 `components/`로 옮기는 일도 이번에는 하지 않는다. 같이 쓰는 기능을 고칠 때 옮긴다.
- 기능 사이의 순환 import 정리(예: 공고 상세 ↔ 근거). 지금 동작에 문제가 없다.
- lint 규칙(예: `import/no-restricted-paths`) 추가

## 열린 질문

- 없음. 방향은 11/09에 「README 규칙만 실제에 맞추기」로 정했다.
