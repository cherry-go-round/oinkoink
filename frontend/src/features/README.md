# src/features

도메인별 화면 로직을 둔다. 도메인 폴더는 해당 기능 티켓에서 만든다.

```text
features/
└── announcement/         # 도메인 이름 (단수, camelCase)
    ├── components/       # 이 도메인에서만 쓰는 컴포넌트
    ├── hooks/            # 이 도메인의 API 훅 (useAnnouncement, useAnnouncementList)
    ├── screens/          # src/app 라우트가 가져다 쓰는 화면 컴포넌트
    └── types.ts          # 도메인 타입
```

- 예상 도메인: `auth`(가입·로그인), `profile`(조건 입력·마이페이지), `announcement`(공고 목록·상세·지도), `compare`(비교·추천), `favorite`(관심 공고), `application`(신청 준비), `chat`(AI 채팅), `admin`(관리자 검수).
- 도메인 간 의존이 생기면 공통 부분을 `components/`·`hooks/`·`utils/`로 올린다. 도메인끼리 직접 import하지 않는다.
