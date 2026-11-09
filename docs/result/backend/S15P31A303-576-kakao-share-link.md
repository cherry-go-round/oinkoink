# S15P31A303-576 — [BE][FUT·APP] 공고 카카오톡 공유 링크와 앱 열기 연결

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-576
- 브랜치: `docs/S15P31A303-576-kakao-share-link` (origin/develop `453280e1`, -609 머지 포함)
- 계획서: [S15P31A303-576-kakao-share-link.md](../../plan/backend/S15P31A303-576-kakao-share-link.md)
- 한 줄 요약: 공고 카카오톡 공유에 새 API·App Links를 두지 않기로 정하고, A14로 메시지를 만드는 법과 공유 링크 규칙(웹 주소, 앱 실행 파라미터 `noticeId`)을 FE-BE API 명세에 적었다. BE 코드 변경은 없다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `docs/api/notice-analysis-api.md` | 변경 이력 「11/09 카카오톡 공유 링크 (-576)」, 빠른 탐색 「공고 상세」에 카카오톡 공유, A14 「역할」에 공유 메시지, 새 절 「A14 카카오톡 공유 메시지 (-576)」 |
| `docs/plan/backend/…-576-…md`, `docs/result/backend/…-576-…md` | 계획서·결과 문서 |

## 3. 코드(문서 구성과 결정)

### 결정

| 완료 기준 | 결정 | 이유 |
| --- | --- | --- |
| 공고 공유 정보 API | **두지 않는다. A14로 충분** | 메시지 값(공고명 `title`, 마감 `receipt.end`)이 A14에 있고, 공고 상세 화면이 이미 A14를 불러 둔다. 링크는 `noticeId`로 FE가 만든다 |
| 공유 URL을 앱으로 연결 | **카카오 앱 실행 파라미터로 연다. App Links·nginx는 두지 않는다** | 카카오톡 공유 메시지는 `androidExecutionParams`로 `kakao{네이티브 앱 키}://kakaolink?…`를 열어 앱을 바로 실행한다. 서버 인증 파일(`assetlinks.json`)이 필요 없다 |
| 로그인 | **공고는 지금처럼 로그인이 필요하다** | 주로 「나와의 채팅」으로 보낼 것으로 본다. 로그인 없이 공고를 열려면 공고 API 4개와 앱·웹 전체의 로그인 보호를 바꿔야 해 범위가 크다. 로그인 뒤 그 공고로 보내는 처리는 -564 |

결정은 모두 사용자 확인을 받았다(계획서 열린 질문 1~4).

### 명세에 적은 공유 링크 규칙

- 웹 링크(`webUrl`·`mobileWebUrl`): `https://oinkoink.kr/announcements/{noticeId}`
- 앱 실행 파라미터(`androidExecutionParams`): `{ "noticeId": "{noticeId}" }`. 키 이름 고정
- 마감 표기: `receipt.end`가 `null`이면 마감일을 쓰지 않고, `rolling`·`rounds[]`는 A11 카드·A14 상단과 같은 규칙
- 카카오톡 밖에 붙인 `oinkoink.kr` 주소는 웹으로 열린다(App Links가 없으므로)

### 근거

- 카카오 공유 SDK: rnkakao.mjstudio.net share 문서. `shareFeedTemplate`, `KakaoTemplateLink`(`webUrl`·`mobileWebUrl`·`androidExecutionParams`), Android 실행 링크 `kakao${NATIVE_APP_KEY}://kakaolink?${androidExecutionParams}`, Expo 플러그인 옵션 `android.forwardKakaoLinkIntentFilterToMainActivity`.
- 「나에게 바로 보내기」(`send*TemplateToMe`)는 메시지 전송 동의항목이 추가로 필요해 쓰지 않는다. 받는 사람 고르기 화면의 「나와의 채팅」을 쓴다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| A14 명세와 BE 응답 대조(`NoticeSummaryResponse`, `NoticePageResponse.Receipt`·`DateTime`) | `title`, `receipt.end`(`date`, `time` nullable), `rolling`, `rounds`, `noticeId`가 명세와 같다. `end`가 nullable이라 마감 미정 규칙을 명세에 넣었다 |
| `curl https://oinkoink.kr/announcements/notice-test-id` | 200 `text/html`, `<title>어디살까</title>`(웹 앱이 이 경로를 연다) |
| `curl https://oinkoink.kr/api/notices/notice-test-id` | 401(로그인 필요. 명세의 로그인 규칙과 같다) |
| 웹 공고 상세 라우트 | `frontend/src/app/announcements/[id].tsx`가 있다 |

- 생략·실행 불가 항목과 이유
  - BE 테스트·빌드: 문서만 바뀌어 실행하지 않았다(티켓 작업 절차의 문서 전용 생략). 완료 기준 「테스트 작성·통과」는 BE 코드가 없어 해당 없음.
  - 실제 공유·앱 열기: FE -564 구현과 APK가 있어야 확인할 수 있다. 확인하지 못했다.
  - 앱이 없는 사람이 버튼을 눌렀을 때 웹 링크로 가는지 마켓 URL로 가는지: 카카오 공식 문서(조회 시 404)로 확인하지 못했다. 실기기에서 확인한다.
- 최신 기준 브랜치 반영 여부: origin/develop `453280e1`(-609 머지) 위에서 작업했다. MR 전에 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 「테스트 작성·통과」는 해당 없음(BE 코드 변경 없음).
- 남은 작업·위험
  - FE -564가 할 일: 공유 버튼·메시지(`shareFeedTemplate`, `imageUrl` 필수), `app.json` 카카오 플러그인에 `forwardKakaoLinkIntentFilterToMainActivity: true`, `+native-intent.tsx`에서 `kakaolink?noticeId=` → `/announcements/{noticeId}`, 로그인 뒤 그 공고로 이동.
  - 카카오 콘솔: 웹 링크가 메시지 버튼에서 열리려면 플랫폼 키(JavaScript 키 또는 웹 도메인)에 `https://oinkoink.kr`이 등록돼 있어야 할 수 있다. -564 확인 때 본다.
  - -609 실기기 확인(로그인)도 -564 뒤 APK 한 번으로 같이 한다.
- 전달 상태: 커밋·push·MR 전. -564 댓글 미등록.
