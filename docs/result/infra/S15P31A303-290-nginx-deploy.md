# S15P31A303-290 — Nginx 설정 자동 배포 job 추가

## 1. 머리말

- 티켓: [S15P31A303-290](https://ssafy.atlassian.net/browse/S15P31A303-290)
- 브랜치: `chore/S15P31A303-290-nginx-deploy`
- 계획서: [S15P31A303-290-nginx-deploy.md](../../plan/infra/S15P31A303-290-nginx-deploy.md)
- 한 줄 요약: `infra/nginx/` 설정이 develop에 머지되면 `deploy-nginx` job이 새 설정을 먼저 검사한 뒤 서버 `/opt/oinkoink/nginx`에 복사·reload하고, 웹·`/api` 확인에 실패하면 이전 설정으로 되돌린다. 머지 전 서버 폴더 권한 변경은 사람이 한다.

## 2. 구조

- `infra/deploy/deploy-nginx.sh`(신규, 755): 5단계 배포 스크립트.
- `.gitlab-ci.yml`: `deploy-nginx` job(배포 Runner, `resource_group: dev-server`, environment `dev-nginx`).
- `infra/nginx/README.md`: "서버 반영"(수동 7단계) → "자동 배포"(흐름, 서버 준비, 실패했을 때, 수동 되돌리기). 처음 설치 문구, 문제 해결 표 한 줄.
- `infra/deploy/README.md`: 첫 문단·구성 표에 Nginx, "Nginx 배포" 절, FE 웹 서버 준비의 참조 이름, "앞으로"의 Nginx 수동 반영 줄 삭제.
- `infra/db/README.md`: 없어진 nginx README 절("서버 반영")을 가리키던 괄호 한 곳 삭제.

## 3. 코드

- **서버 폴더는 그대로, 복사해서 반영**: Nginx는 `/opt/oinkoink/nginx/conf.d`를 마운트하고 인증서 볼륨이 `oinkoink-edge` 프로젝트에 묶여 있다. job은 저장소 파일을 그 폴더로 `install -m 644`로 복사한다.
- **바꾸기 전 검사(2단계)**: 저장소의 compose로 `docker compose run --rm --no-deps -T nginx nginx -t`. 같은 프로젝트라 실제 인증서 볼륨을 쓰고, `run`은 포트를 열지 않는다. 실패하면 서버를 건드리지 않고 끝난다.
- **반영(4단계)**: `up -d`(compose가 바뀐 경우만 재생성) → `nginx -t` → `reload`. `apply_from`은 `if` 안에서 불려 `set -e`가 꺼지므로 `&&`로 이어 한 단계라도 실패하면 바로 실패를 돌려준다.
- **확인(5단계)**: ① 실행 중인 컨테이너의 `conf.d` 파일이 방금 반영한 파일과 같은지(`cmp`). -136의 "덮어쓰기 안 됨"을 잡는다. ② 웹 200 ③ `/api`가 502·503·504·000이 아님. curl 컨테이너를 `oinkoink` 네트워크에 붙여 `--connect-to oinkoink.kr:443:oinkoink-nginx:443`으로 Nginx에 바로 요청한다. 주소·인증서·`server_name`은 실제와 같고, 서버에서 자기 공인 IP로 돌아오는 경로에 의존하지 않는다.
- **되돌리기**: 3단계에서 `.previous/`에 보관한 설정으로 `apply_from`을 다시 하고, 같은 확인을 **보관한 설정 기준으로** 한다. 로컬 검증 첫 실행에서 되돌린 뒤에도 새 설정과 비교해 "되돌리기 실패"로 나오는 버그를 찾아, `site_ok`가 비교할 폴더를 인자로 받게 고쳤다.
- **시험용 변수**: `NGINX_DIR`(서버 폴더), `CURL_EXTRA`(자체 서명 인증서용 `-k`). 서버에서는 쓰지 않는다.
- **job 조건**: develop push + `infra/nginx/compose.yaml`·`conf.d/**/*`·`deploy-nginx.sh`·`.gitlab-ci.yml`. 다른 배포 job과 같이 `.gitlab-ci.yml`을 넣었다(바뀌어도 reload만 일어난다).

## 4. 검증 결과

로컬 Docker Desktop에서 서버와 같은 조건을 만들어 실행했다. 임시 폴더를 서버 폴더로 삼아 `oinkoink-edge` 프로젝트를 띄웠다. 자체 서명 인증서를 넣은 `oinkoink-edge_certs` 볼륨, `/opt/oinkoink/web/current/index.html`, `oinkoink` 네트워크의 가짜 `backend`(busybox httpd, `/api/`에 404)를 준비했다. Git Bash의 경로 변환을 끄고(`MSYS_NO_PATHCONV=1`) `NGINX_DIR=<임시> CURL_EXTRA=-k bash infra/deploy/deploy-nginx.sh`로 돌렸다. 끝난 뒤 컨테이너·볼륨·네트워크·임시 파일은 지웠다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| `bash -n`, shellcheck v0.10.0 | 경고 없음 |
| `.gitlab-ci.yml` YAML 파싱(yq 4.47.1) | `deploy-nginx` job 정상 파싱 |
| **A. 정상 배포**: 서버 쪽 conf에 "옛 줄" 한 줄을 더한 상태에서 실행 | 1~5단계 통과(`웹 200, /api 404`), exit 0. 실행 중 설정의 "옛 줄" 1 → 0, `.previous/`에 옛 설정 보관 |
| **B. 문법 오류**: 저장소 conf에 중복 지시어 추가 | 2단계 `[emerg] "server_tokens" directive is duplicate` → "서버는 그대로", exit 1. 서버 파일 같음, Nginx 컨테이너 시작 시각 같음, 웹 200 |
| **C. 문법은 맞지만 사이트 오류**: 저장소 conf의 `location /`를 `return 500` | 5단계 `웹 500` → 되돌리기 → `웹 200, /api 404` "되돌리기 성공", exit 1. 서버 파일·실행 중 설정 모두 배포 전과 같음 |

머지(MR !56, `37c3a3f`) 후 develop 파이프라인에서 `deploy-nginx`가 처음 실행됐다(이가은이 job 로그 확인).

| 명령·확인 방법 | 결과 |
| --- | --- |
| develop 파이프라인 `deploy-nginx` job | `[5/5] 확인 (https://oinkoink.kr)` → `웹 200, /api 404` → `✅ 반영 확인`, `배포 완료`, Job succeeded |

- 생략·실행 불가 항목과 이유: 1단계의 "쓸 수 없음" 경로는 Windows 임시 폴더에서 권한을 재현하기 어려워 실행하지 않았다(조건문 하나). 서버에서 일부러 설정 오류를 넣어 되돌리기를 시험하지는 않았다(로컬 B·C로 확인). GitLab CI Lint는 `glab`이 없어 쓰지 않았고 YAML 파싱과 실제 파이프라인 실행으로 확인했다. 애플리케이션 코드 변경이 없어 BE·AI·FE 테스트는 실행하지 않았다.
- 최신 기준 브랜치 반영 여부: origin/develop `daadfdf`에서 브랜치를 만들었다. MR 직전에 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
  - "변경 있을 때만 실행": 이 MR 머지 때 `deploy-nginx.sh`·`.gitlab-ci.yml` 변경으로 실행됐다. 변경이 없을 때 job이 생기지 않는 것은 `rules: changes`로 정했고, 기존 배포 job들과 같은 방식이다.
  - "반영 후 웹·`/api` 정상": 서버 첫 실행 `[5/5]`에서 `웹 200, /api 404`
  - "`nginx -t` 실패 시 되돌리고 job 실패": 로컬 B·C 시나리오로 확인했다. 서버에서 일부러 실패시키지는 않았다.
- 남은 작업·위험
  - 머지 전 서버 준비(nginx README "자동 배포 → 서버 준비")는 10/30 이가은이 마쳤다. diff 결과 서버·저장소 설정이 같았고(`.bak`만 다름), `.bak` 삭제와 `chown -R gitlab-runner:gitlab-runner /opt/oinkoink/nginx`까지 했다. 폴더 맨 위의 옛 `oinkoink.conf` 사본은 Nginx가 읽지 않아 동작과 무관하다.
  - 이 MR은 `.gitlab-ci.yml`을 바꿔, 머지 때 `deploy-backend`·`deploy-ai`·`deploy-frontend-web`도 같은 코드로 한 번씩 다시 돈다. 모두 `resource_group: dev-server`라 차례로 실행되고, `deploy-nginx`의 `/api` 확인은 백엔드가 떠 있어야 통과한다.
  - 백엔드가 꺼진 상태에서 Nginx 설정을 머지하면 `/api` 502로 되돌린다. 백엔드부터 살린 뒤 Retry한다(README에 적음).
  - compose가 바뀐 경우(이미지 버전 등)에만 컨테이너 재생성으로 몇 초 끊긴다.
- 전달 상태: 사용자 승인 후 커밋함(스크립트·CI·README 1개, 계획서·결과 문서 1개, 이 전달 상태 수정 1개). 별도 승인 후 push하고 `develop` 대상 MR !56을 만들었고, 사람이 머지했다(`37c3a3f`). `deploy-nginx` 첫 실행 성공을 확인한 뒤 Jira 완료. 이 문서 갱신은 후속 MR로 올린다.
