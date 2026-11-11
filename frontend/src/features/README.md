# src/features

기능별 화면 로직을 둔다. 기능 폴더는 해당 기능 티켓에서 만든다.

```text
features/
└── announcements/        # 기능 이름 (camelCase)
    ├── components/       # 이 기능의 컴포넌트
    ├── hooks/            # 이 기능의 API 훅 (useNoticeList, useNoticeCount)
    ├── screens/          # src/app 라우트가 가져다 쓰는 화면 컴포넌트
    ├── api.ts            # API 함수
    ├── queryKeys.ts      # react-query key
    ├── labels.ts         # 화면 문구
    ├── mocks.ts          # mock 응답
    └── types.ts          # 기능 타입
```

## 기능 폴더

| 폴더                  | 맡는 것                                     |
| --------------------- | ------------------------------------------- |
| `auth`                | 시작·로그인·회원가입·약관                   |
| `onboarding`          | 온보딩 조건 입력과 프로필 저장              |
| `profile`             | 내 정보 조회·수정                           |
| `additionalQuestions` | 판정에 모자란 정보를 묻는 추가 질문 시트    |
| `home`                | 홈(공고 건수·일정·내 공고)                  |
| `announcements`       | 공고 목록·검색·필터                         |
| `announcementDetail`  | 공고 상세·주택 상세·내 분석(판정·순위·가점) |
| `evidence`            | 판정 근거 시트·원문 뷰어                    |
| `applicationRecord`   | 신청 기록 등록                              |
| `application`         | 신청 목록·신청 상세·상태 변경               |
| `statusConfirmation`  | 지난 일정 결과 확인 시트                    |
| `schedule`            | 일정 탭                                     |
| `documentCheck`       | 서류 체크리스트                             |
| `houseLike`           | 공고별 주택 찜·이상형 월드컵·저장됨         |

## 기능 사이 import

다른 기능에서 가져와도 되는 것:

- 타입(`types`), 화면 문구(`labels`), API 함수(`api`), query key(`queryKeys`), mock
- 다른 화면 안에 끼워 쓰도록 만든 컴포넌트(예: `evidence`의 근거 시트, `additionalQuestions`의 추가 질문 시트, `statusConfirmation`의 결과 확인 시트)

가져오지 않는 것:

- 다른 기능의 화면(`screens/`). 화면 이동은 `src/app` 라우트로 한다.

여러 기능이 같이 쓰는 범용 UI(입력 칸·바텀시트 같은 것)와 기능과 상관없는 유틸은 새로 만들 때 `components/`·`hooks/`·`utils/`에 둔다. 이미 기능 폴더에 있는 것(예: `onboarding/components`의 입력 칸)은 그 기능을 고칠 때 옮긴다.
