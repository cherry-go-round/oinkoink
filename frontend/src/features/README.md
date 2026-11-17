# src/features

기능별 화면 로직을 둔다. 기능 폴더는 해당 기능 티켓에서 만든다.

```text
features/
└── notice/        # 기능 이름 (camelCase)
    ├── components/       # 이 기능의 컴포넌트
    ├── hooks/            # 이 기능의 API 훅 (useNoticeList, useNoticeCount)
    ├── screens/          # src/app 라우트가 가져다 쓰는 화면 컴포넌트
    ├── api.ts            # API 함수
    ├── queryKeys.ts      # react-query key
    ├── labels.ts         # 화면 문구
    ├── mocks.ts          # mock 응답
    ├── receipt.ts        # 순수 모듈(계산·변환). 테스트는 옆에 receipt.test.ts
    └── types.ts          # 기능 타입
```

- 서버 호출(`useQuery`·`useInfiniteQuery`·`useMutation`)은 `hooks/`의 훅에서만 한다. 화면·컴포넌트는 그 훅을 부르고, 저장·새로고침 뒤 캐시를 다시 받게 하는 `queryClient`의 `invalidateQueries`·`refetchQueries`·`resetQueries`·`removeQueries`만 직접 쓴다. 같은 데이터의 훅 여럿은 한 파일에 둘 수 있다(`home/hooks/useHomeSections.ts`). react-query 없이 API 함수를 바로 부르는 화면·컴포넌트(공고 상세·근거 시트의 파일 열기, 추가 질문 시트의 자녀·세대원 저장, 결과 확인 시트의 저장)는 아직 남아 있고, 옮길 대상이다.
- 틀에 없는 파일: 화면을 그리지 않는 모듈(`flow.ts`·`wording.ts`·`sectionScroll.ts` 등)은 기능 폴더 맨 위에 역할 이름으로 둔다. 웹에서 다르게 동작하면 `<이름>.web.ts`를 옆에 둔다. 한 가지 일을 하는 모듈이 여럿 모이면 하위 폴더로 묶는다(`notification/push/` 푸시 수신·기기 등록, `notification/permission/` 알림 권한·동의 시트 요청). 기능 전체를 감싸는 Provider(`auth/AuthProvider.tsx`)도 맨 위에 둔다.

## 기능 폴더

| 폴더                     | 맡는 것                                     |
| ------------------------ | ------------------------------------------- |
| `auth`                   | 시작·로그인·회원가입·약관                   |
| `onboarding`             | 온보딩 조건 입력과 프로필 저장              |
| `profile`                | 내 정보 조회·수정                           |
| `additionalQuestions`    | 판정에 모자란 정보를 묻는 추가 질문 시트    |
| `home`                   | 홈(공고 건수·일정·내 공고)                  |
| `notice`                 | 공고 목록·검색·필터                         |
| `noticeDetail`           | 공고 상세·주택 상세·내 분석(판정·순위·가점) |
| `evidence`               | 판정 근거 시트·원문 뷰어                    |
| `housingApplicationForm` | 신청 기록 등록                              |
| `housingApplication`     | 신청 목록·신청 상세·상태 변경               |
| `statusConfirmation`     | 지난 일정 결과 확인 시트                    |
| `multipleApplication`    | 중복신청 안내                               |
| `schedule`               | 일정 탭                                     |
| `documentCheck`          | 서류 체크리스트                             |
| `houseLike`              | 공고별 주택 찜·이상형 월드컵·저장됨         |
| `commute`                | 내 장소 등록·출퇴근 경로                    |
| `notification`           | 알림 동의·푸시 기기 등록·알림 설정          |

## 기능 사이 import

다른 기능에서 가져와도 되는 것:

- 타입(`types`), 화면 문구(`labels`), API 함수(`api`), query key(`queryKeys`), mock
- 그 기능의 데이터를 읽거나 바꾸는 훅(예: `auth`의 `useAuth`, `notification`의 `useNotificationConsentSheet`)
- 기능 폴더 맨 위의 순수 모듈(화면을 그리지 않는 계산·변환. 예: `notice/receipt.ts`, `evidence/routeParams.ts`)
- 다른 화면 안에 끼워 쓰도록 만든 컴포넌트(예: `evidence`의 근거 시트, `additionalQuestions`의 추가 질문 시트, `statusConfirmation`의 결과 확인 시트, `multipleApplication`의 안내 줄, `commute`의 출퇴근 패널, `onboarding`의 질문 입력 `QuestionInput`·자녀 추가 시트 `ChildAddSheet`)

가져오지 않는 것:

- 다른 기능의 화면(`screens/`). 화면 이동은 `src/app` 라우트로 한다.

여러 기능이 같이 쓰는 범용 UI(입력 칸·바텀시트 같은 것)와 기능과 상관없는 유틸은 새로 만들 때 `components/`·`hooks/`·`utils/`에 둔다. `onboarding/components`에 있던 입력 칸은 S15P31A303-719에서 `components/form/`·`components/BottomSheet`로, 그 칸이 쓰던 `onboarding/dates.ts`·`format.ts`는 `utils/dateInput.ts`·`utils/amount.ts`로 옮겼다. S15P31A303-720에서는 여러 파일에 복사돼 있던 순수 함수(오늘 날짜·날짜 표기·조사 붙이기·시·도 코드 찾기)를 `utils/`로 모으고, 다른 기능이 `notice/receipt.ts`에서 가져가던 `getAsOfDate`(서버 기준 날짜)는 `utils/date.ts`로, 지역 줄 `getRegionLine`과 `NoticeRegionSummary`는 `utils/region/`으로 옮겼다. 남은 `receipt.ts`(접수일 줄·배지)는 공고 목록·상세만 쓰고, `evidence/routeParams.ts`는 쓰는 곳이 근거 시트도 함께 가져오므로 기능 폴더에 둔다.

## 백엔드 업무 모듈과의 대응

| FE 기능                                                                                                                   | 백엔드 업무 모듈                                            |
| ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `auth`, `onboarding`, `profile`, `commute`                                                                                | `member`                                                    |
| `notice`                                                                                                                  | `notice`                                                    |
| `noticeDetail`, `evidence`                                                                                                | `notice`, `judgment`                                        |
| `additionalQuestions`                                                                                                     | `judgment`, `member`                                        |
| `housingApplication`, `housingApplicationForm`, `statusConfirmation`, `multipleApplication`, `documentCheck`, `houseLike` | `housingapplication`, 일부 `notice`, `judgment`             |
| `notification`                                                                                                            | `notification`                                              |
| `home`, `schedule`                                                                                                        | 여러 모듈의 정보를 조합 (`notice`, `housingapplication` 등) |
