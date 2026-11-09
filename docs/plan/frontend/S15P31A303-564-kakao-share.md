# S15P31A303-564 — 공고 카카오톡 공유

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-564
- 브랜치: `feat/S15P31A303-564-kakao-share`
- 크기: 보통. 의존성·`app.json` 네이티브 설정·딥링크 처리가 바뀐다.
- 디자인: [NTC-04 공고 상세 상단 바](https://www.figma.com/design/h5Kfz3c9Fo5ddn5BrFaOmN/?node-id=384-163)의 공유 아이콘. 공유 카드는 시안·검토의 [FUT-16 카톡으로 보내기 시안](https://www.figma.com/design/h5Kfz3c9Fo5ddn5BrFaOmN/?node-id=1802-1152)(11/09). 고도화의 [FUT-16](https://www.figma.com/design/h5Kfz3c9Fo5ddn5BrFaOmN/?node-id=1415-29) 칸은 아직 비어 있다.
- 규칙: FE-BE API 명세 「A14 카카오톡 공유 메시지」(-576)
- 완료 기준:
  - [ ] 공고 상세에서 공유를 누르면 카카오톡 공유 화면이 열린다
  - [ ] 메시지에 공고명·마감일·링크가 들어간다
  - [ ] 공유 링크를 누르면 앱의 공고 상세가 열린다(앱이 없으면 웹/스토어)
  - [ ] 타입·린트·테스트, 결과 문서 작성

## 왜 필요한가

공고를 카카오톡으로 보내 실제 신청으로 이어 준다(S4-C, FUT-16). 카카오 SDK·네이티브 앱 키는 -609로 develop에 있고, 메시지 값과 링크 형식은 -576에서 정했다. 새 API는 없고 공고 상세가 이미 받은 A14로 메시지를 만든다.

## 할 일 — 파일 단위

- `frontend/package.json`·`package-lock.json`: `@react-native-kakao/share`를 core·user와 같은 버전(3.2.x)으로 추가한다.
- `frontend/app.json`: `@react-native-kakao/core` 플러그인 `android`에 `forwardKakaoLinkIntentFilterToMainActivity: true`를 더한다.
- `frontend/assets/icons/share.svg`: Figma 공유 아이콘을 내려받아 추가한다.
- `frontend/public/share/kakao-card.png`(새 파일): 공유 카드 그림. 시안의 「카드 그림 A (3:2)」를 800×534 PNG로 내보낸다. 웹 배포로 `https://oinkoink.kr/share/kakao-card.png`가 된다.
- `frontend/src/features/auth/kakaoAuthorization.ts`: SDK 초기화(`initializeKakaoSDK`)와 앱 키 읽기를 공유도 쓰게 export 한다. 동작은 바꾸지 않는다.
- `frontend/src/features/announcementDetail/kakaoShare.ts`(새 파일)
  - A14 요약으로 피드 템플릿 값을 만드는 순수 함수: 제목 `title`, 설명은 접수 마감 문구, `webUrl`·`mobileWebUrl`은 `https://oinkoink.kr/announcements/{noticeId}`, `androidExecutionParams`는 `{ noticeId }`.
  - 그림은 `imageUrl` `https://oinkoink.kr/share/kakao-card.png`, `imageWidth` 800, `imageHeight` 534. 버튼 하나 「공고 보러 가기」(시안 문구).
  - 마감 문구는 명세대로 A11 카드와 같은 규칙(`getReceiptLine`)을 쓴다. `end`가 `null`이면 마감일을 넣지 않는다.
  - `shareFeedTemplate` 호출. 웹·Expo Go에는 네이티브 모듈이 없으므로 로그인처럼 쓸 때만 불러온다.
- `frontend/src/features/announcementDetail/kakaoShare.test.ts`(새 파일): 템플릿 값(일반·상시·차수·`end` 없음·URL·실행 파라미터) 테스트.
- `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx`: 상단 바 오른쪽에 공유 버튼을 둔다. 요약을 받은 뒤에만 보인다. 실패하면 기존 토스트로 알리고, 사용자가 닫은 경우는 알리지 않는다. 스크랩(북마크) 아이콘은 넣지 않는다.
- `frontend/src/app/+native-intent.tsx`: `kakao{앱 키}://kakaolink?noticeId=…`를 `/announcements/{noticeId}`로 바꾼다. `noticeId`가 없으면 첫 화면으로 보낸다.
- `frontend/src/app/_layout.tsx`(+ 필요하면 작은 저장 모듈): 로그인 전에 공유 링크로 들어오면 `noticeId`를 기억했다가 로그인(온보딩 대기 아님) 뒤 그 공고 상세를 연다.

## 검증 — 단계 → 확인 방법

- 타입·린트·테스트 → `frontend`에서 `npm run typecheck`, `npm run lint`, `npm test`, `npm run format:check`
- 딥링크 변환 → `redirectSystemPath` 단위 테스트(카카오 링크·`noticeId` 없음·로그인 콜백 유지)
- 공유 버튼 → 웹(mock)에서 버튼 노출·레이아웃과, 누르면 안내 토스트가 뜨는지 확인
- 카드 그림 → `npx expo export --platform web` 결과 `dist/share/kakao-card.png`가 있는지 확인. 배포 뒤 `curl -I https://oinkoink.kr/share/kakao-card.png`가 200 `image/png`인지 확인
- 실기기 → 개발 빌드 APK로 공유 화면 열기, 메시지 내용, 링크로 앱 열기(로그인 상태·로그아웃 상태). -609 카카오 로그인 확인과 같은 APK로 한다. 못 하면 결과 문서에 미확인으로 남긴다

## 하지 않을 것

- 공유 정보 API·BE 변경, App Links(`assetlinks.json`)·nginx 설정
- iOS 설정(iOS 빌드 없음)
- 웹 공유(웹·Expo Go는 안내 토스트만)
- 스크랩(북마크) 버튼, FUT-16 별도 화면 디자인
- `oinkoink.kr` 웹 링크를 앱으로 여는 처리

## 정한 것

- 디자인은 상단 바 공유 아이콘 하나로 한다. 누르면 카카오톡 공유 화면이 바로 열린다. 별도 화면은 없다.
- 카카오 개발자 콘솔의 `oinkoink.kr` 링크 도메인 등록은 되어 있다고 보고 진행한다.
- 카드 이미지 위치: `frontend/public/share/kakao-card.png`에 두어 배포 뒤 `https://oinkoink.kr/share/kakao-card.png`로 쓴다(11/09 확인).
  - `expo export`는 `public/`을 결과물 루트에 그대로 복사한다(`@expo/cli` `exportApp.js`의 `copyPublicFolderAsync`).
  - nginx는 `location /`에서 `try_files $uri $uri/ /index.html`이라 실제 파일이 있으면 그 파일을 준다. 배포된 서버에서 `_expo/…js`는 200 `application/javascript`로 왔다.
  - 파일이 없으면 404가 아니라 200 `text/html`(index.html)이 온다. 카카오가 그림 대신 HTML을 받아도 오류가 보이지 않으므로, 배포 뒤 주소의 `Content-Type`이 `image/png`인지 꼭 확인한다.
  - `/assets/`는 1년 캐시 경로라 쓰지 않는다. 그림을 바꿀 때 이름을 바꾸지 않아도 되게 `/share/`에 둔다.
  - develop 머지·웹 배포 뒤에야 주소가 열린다. 실기기 확인은 배포 뒤에 한다.
- 웹·Expo Go에서도 버튼은 연결해 둔다. 누르면 공유 대신 「앱에서만 공유할 수 있어요」 토스트를 띄운다. 이 동작은 사용자가 배포 담당(가은님)에게 알린다.
- 카드 그림은 시안의 「A · 그라데이션 + 로고 + 돼지」 3:2(800×534)로 한다(11/09 프론트 리드).
- 공유 수단은 카카오톡 하나다. 링크 복사 등은 넣지 않는다.

## 열린 질문

1. **카카오 이미지 규격**: 카카오 문서(메시지 템플릿 공통·기본 템플릿)에는 기본 템플릿 이미지 「최소 200x200 픽셀 이상」, 「파일 용량: 최대 5MB」만 있다. 허용 비율 범위, 잘라 보이는지, `imageWidth`·`imageHeight`가 표시 비율을 바꾸는지는 적혀 있지 않다. 800×534 PNG(약 300KB)는 두 조건을 지킨다. 실제로 잘리지 않는지는 실기기에서 확인한다.
2. **카드 아래 앱 이름 줄**: 카카오 문서(앱 설정 › 앱 기본 정보)상 앱 이름·아이콘은 「카카오톡 메시지 하단의 출처」 등에 노출된다. 시안은 「어디살까」로 가정했다. 등록값을 가은님께 확인한다.
4. **제목·설명 줄 수**: 카카오 문서에 「메시지 제목/본문: 각각 최대 2줄」과 「title과 합쳐 최대 4줄」이 함께 있다. 시안은 각 2줄로 그렸고 실기기에서 확인한다.
3. **버튼 문구**: 「공고 보러 가기」는 시안에서 정한 문구다. 다른 문구가 있으면 바꾼다.
