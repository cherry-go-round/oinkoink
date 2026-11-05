# S15P31A303-290 — Nginx 설정 자동 배포 job 추가

## 티켓·완료 기준

- 티켓: [S15P31A303-290](https://ssafy.atlassian.net/browse/S15P31A303-290)
- 브랜치: `chore/S15P31A303-290-nginx-deploy`(origin/develop `daadfdf`에서 새로 만듦)
- 완료 기준:
  - [ ] develop push 시 `infra/nginx/` 변경이 있을 때만 `deploy-nginx` job 실행
  - [ ] `nginx -t` 실패 시 이전 설정으로 되돌리고 job 실패(서비스 중단 없음)
  - [ ] 반영 후 https://oinkoink.kr 웹·`/api` 응답 정상
  - [ ] infra/nginx/README.md의 수동 반영 절차를 자동 배포·수동 되돌리기 안내로 갱신

크기: 보통. 배포 스크립트 1개, CI job 1개, README 2곳. CI·배포 동작을 바꾸므로 작은 작업이 아니다.

## 왜 필요한가

- 지금은 머지 후 사람이 서버에서 Runner 저장소를 찾아 복사하고 reload한다(README "서버 반영" 7단계). 잊으면 저장소와 서버가 어긋난다.
- 실제로 -136 때 덮어쓰기가 안 된 걸 모르고 지나가 첫 웹 배포가 실패했다.

## 결정(제안)

1. **서버의 실제 폴더는 그대로 `/opt/oinkoink/nginx`**. Nginx 컨테이너가 `./conf.d`를 이 폴더에서 읽고, 인증서 볼륨(`oinkoink-edge_certs`)도 이 compose 프로젝트에 묶여 있다. job은 저장소 파일을 이 폴더로 **복사**한다. Runner 작업 폴더를 직접 마운트하면 job마다 위치가 바뀌어 위험하다.
2. **바꾸기 전에 새 설정을 먼저 검사**. 저장소의 새 `compose.yaml`·`conf.d`로 임시 컨테이너를 띄워 `nginx -t`를 실행한다(`docker compose run --rm --no-deps nginx nginx -t`). 같은 프로젝트 이름이라 실제 인증서 볼륨을 읽기 전용으로 쓰고, `run`은 포트를 열지 않아 운영 중인 Nginx와 부딪히지 않는다. **여기서 실패하면 서버는 전혀 건드리지 않고** job만 실패한다.
3. **반영은 끊김 없는 reload 위주**. `docker compose up -d`(compose가 바뀐 경우에만 컨테이너를 다시 만듦) → `nginx -s reload`. conf.d만 바뀐 보통의 경우 끊김이 없다.
4. **반영 확인 3가지**
   - 실행 중인 Nginx가 읽는 파일이 저장소 파일과 같은지(`docker exec oinkoink-nginx cat …` 비교). -136의 "덮어쓰기 안 됨"을 잡는다.
   - `https://oinkoink.kr/` → 200
   - `https://oinkoink.kr/api/…` → 502·503·504·연결 실패가 아님(백엔드의 404·401 등은 Nginx가 백엔드까지 전달했다는 뜻이라 정상으로 본다)
5. **확인 실패 시 자동 되돌리기**. 반영 직전 서버 파일을 `/opt/oinkoink/nginx/.previous/`에 복사해 두고, 확인에 실패하면 되돌려 다시 `up -d` + reload 한 뒤 job을 실패로 끝낸다.
6. **job 조건**: develop push + `infra/nginx/compose.yaml`·`infra/nginx/conf.d/**/*`·`infra/deploy/deploy-nginx.sh`·`.gitlab-ci.yml` 변경. 다른 배포 job처럼 `.gitlab-ci.yml`을 넣는다(바뀌어도 reload만 일어나 영향이 작다). `init-cert.sh`·README만 바뀌면 돌지 않는다.
7. **서버 준비(사람, 머지 전 1회)**: `/opt/oinkoink/nginx`를 `gitlab-runner` 소유로 바꾼다(FE 웹 폴더와 같은 방식). 머지 전에 서버 파일과 저장소 파일이 같은지 `diff`로 확인한다. 서버에만 있는 수정이 있으면 첫 자동 배포가 덮어쓰기 때문이다.

## 할 일 — 파일 단위

- `infra/deploy/deploy-nginx.sh`(신규, 755): 다른 배포 스크립트와 같은 형식(`[1/5]`~`[5/5]` 단계 출력, `set -euo pipefail`, 저장소 루트로 이동)
  1. 서버 폴더 쓰기 권한 확인
  2. 새 설정 검사(`compose config -q` + 임시 컨테이너 `nginx -t`)
  3. 지금 서버 파일을 `.previous/`에 보관 → 새 파일 복사(`install -m 644`)
  4. 반영(`up -d` → `nginx -t` → `reload`)
  5. 확인(파일 일치·웹 200·`/api` 비 5xx). 실패하면 `.previous/`로 되돌리고 실패
- `.gitlab-ci.yml`: `deploy-nginx` job(`tags: [deploy]`, `resource_group: dev-server`, `interruptible: false`, `dependencies: []`, `environment: dev-nginx`)
- `infra/nginx/README.md`: "서버 반영"을 "자동 배포"로 바꾸기(흐름, 서버 준비, 실패했을 때, 수동 되돌리기). 처음 설치 문구·문제 해결 표의 수동 복사 안내 정리
- `infra/deploy/README.md`: 첫 문단·구성 표에 Nginx 추가, "Nginx 배포" 짧은 절(흐름은 nginx README로 연결), "앞으로"의 Nginx 수동 반영 줄 삭제

## 검증 — 단계 → 확인 방법

- 문법 → `bash -n`, shellcheck
- CI 문법 → GitLab CI Lint(가능하면 `glab`/API, 안 되면 MR 파이프라인 생성 여부)
- 로컬 모의 배포(Docker Desktop) → `NGINX_DIR`·`SITE_URL`을 임시 값으로 바꿔 실행. 자체 서명 인증서를 넣은 `oinkoink-edge_certs` 볼륨과 `oinkoink` 네트워크를 만들어 서버와 같은 조건으로 띄운다
  - 정상 설정 → 5단계 통과, 실행 중 설정이 새 파일
  - 문법 오류 설정 → 2단계에서 실패, 서버 폴더·실행 중 Nginx 그대로
  - 문법은 맞지만 확인 실패(예: `/` 를 500으로) → 5단계 실패 후 이전 설정으로 복구, 웹 다시 200
- 서버(머지 후) → 서버 준비 → 머지 → `deploy-nginx` 성공 로그, `https://oinkoink.kr`·`/api` 확인

## 하지 않을 것

- 인증서 발급(`init-cert.sh`) 자동화. 처음 한 번만 하는 일이다.
- 무중단 컨테이너 교체. compose가 바뀐 경우의 몇 초 끊김은 허용한다(드묾).
- 모니터링(`infra/monitoring`)·DB(`infra/db`) 설정 자동 배포.

## 열린 질문

- 없음. (서버 폴더 소유자를 `gitlab-runner`로 바꾸면 이후 사람이 그 폴더를 직접 고칠 때 `sudo`가 필요하다. 직접 고치지 않는 것이 이 티켓의 목적이라 그대로 둔다.)
