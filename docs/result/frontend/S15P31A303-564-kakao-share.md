# S15P31A303-564 — [FE][FUT·APP] 공고 카카오톡 공유 연동

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-564
- 브랜치: `feat/S15P31A303-564-kakao-share` (origin/develop `38b39de5`에서 분리)
- 계획서: [S15P31A303-564-kakao-share.md](../../plan/frontend/S15P31A303-564-kakao-share.md)
- 디자인: [FUT-16 카톡으로 보내기 시안](https://www.figma.com/design/h5Kfz3c9Fo5ddn5BrFaOmN/?node-id=1802-1152) (11/09, 카드 그림 A 3:2 프론트 리드 선택)
- 한 줄 요약: 공고 상세 상단에 공유 버튼을 달고, 누르면 카카오 SDK 피드 템플릿으로 카카오톡 공유 화면을 연다. 메시지 버튼으로 앱이 열리면 그 공고 상세로 가고, 로그인 전이면 로그인 뒤 그 공고를 연다. 웹·Expo Go는 「앱에서만 공유할 수 있어요.」 토스트만 띄운다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `frontend/package.json`, `package-lock.json` | `@react-native-kakao/share` `^3.2.0`(core·user와 같은 버전) |
| `frontend/app.json` | `@react-native-kakao/core` 플러그인 `android.forwardKakaoLinkIntentFilterToMainActivity: true` |
| `frontend/public/share/kakao-card.png`(새) | 공유 카드 그림 800×534. 웹 배포로 `https://oinkoink.kr/share/kakao-card.png` |
| `frontend/assets/icons/share.svg`(새) | Figma 공고 상세 상단 바의 공유 아이콘 |
| `src/features/announcementDetail/kakaoShare.ts`(새), `.test.ts`(새) | A14 요약 → 피드 템플릿, 공유 실행 |
| `src/features/announcementDetail/sharedNoticeLink.ts`(새), `.test.ts`(새) | 카카오 링크에서 공고 id 꺼내기, 로그인 전 들어온 공고 id 기억 |
| `src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx` | 상단 바 오른쪽 공유 버튼, 결과 토스트 |
| `src/features/auth/kakaoAuthorization.ts` | `canUseKakaoSdk`·`initializeKakaoSdk`를 공유도 쓰게 export. 로그인 동작은 같다 |
| `src/app/+native-intent.tsx` | `kakao{앱 키}://kakaolink?noticeId=…` → `/announcements/{noticeId}` |
| `src/app/_layout.tsx` | 로그인·온보딩을 마치면 기억한 공고 상세를 연다 |

## 3. 코드

### 메시지(A14 → 피드 템플릿)

API 명세 「A14 카카오톡 공유 메시지」(-576) 그대로다. 새 API는 없다.

| 템플릿 값 | 값 |
| --- | --- |
| `content.title` | `title` |
| `content.description` | `getReceiptLine(receipt)`. 공고 카드와 같은 문구다. 끝날짜가 없으면 마감일을 쓰지 않는다(「접수일 2026.11.10 ~」) |
| `content.imageUrl`·`imageWidth`·`imageHeight` | `https://oinkoink.kr/share/kakao-card.png`, 800, 534 |
| `content.link`, 버튼 「공고 보러 가기」 | `webUrl`·`mobileWebUrl` `https://oinkoink.kr/announcements/{noticeId}`, `androidExecutionParams` `{ noticeId }` |

- 그림은 Figma 시안의 「카드 그림 A (3:2)」를 800×534 PNG로 내보냈다(약 300KB). 카카오 문서의 기본 템플릿 조건(최소 200×200, 최대 5MB)을 지킨다.
- `/assets/`는 nginx가 1년 캐시하므로 `/share/`에 뒀다. 그림을 바꿀 때 이름을 바꾸지 않아도 된다.
- `shareFeedTemplate`의 `useWebBrowserIfKakaoTalkNotAvailable`은 기본값(true)이다. 카카오톡이 없으면 SDK가 웹 공유 화면을 연다.

### 환경별 동작

| 환경 | 판단 | 결과 |
| --- | --- | --- |
| APK·개발 빌드 | `canUseKakaoSdk()` | SDK 초기화 → 카카오톡 공유 화면. 실패하면 「카카오톡으로 공유하지 못했어요」 토스트 |
| 웹·Expo Go | 그 밖 | 공유하지 않고 「앱에서만 공유할 수 있어요.」 토스트(사용자 결정, 배포 담당에게 전달) |

- SDK 모듈은 로그인처럼 쓸 때만 불러온다(Expo Go에 네이티브 모듈이 없음, -609와 같은 이유).
- SDK 초기화는 로그인과 공유가 같은 Promise 하나를 쓴다(`initializeKakaoSdk`). 로그인 쪽은 `@react-native-kakao/user`를 불러오는 순서만 바뀌었다.
- 공유 버튼은 A14 요약을 받은 뒤에만 보인다. 스크랩(북마크) 아이콘은 넣지 않았다.

### 링크로 앱 열기

- `forwardKakaoLinkIntentFilterToMainActivity`로 `kakao{앱 키}://kakaolink` 인텐트가 `MainActivity`로 온다.
- `+native-intent.tsx`가 이 링크를 `/announcements/{noticeId}`로 바꾼다. `noticeId`가 없으면 첫 화면이다. expo-router가 전체 주소를 넘기는지 경로만 넘기는지 확인하지 못해 `kakaolink?…`·`/kakaolink?…`도 받게 했다(`getNoticeIdFromKakaoLink`).
- 로그인 전이면 보호된 화면이라 시작 화면이 뜬다. 그래서 링크를 받을 때 공고 id를 메모리에 기억하고(`setPendingSharedNoticeId`), 루트 레이아웃이 로그인·온보딩을 마친 시점에 그 공고로 `push`한다. 이미 로그인돼 링크가 바로 그 화면을 열었으면 기억만 지운다. 앱을 끄면 기억도 사라진다.
- 테스트 파일을 `src/app` 아래 두면 화면 경로로 잡히므로, 변환 로직은 `sharedNoticeLink.ts`에 두고 거기서 테스트했다. `redirectSystemPath` 자체는 테스트하지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` | 통과 |
| `npm run lint` | 통과 |
| `npm run format:check` | 통과 |
| `npm test` | 49개 파일, 648개 통과. 새 `kakaoShare.test.ts` 7개, `sharedNoticeLink.test.ts` 포함 |
| 웹 mock(`frontend-564-mock`, 375×812) | 공고 상세 상단 오른쪽에 공유 아이콘. 누르면 「앱에서만 공유할 수 있어요.」 토스트. 콘솔 오류 없음 |
| 개발 서버 `GET /share/kakao-card.png` | 200 `image/png` 308127바이트 |
| `CI=1 npx expo prebuild --platform android --no-install`(확인 후 `android/` 삭제, `package.json` 원복) | `MainActivity`에 `android:host="kakaolink"`·`android:scheme="kakao{네이티브 앱 키}"` 인텐트 필터가 들어감 |

- 생략·실행 불가 항목과 이유
  - **실기기 확인**: 하지 않았다. 공유 화면 열기, 메시지 모양(그림 비율·제목 줄 수·하단 앱 이름), 버튼으로 앱 열기(로그인·로그아웃 상태), 앱 없는 사람이 눌렀을 때 웹/스토어 중 어디로 가는지를 APK로 봐야 한다. -609 로그인 확인과 같은 APK로 한다(배포 담당).
  - **배포 주소의 그림**: develop 머지·웹 배포 뒤에야 열린다. 배포 뒤 `curl -I https://oinkoink.kr/share/kakao-card.png`가 `image/png`인지 확인해야 한다. 파일이 없으면 nginx가 `200 text/html`을 주므로 오류로 보이지 않는다.
- 최신 기준 브랜치 반영 여부: 커밋 뒤 `origin/develop` `4ae25f28`로 rebase했다(충돌 없음). rebase 뒤 `npm ci`, `typecheck`·`lint`·`format:check` 통과, `npm test` 49개 파일 648개 통과.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 「공유를 누르면 카카오톡 공유 화면이 열린다」, 「메시지에 공고명·마감일·링크가 들어간다」, 「링크를 누르면 앱의 공고 상세가 열린다(앱이 없으면 웹/스토어)」: 코드와 단위 테스트, prebuild 매니페스트까지 확인했다. 실기기 확인 전이다.
- 남은 작업·위험
  - 카카오 문서에 허용 비율 범위와 `imageWidth`·`imageHeight`의 효과가 없다. 3:2가 잘리는지 실기기에서 본다.
  - 메시지 하단 앱 이름·아이콘은 카카오 콘솔 「앱 기본 정보」 값이다. 시안의 「어디살까」와 같은지 가은님께 확인한다.
  - 새 네이티브 모듈이라 새 APK를 설치해야 반영된다(OTA 불가).
  - Figma 시안의 글꼴은 Noto Sans KR이다(작업 도구에 Pretendard 없음). 시안을 확정 섹션으로 옮길 때 바꾼다.
- 전달 상태: 커밋·push·MR 전.
