# 개발 서버 자동 배포 (CD)

develop에 머지되면 CI 검사 통과 후 백엔드가 개발 서버에 자동으로 새 버전으로 바뀐다.

## 흐름

```
develop에 머지 (push)
  ↓
CI: lint → build → test                 검사용 Runner (docker executor)
  ↓ 모두 통과하면
deploy-backend job                      배포용 Runner (shell executor, 서버에서 직접 실행)
  1. 지금 돌고 있는 이미지 기억 (되돌리기용)
  2. 이미지 빌드: oinkoink-backend:<커밋 번호>
  3. 컨테이너 교체 (infra/deploy/compose.yaml)
  4. 상태 확인: http://backend:8080/actuator/health 가 UP인지 최대 60초
       실패 → 이전 이미지로 되돌리고 job 실패 (파이프라인 빨간불, 서비스는 이전 버전으로 계속 동작)
  5. 최근 3개를 제외한 옛 이미지 삭제
  ↓
https://oinkoink.kr/api 에 새 버전 반영
```

- 배포 job은 **develop에 push됐고** `backend/`·`infra/deploy/`·`.gitlab-ci.yml`이 바뀌었을 때만 생긴다. MR·작업 브랜치에서는 생기지 않는다.
- 배포는 한 번에 하나씩 순서대로 실행된다(`resource_group: dev-server`). 배포 도중에는 취소되지 않는다.
- GitLab **Operate → Environments → dev**에 배포 기록이 남는다.

## 구성

| 파일 | 역할 |
| --- | --- |
| `compose.yaml` | 서버의 `backend` 컨테이너. 포트를 열지 않고 `oinkoink` 네트워크에서 Nginx만 접근. 메모리 1GB |
| `deploy-backend.sh` | 위 흐름 1~5단계 |
| `../scripts/register-deploy-runner.sh` | 배포 Runner 등록 |

### 배포 Runner

| 항목 | 값 | 이유 |
| --- | --- | --- |
| 이름 | `oinkoink-deploy` | |
| executor | shell | 서버의 실제 컨테이너를 바꾸려면 서버에서 직접 실행해야 한다 |
| 태그 | `deploy`, Run untagged jobs 끔 | 검사 job이 이 Runner로 오지 않게 |
| Protected | 켬 | develop·master 파이프라인만 실행. 아무 브랜치에서나 서버를 조작하지 못하게 |
| Lock to current projects | 켬 | 이 프로젝트 전용 |
| 권한 | `gitlab-runner` 사용자가 `docker` 그룹 | docker 권한은 서버 관리자 권한과 같아서 위 잠금이 필요하다 |

검사용 Runner와 배포용 Runner는 같은 서비스(`gitlab-runner`)에서 돌고 동시 실행은 1개라, 검사와 배포가 줄을 서서 차례로 실행된다.

## 배포가 실패했을 때

1. **GitLab 파이프라인**: develop 파이프라인에서 빨간 job을 연다.
   - `be-lint`·`be-build`·`be-test`가 빨갛다 → 코드 문제. 배포는 시작되지 않았고 서버는 그대로다.
   - `deploy-backend`가 빨갛다 → 로그에서 어느 단계(`[1/5]`~`[5/5]`)에서 멈췄는지 본다.
2. **상태 확인 실패(4단계)**: job 로그에 백엔드의 최근 로그 50줄이 찍히고, 이전 버전으로 자동으로 되돌린다. 되돌리기 성공 메시지가 있으면 서비스는 정상이다. 원인을 고쳐서 다시 머지한다.
3. **서버에서 직접 확인** (MobaXterm):

   ```bash
   docker ps --filter name=oinkoink                               # 컨테이너 상태
   docker inspect --format '{{.Config.Image}}' oinkoink-backend    # 지금 버전
   docker logs --tail 100 oinkoink-backend                        # 백엔드 로그
   docker images oinkoink-backend                                 # 남아 있는 버전들
   ```

4. **job이 계속 pending**: Runners 화면에서 `oinkoink-deploy`가 Online인지, 파이프라인이 develop(보호 브랜치)인지 확인한다. 작업 브랜치에서는 배포 Runner가 job을 받지 않는다.

## 수동 배포·되돌리기 (서버)

자동 배포가 안 될 때만 쓴다. 저장소를 서버에 받아 둔 위치(예: 배포 Runner의 작업 폴더)의 루트에서:

```bash
bash infra/deploy/deploy-backend.sh                  # 지금 커밋으로 배포
BACKEND_IMAGE=oinkoink-backend:<이전 태그> docker compose -f infra/deploy/compose.yaml up -d   # 특정 버전으로 되돌리기
```

## 앞으로

- DB·AI 컨테이너는 S15P31A303-55·77 이후 `compose.yaml`에 추가하고, 상태 확인 대상도 늘린다.
- Nginx(`infra/nginx`)는 서버에 수동으로 반영되어 있다. 설정이 자주 바뀌면 배포 대상에 넣는다.
