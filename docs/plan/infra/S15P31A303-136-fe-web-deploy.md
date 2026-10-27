# S15P31A303-136 — 개발 서버에 FE 웹 빌드 배포

## 티켓·완료 기준

- 티켓: [S15P31A303-136](https://ssafy.atlassian.net/browse/S15P31A303-136)
- 브랜치: `chore/S15P31A303-136-fe-web-deploy`
- 완료 기준:
  - [ ] `expo export --platform web` 결과가 브라우저에서 첫 화면까지 뜨는지 확인
  - [ ] Nginx `location /`에서 웹 파일 제공, 새로고침 시 404 없음 (`/api`는 그대로 백엔드)
  - [ ] develop 머지 시 `deploy-frontend-web` job을 배포 Runner에서 실행 (`resource_group: dev-server`)
  - [ ] `infra/deploy/README.md`에 웹 배포 방법과 웹에서 안 되는 기능(지도 WebView·위치 권한 등) 안내

크기: 보통. CI·Nginx·배포 스크립트가 바뀌지만 백엔드 배포 구조(-78)를 그대로 따른다.

## 왜 필요한가

Expo 무료 플랜 빌드 횟수가 부족해서, 매 머지마다 APK를 만들지 않고 화면 확인은 웹으로 한다(10/26 결정). develop에 머지되면 `https://oinkoink.kr`에서 바로 최신 화면을 볼 수 있게 한다. 유저 테스트·시연은 계속 APK로 한다.

## 확인한 현재 상태

- 웹 export는 로컬에서 성공한다. 결과는 `index.html` 1개 + `_expo/static/js/web/entry-<해시>.js`(1.1MB) + `assets/…`(해시 붙은 이미지) = 1.2MB. `app.json`에 `web.output`이 없어 **한 페이지(SPA) 방식**이다. 주소가 `/notices`여도 `index.html`을 주면 앱이 화면을 고른다.
- Nginx는 CI가 아니라 **서버에 수동으로 반영**한다(`/opt/oinkoink/nginx`). 지금 443의 `location /`는 404를 준다.
- 배포 Runner는 서버에서 직접 도는 shell executor(`gitlab-runner` 사용자, docker 권한)다. 서버에 Node가 설치돼 있는지는 모른다.

## 할 일 — 파일 단위

**흐름**: develop 머지 → `fe-web-export`(검사 Runner, Node 컨테이너)가 웹 파일을 만들어 artifact로 넘김 → `deploy-frontend-web`(배포 Runner)이 서버 폴더에 새 버전을 풀고 `current` 링크를 바꿈 → Nginx가 그 폴더를 보여 줌.

- `.gitlab-ci.yml`
  - `fe-web-export`(build 단계): `.fe` 틀을 재사용해 `npx expo export --platform web`을 실행하고 `frontend/dist`를 artifact로 남긴다(1일 보관). develop push이고 FE·배포 파일이 바뀌었을 때만 만든다. `EXPO_PUBLIC_API_URL=https://oinkoink.kr/api`를 job 변수로 넣는다(`.env`는 CI에 없음, 공개 주소).
  - `deploy-frontend-web`(deploy 단계): `tags: [deploy]`, `resource_group: dev-server`, `interruptible: false`, `needs: [fe-web-export]`. `bash infra/deploy/deploy-frontend-web.sh frontend/dist` 실행. 규칙은 `deploy-backend`와 같은 형식(develop push + 관련 경로 변경).
  - `deploy-backend` 규칙의 `infra/deploy/**/*`를 `deploy-backend.sh`·`compose.yaml`로 좁힌다. 웹 배포 스크립트만 바뀐 머지에서 백엔드가 다시 배포되지 않게 한다. (구현 중 추가)
  - 서버에서 빌드하지 않는 이유: 서버에 Node가 없어도 되고, 빌드는 이미 쓰는 Node 24 이미지에서 같은 방식으로 돈다.
- `infra/deploy/deploy-frontend-web.sh`(새 파일)
  1. 받은 폴더에 `index.html`이 있는지 확인(없으면 실패, 서버는 그대로).
  2. `/opt/oinkoink/web/releases/<커밋 번호>/`로 복사.
  3. `current` 심볼릭 링크를 새 버전으로 바꾼다(상대 경로 링크, `ln -sfn`이라 바뀌는 순간에도 빈 화면이 없음).
  4. `https://oinkoink.kr/`가 200이고 새 `index.html`과 같은지 확인. 실패하면 이전 버전으로 링크를 되돌리고 job 실패.
  5. 최근 3개 버전만 남기고 지운다.
- `infra/nginx/compose.yaml`: nginx에 `/opt/oinkoink/web:/usr/share/nginx/web:ro` 볼륨 추가.
- `infra/nginx/conf.d/oinkoink.conf`: 443의 `location /`를 웹 제공으로 바꾼다.
  - `root /usr/share/nginx/web/current; try_files $uri $uri/ /index.html;` → 새로고침해도 404 없음.
  - `/_expo/static/`·`/assets/`: 파일 이름에 해시가 있어 1년 캐시. `index.html`: `no-cache`(새 배포가 바로 보이게).
  - `/api/`, 80 서버(HTTPS 이동·인증서 확인)는 그대로.
- `infra/deploy/README.md`: "FE 웹 배포" 절 — 흐름, 서버 폴더 구조, 되돌리는 방법, **웹에서 안 되는 기능**(지도 WebView, 위치 권한·카메라 등 네이티브 기능, 푸시 알림, 화면 크기·글꼴 차이), "확인용이며 유저 테스트는 APK".
- `infra/nginx/README.md`: 그림과 표의 "그 외 → 404"를 "그 외 → FE 웹"으로 고친다. 서버 반영 순서(아래)를 적는다.
- `docs/result/infra/S15P31A303-136-fe-web-deploy.md`: 결과 문서.

**서버에서 사람이 한 번 해야 하는 일**(제가 서버에 접속할 수 없음, MobaXterm에서 가은 님이 실행)

1. 웹 폴더를 만들고 배포 Runner가 쓸 수 있게 한다.
   `sudo mkdir -p /opt/oinkoink/web/releases && sudo chown -R gitlab-runner:gitlab-runner /opt/oinkoink/web`
2. 바뀐 `compose.yaml`·`oinkoink.conf`를 `/opt/oinkoink/nginx`에 복사하고 `docker compose up -d`로 nginx를 다시 만든다(볼륨이 바뀌어 컨테이너를 새로 만듦, 몇 초 끊김). `docker compose exec nginx nginx -t`로 문법 확인.
3. 순서: **1·2번을 먼저 하고 MR을 머지한다.** 배포 스크립트 4단계가 실제 사이트에서 새 버전을 확인하므로, Nginx가 웹을 보여 주기 전에 머지하면 첫 배포가 실패한다. 2번만 반영된 동안 `https://oinkoink.kr`은 지금처럼 404다. (구현 중 수정: 처음에는 머지 후 2번으로 적었다.)

## 검증 — 단계 → 확인 방법

- 웹 화면 → 로컬에서 export 결과를 정적 서버로 띄워 브라우저에서 첫 화면 확인, `/아무주소` 새로고침 시 `index.html`이 오는지 확인.
- Nginx 설정 → 로컬에서 `nginx:1.30.6-alpine` 컨테이너로 바뀐 설정의 문법 확인(`nginx -t`, 인증서 경로는 임시 자체 서명 인증서로 대체).
- 배포 스크립트 → `bash -n`, 그리고 임시 폴더를 서버 폴더 대신 써서 2·3·5단계(복사·링크 전환·정리)를 로컬에서 한 번 실행.
- CI 문법 → MR 파이프라인이 만들어지는지(`ci-check`·FE job). develop 전용 job은 MR에서 안 보이는 게 정상.
- 머지 후(사람 확인 포함) → `deploy-frontend-web` 성공, `https://oinkoink.kr` 첫 화면, `https://oinkoink.kr/api/`는 여전히 백엔드 JSON.
- 형식 → `git diff --check`, `npm run format:check`(FE 파일 변경 없음 확인).

## 하지 않을 것

- Nginx를 CI로 자동 배포하기. 지금처럼 서버에 수동 반영한다(README "앞으로"에 남김).
- 웹 전용 화면·기능 수정, `app.json`의 `web` 설정 변경.
- 웹 화면 접근 제한(로그인·IP 제한). 팀 확인용이지만 주소를 아는 사람은 볼 수 있다 → 열린 질문.
- APK 빌드(-133)·OTA(-134)·17:30 스케줄(-181).
- 커밋·push·MR은 각각 허락 후. 머지는 사람이 한다.

## 열린 질문

1. ~~웹 화면을 누구나 볼 수 있어도 괜찮을까요?~~ → **접근 제한 없이 공개로 결정**(사용자 확인). 데이터는 API 쪽 인증으로 보호한다.
