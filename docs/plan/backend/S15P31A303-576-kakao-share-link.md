# S15P31A303-576 — [BE][FUT·APP] 공고 카카오톡 공유 링크와 앱 열기 연결

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-576
- 브랜치: `docs/S15P31A303-576-kakao-share-link` (origin/develop `453280e1`, -609 머지 포함, worktree `.claude/worktrees/S15P31A303-576`)
- 크기: 보통(설계 결정과 명세 문서). 제안대로면 BE 코드 변경 없음
- 완료 기준:
  - [ ] 공고 공유 정보 API(공고명, 접수 마감일, 공유 URL). 기존 A14 공고 요약으로 충분하면 그 결정을 기록한다
  - [ ] 공유 URL을 앱 링크로 연결한다. Android App Links용 `assetlinks.json` 등 nginx 설정이 필요하면 범위를 확인한다
  - [ ] 테스트 작성·통과, FE-BE API 명세 반영
- 관련: FE -564(공고 카카오톡 공유 연동, 조은진 님), FE -609(카카오 SDK·네이티브 앱 키, MR !330 열림)

## 왜 필요한가

공고 상세에서 카카오톡으로 공고를 보내고, 받은 사람이 링크를 누르면 앱의 공고 상세가 열려야 한다(-564). 메시지에 넣을 값과 링크를 BE가 새로 줘야 하는지, 앱을 여는 데 서버 설정(App Links)이 필요한지 정한다.

## 조사 결과

### 1. 메시지 값은 A14로 충분하다

-564 메시지에 필요한 값은 공고명·마감일·링크다. A14(`GET /notices/{noticeId}`)가 이미 준다.

| 메시지 값 | A14 필드 |
| --- | --- |
| 공고명 | `title` |
| 접수 마감일 | `receipt.end.date`·`receipt.end.time`(상시 모집 `rolling`, 회차 `rounds[]`, 미정 `dateStatus`도 같이 옴) |
| 공유 링크 | 응답에 없다. 하지만 `noticeId`로 FE가 만든다(아래 2) |

공고 상세 화면은 이미 A14를 불러 두므로, 공유 버튼은 추가 호출 없이 메시지를 만든다. 새 API를 두면 같은 값을 두 번 내리게 된다.

### 2. 공유 링크 — 웹 주소 + 카카오 앱 실행 파라미터

카카오 SDK(`@react-native-kakao/share`, -609와 같은 패키지 묶음)의 피드 메시지 링크는 칸이 나뉜다.

| 칸 | 값(제안) | 쓰이는 곳 |
| --- | --- | --- |
| `androidExecutionParams` | `{ noticeId: "<공고 ID>" }` | Android 카카오톡에서 앱이 설치돼 있으면 `kakao{네이티브 앱 키}://kakaolink?noticeId=…`로 앱을 연다 |
| `mobileWebUrl` | `https://oinkoink.kr/announcements/<공고 ID>` | 모바일 카카오톡의 웹 링크 |
| `webUrl` | 같은 주소 | PC 카카오톡 |

- 웹 공고 상세 라우트 `frontend/src/app/announcements/[id].tsx`가 이미 있어 웹 주소를 새로 만들 필요가 없다.
- 출처: rnkakao.mjstudio.net share 문서(`shareFeedTemplate`, `KakaoTemplateLink`, Android `kakao${NATIVE_APP_KEY}://kakaolink?…`, Expo 플러그인 `android.forwardKakaoLinkIntentFilterToMainActivity`).
- 확인 못 한 것: 앱이 **없을 때** 카카오톡이 웹 링크로 가는지, 콘솔에 등록한 마켓 URL로 가는지는 카카오 공식 문서(조회 시 404)로 확인하지 못했다. -564 실기기 확인에서 본다.

### 3. App Links(`assetlinks.json`)·nginx는 필요 없다(제안)

App Links는 `https://oinkoink.kr/...` 링크를 눌렀을 때 브라우저 대신 앱이 열리게 하는 Android 기능이다. 서버에 `/.well-known/assetlinks.json`(서명 키 SHA-256)을 두어야 한다.

카카오톡 공유는 위 2의 **카카오 앱 실행 파라미터**로 앱을 직접 연다. 카카오가 이미 설치된 앱을 네이티브 앱 키로 찾아 열기 때문에 App Links가 없어도 된다. 그래서 이번 범위에서 `assetlinks.json`·nginx 변경은 하지 않는다.

App Links가 따로 필요한 경우: 카카오톡이 아닌 곳(문자, 다른 메신저, 브라우저)에 붙인 `oinkoink.kr` 주소로도 앱이 열려야 할 때. 그때는 별도 티켓으로 한다.

## 할 일 — 파일 단위(제안대로일 때)

- `docs/api/notice-analysis-api.md`
  - A14 「역할」에 카카오톡 공유 메시지(-564)를 추가하고, 메시지 값과 A14 필드의 대응 표(위 1)를 「A14 공유 메시지」 절로 둔다
  - 공유 링크 규칙(위 2): 웹 주소 형식, `androidExecutionParams` 키 이름 `noticeId`, 앱이 받은 링크를 공고 상세로 여는 일은 FE(-564) 몫
  - App Links를 두지 않는 이유(위 3) 한 줄
  - 빠른 탐색 「공고 상세」 행에 공유 표기, 변경 이력 한 줄
- 결과 문서 `docs/result/backend/S15P31A303-576-kakao-share-link.md`
- Jira: -564에 결정(A14 사용, 링크 규칙, 앱 쪽 할 일: 플러그인 `forwardKakaoLinkIntentFilterToMainActivity`, `+native-intent.tsx`에서 `kakaolink?noticeId=` → `/announcements/{id}`)을 공유하는 댓글(내용 확인받은 뒤)

## 검증 — 단계 → 확인 방법

- 문서 전용 → BE 테스트·빌드는 실행하지 않는다(티켓 작업 절차의 문서 전용 생략). 이유를 결과 문서에 적는다
- 명세 대조 → A14 응답 예시·필드 표와 실제 `NoticeDetailResponse`(BE) 필드 이름이 같은지 코드에서 확인
- 링크 → `https://oinkoink.kr/announcements/<실제 공고 ID>`가 배포 웹에서 공고 상세로 열리는지 브라우저로 확인(로그인 필요 여부 포함)
- 앱 열기 → 실기기 확인은 -564·-609 APK에서 한다. 이 티켓에서는 확인하지 못한다고 결과 문서에 적는다

## 하지 않을 것

- 새 공유 정보 API(열린 질문 1에서 필요하다고 정하면 범위를 다시 잡는다)
- Android App Links·`assetlinks.json`·nginx 설정
- FE 공유 버튼·메시지 템플릿·딥링크 처리(-564)
- 공유 메시지 이미지(`imageUrl`은 피드 템플릿 필수값. 어떤 이미지를 쓸지는 -564에서 정한다)

## 열린 질문

1. ~~새 API~~ → **결정(사용자 확인): 새 API 없이 A14로 충분하다.** BE 코드 변경 없음, 「테스트 작성·통과」는 해당 없음으로 기록한다.
2. ~~앱 열기 방식~~ → **결정(사용자 확인): App Links 없이 카카오 앱 실행 파라미터로 연다.**
3. ~~로그인하지 않은 수신자~~ → **결정(사용자 확인): 공고는 지금처럼 로그인이 필요하다.** 받은 사람이 로그인하지 않았으면 로그인 화면이 먼저 뜨고, 로그인 뒤 그 공고로 이동하는 처리는 -564가 한다. 공유는 카카오톡 받는 사람 고르기 화면(`shareFeedTemplate`)을 쓰고 「나와의 채팅」도 거기서 고른다(나에게 바로 보내기는 메시지 전송 동의항목이 추가로 필요해 쓰지 않는다).
4. ~~-564와의 순서~~ → **-609가 develop에 머지됐다(`453280e1`, 사용자 머지).** -564는 develop에서 시작한다. 로그인·공유 실기기 확인은 -564 뒤 APK 한 번으로 같이 한다.
