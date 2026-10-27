# S15P31A303-136 — 개발 서버에 FE 웹 빌드 배포

## 1. 머리말

- 티켓: [S15P31A303-136](https://ssafy.atlassian.net/browse/S15P31A303-136)
- 브랜치: `chore/S15P31A303-136-fe-web-deploy`
- 계획서: [S15P31A303-136-fe-web-deploy.md](../../plan/infra/S15P31A303-136-fe-web-deploy.md)
- 한 줄 요약: develop 머지 때 FE 웹 빌드를 만들어 개발 서버에 올리는 CI job 2개와 배포 스크립트를 추가하고, Nginx가 `/api` 외 주소에서 웹을 보여 주게 바꿨다. 서버 반영(폴더 준비·Nginx 재시작)은 사람이 해야 한다.

## 2. 구조

- `.gitlab-ci.yml`
  - `fe-web-export`(build): `.fe` 틀 재사용, `npx expo export --platform web` → `frontend/dist` artifact(1일).
  - `deploy-frontend-web`(deploy): 배포 Runner, `resource_group: dev-server`, `dependencies: [fe-web-export]`, environment `dev-web`.
  - `deploy-backend` 변경 조건을 `infra/deploy/**/*` → `deploy-backend.sh`·`compose.yaml`로 좁힘.
- `infra/deploy/deploy-frontend-web.sh`(새 파일, 실행 권한): 확인 → 복사 → `current` 전환 → 사이트 확인(실패 시 되돌림) → 최근 3개 유지.
- `infra/nginx/conf.d/oinkoink.conf`: 443의 `location /`를 404에서 웹 제공으로 변경, `/_expo/`·`/assets/` 장기 캐시.
- `infra/nginx/compose.yaml`: `/opt/oinkoink/web:/usr/share/nginx/web:ro` 볼륨 추가.
- `infra/deploy/README.md`: "FE 웹 배포" 절(흐름·서버 준비·웹에서 안 되는 것·되돌리기), 백엔드 배포 조건 문구 갱신.
- `infra/nginx/README.md`: 그림·구성 표·문제 해결 갱신, "서버 반영" 절 추가.

## 3. 코드

- **빌드는 CI 컨테이너에서, 배포는 서버에서**: 배포 Runner는 서버에서 직접 도는 shell executor라 Node가 있는지 알 수 없다. 이미 FE 검사에 쓰는 Node 24 이미지에서 웹 파일을 만들고 artifact로 넘겨, 서버에는 파일 복사만 남겼다.
- **MR에서는 웹 빌드를 만들지 않음**: `fe-web-export`는 `.fe`의 MR 규칙을 쓰지 않고 배포 job과 같은 조건(develop push + FE·배포 스크립트·CI 변경)으로만 생긴다. Runner가 하나라 MR마다 만들면 다른 검사가 밀린다. MR의 FE 확인은 기존 `fe-build`(Android export)가 한다.
- **`EXPO_PUBLIC_API_URL`**: CI에는 `.env`가 없으므로 job 변수로 `https://oinkoink.kr/api`(`.env.example`·`eas.json`과 같은 값)를 넣었다. 공개 주소다.
- **버전 폴더 + `current` 링크**: `releases/<커밋 번호>`에 풀고 `current`를 바꾼다. 링크는 상대 경로(`releases/<버전>`)라 Nginx 컨테이너 안(`/usr/share/nginx/web`)에서도 같은 곳을 가리킨다. `ln -sfn`으로 임시 링크를 만든 뒤 `mv -T`로 이름을 바꿔, 전환 순간에도 링크가 비지 않는다. 되돌리기는 링크만 바꾸면 된다.
- **배포 후 확인**: 새 `index.html`이 부르는 JS 파일 이름(빌드마다 해시가 바뀜)이 `https://oinkoink.kr/` 응답에 있는지 본다. 백엔드 배포 스크립트처럼 서버에 curl이 없어도 되게 `curlimages/curl` 컨테이너를 쓴다. 실패하면 이전 버전으로 되돌리고 실패한 버전 폴더를 지운다(남기면 다음 정리 때 정상 버전 자리를 차지한다).
- **Nginx**
  - 웹 export는 `index.html` 하나인 한 페이지 앱이다(`app.json`에 `web.output` 없음). 그래서 `try_files $uri $uri/ /index.html`로 없는 주소에는 `index.html`을 준다. 새로고침해도 404가 나지 않는다.
  - `/_expo/`·`/assets/`는 파일 이름에 해시가 있어 1년 캐시(`immutable`)하고, 없는 파일은 `index.html`로 바꾸지 않고 404를 준다(잘못된 JS 요청에 HTML이 가지 않게). 그 밖(`index.html` 등)은 `no-cache`로 배포 직후 새 버전이 보이게 했다.
  - `/api/`와 80 서버(HTTPS 이동·인증서 확인)는 바꾸지 않았다.
- **공개**: 접근 제한은 걸지 않았다(사용자 결정).
- **백엔드 배포 조건을 좁힌 이유**: 원래 `infra/deploy/**/*`라 웹 배포 스크립트만 고쳐도 백엔드가 다시 배포된다. 백엔드에 실제로 영향을 주는 두 파일만 남겼다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `EXPO_PUBLIC_API_URL=https://oinkoink.kr/api npx expo export --platform web` | 성공. `index.html` + `_expo/static/js/web/entry-<해시>.js`(1.1MB) + `assets/…`, 전체 1.2MB |
| `npx js-yaml .gitlab-ci.yml` + job 정의 출력 | 파싱 성공. `fe-web-export`의 rules가 `.fe` 규칙을 대체하고, 두 새 job과 `deploy-backend` 조건이 의도대로 나옴 |
| `bash -n infra/deploy/deploy-frontend-web.sh` | 문법 오류 없음 |
| 실제 `oinkoink.conf` + `nginx:1.30.6-alpine`(Docker, 자체 서명 인증서) `nginx -t` | 통과 |
| 같은 컨테이너에 curl 요청 | `/` 200 `text/html` `no-cache` / `/notices`·`/a/b/c?x=1` 200(`index.html`) / JS 번들 200 `max-age=31536000, immutable` / 이미지 200 / 없는 `/_expo/…js` 404 / `/api/` 502(백엔드로 전달, 테스트엔 백엔드 없음) / `http://` 301 → https |
| 같은 컨테이너에서 `current` 링크를 r1 → r2로 전환 | 재시작 없이 바로 r2 응답 |
| 배포 스크립트를 리눅스 컨테이너(bash, docker CLI)에서 실행, 서버 폴더 대신 Docker 볼륨, 사이트는 로컬 Nginx(http) | v1~v4 연속 성공, 4번째에 v1 삭제되어 3개 유지 / 사이트 확인 실패 → 이전 버전(v4)으로 되돌림·종료 코드 1·실패 버전 폴더 삭제 / `index.html` 없는 폴더 → 바로 실패, 서버 그대로 / `releases` 폴더 없음 → 안내 문구와 함께 실패 |
| 내장 브라우저로 로컬 Nginx(`http://localhost:18080`) 열기 | `/`에 첫 화면("어디살까") 표시, 콘솔 오류 없음. `/notices`는 서버 404 없이 앱의 "Unmatched Route" 화면(해당 화면이 아직 없음) |
| `git diff --check` | 문제 없음 |

- 생략·실행 불가 항목과 이유
  - 개발 서버에서의 실제 배포(`deploy-frontend-web` job)와 `https://oinkoink.kr` 확인은 MR 머지와 서버 반영 후에만 가능하다. 서버 접속 권한이 없어 실행하지 않았다.
  - GitLab의 실제 파이프라인에서 두 job이 develop에만 생기는지는 머지 후에 확인된다. MR 파이프라인에는 두 job이 보이지 않는 것이 정상이다.
  - FE 코드는 바뀌지 않아 `npm run lint` 등 FE 검사는 다시 실행하지 않았다.
- 최신 기준 브랜치 반영 여부: 작업 시작 시 `git fetch origin` 후 `origin/develop`(34ed85c)에서 브랜치를 만들었다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - "develop 머지 시 `deploy-frontend-web` job을 배포 Runner에서 실행"은 머지 후 실제 실행으로 확인해야 한다.
  - "`expo export --platform web` 결과가 브라우저에서 첫 화면까지 뜨는지"는 로컬 Nginx로 확인했다. 개발 서버 주소에서의 확인은 머지 후 남아 있다.
- 사람이 서버에서 할 일(머지 전)
  1. `sudo mkdir -p /opt/oinkoink/web/releases && sudo chown -R gitlab-runner:gitlab-runner /opt/oinkoink/web`
  2. 이 브랜치의 `infra/nginx/compose.yaml`·`conf.d/oinkoink.conf`를 `/opt/oinkoink/nginx`에 복사 → `docker compose up -d` → `docker compose exec nginx nginx -t`
- 위험
  - 웹은 주소를 아는 누구나 볼 수 있다(결정 사항). 데이터는 API 인증으로 보호해야 한다.
  - Nginx 설정은 서버에 수동 반영이라, 저장소와 서버가 어긋날 수 있다. README "서버 반영" 절을 따른다.
- 전달 상태: 사용자 승인 후 커밋함(CI·배포·Nginx 1개, 계획서·결과 문서 1개, 이 전달 상태 수정 1개). push·MR은 별도 승인 후 진행하고, 머지는 사람이 한다. 머지 전에 위 서버 작업 1·2를 끝내야 한다. 머지 후 `deploy-frontend-web` 성공과 `https://oinkoink.kr` 첫 화면을 확인한 뒤 Jira 완료 처리.
