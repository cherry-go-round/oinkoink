# S15P31A303-75 — GitLab CI 빌드·테스트 파이프라인 구성

## 티켓·완료 기준

- 티켓: [S15P31A303-75](https://ssafy.atlassian.net/browse/S15P31A303-75)
- 브랜치: `ci/S15P31A303-75-gitlab-ci`
- 완료 기준:
  - [ ] lint → build → test 순서로 실행
  - [ ] 바뀐 파트만 실행되도록 경로 조건 설정
  - [ ] workflow rules로 브랜치·MR 파이프라인 중복 방지
  - [ ] timeout 설정
  - [ ] 예외 처리마다 "어떤 사고 때문에 넣었는지" 주석
  - ~~BE 테스트용 Docker(Testcontainers) 실행 가능 확인~~ → BE 쪽 티켓으로 이관 (아래 "하지 않을 것")

크기: 큼. CI 설정은 모든 MR의 머지 조건(`Pipelines must succeed`)에 영향을 주고, 개발 서버에 Runner를 새로 설치한다.

## 왜 필요한가

SSAFY GitLab에는 공용(instance) Runner가 없어서 현재 MR에서 아무 검사도 돌지 않는다. 개발 서버(S15P31A303-74)에 프로젝트 전용 Runner를 두고, MR마다 바뀐 파트의 lint·build·test를 자동 실행해 깨진 코드가 `develop`에 들어가지 않게 한다.

현재 파트별 상태: FE(Expo) 뼈대는 `develop`에 있고, BE·AI는 아직 없다. 없는 파트는 job을 건너뛰고, 뼈대가 올라오면 명령만 검증·보정한다.

## 할 일 — 파일 단위

- `.gitlab-ci.yml` (신규)
  - `stages: [lint, build, test]`.
  - `workflow.rules`: MR 이벤트면 MR 파이프라인, MR이 열린 브랜치의 push는 생략, 그 외 브랜치 push는 브랜치 파이프라인.
  - 파트별 `rules`: `changes`(해당 폴더 + `.gitlab-ci.yml`) + `exists`(뼈대 파일). MR 없는 브랜치는 `compare_to: refs/heads/develop`.
  - `default.interruptible: true`, job별 `timeout`(lint 10m, build 10~15m, test 15~20m).
  - FE (`node:24`, `frontend/.nvmrc`와 일치): lint 단계 `npm run lint`·`npm run format:check`·`npm run typecheck`, build 단계 `npx expo export --platform android`. `package.json`에 `test` 스크립트가 없으므로 **FE test job은 두지 않는다**.
  - BE (`backend/gradlew` 있을 때만, `eclipse-temurin:25-jdk` — BE 기술 스택 계획안의 Java 25 LTS와 일치): `checkstyleMain checkstyleTest` / `assemble` / `test`. test job은 `docker:27-dind` 서비스 + `TESTCONTAINERS_HOST_OVERRIDE=docker`. JUnit 리포트 아티팩트.
  - AI (`ai/requirements.txt` 또는 `ai/pyproject.toml` 있을 때만): `ruff check` / 의존성 설치 + `compileall` / `pytest`.
  - 규칙·예외마다 "넣지 않으면 생기는 문제" 주석.
- `infra/scripts/install-gitlab-runner.sh` (신규)
  - GitLab 공식 저장소로 `gitlab-runner` 설치, 토큰을 입력받아(화면·기록에 남지 않게) docker executor로 등록.
  - `--docker-privileged`(Testcontainers용 dind), `concurrent = 1`(개발 서버와 자원 공유).
  - 서버 `docker.sock` 공유 방식은 쓰지 않는다: `daemon.json`의 `"ip": "127.0.0.1"` 때문에 테스트 DB에 접속하지 못하고, 테스트 컨테이너가 실제 서비스와 섞인다.
- 개발 서버 작업 (파일 변경 없음): Runner 설치·등록. **완료** — GitLab Runner 19.5.0, `oinkoink-dev-server`(#2218), docker executor, privileged, `concurrent = 1`, GitLab에서 Online 확인. 스크립트는 이 절차를 그대로 재현하도록 맞춘다.
- `docs/result/infra/S15P31A303-75-gitlab-ci.md` (신규): 결과 문서.

## 검증 — 단계 → 확인 방법

- YAML 문법 → 로컬 YAML 파서 + GitLab **CI Lint**(Build > Pipeline editor)에서 오류 없음.
- Runner 설치 → GitLab Settings > CI/CD > Runners에 프로젝트 Runner가 online(초록불).
- FE 파이프라인 → 이 브랜치에 `frontend/`를 건드리지 않은 상태로 push하면 `.gitlab-ci.yml` 변경 때문에 FE job이 실행되고 전부 통과.
- 경로 조건 → 문서만 바꾼 커밋에서 FE job이 생기지 않음.
- 중복 방지 → MR을 연 뒤 push하면 파이프라인이 MR 파이프라인 1개만 생김.
- timeout → 각 job 상세 화면에 설정한 timeout 표시.
- BE·AI → 뼈대가 없어 job이 생성되지 않음을 확인.

## 하지 않을 것

- Testcontainers 실행 확인: BE 테스트 코드가 있어야 확인할 수 있다. 이 티켓에서는 CI가 Docker를 쓸 수 있게 하는 설정(Runner `privileged`, BE test job의 `docker:dind`)까지만 넣고, 실제 통과 확인은 BE 쪽 티켓(예: S15P31A303-76 또는 BE 뼈대 티켓)의 완료 기준으로 옮긴다. Jira의 75 완료 기준도 같은 내용으로 수정한다.
- FE 앱 빌드(APK·IPA)·EAS 연동: 앱 빌드는 FE가 EAS로 한다.
- FE `test` 스크립트·Jest 추가: FE 담당 범위. 스크립트가 생기면 job만 추가한다.
- 자동 배포(CD): S15P31A303-78.
- `infra/README.md` 수정: 해당 파일은 아직 머지되지 않은 S15P31A303-74 브랜치에만 있다. Runner 사용법은 스크립트 머리 주석과 결과 문서에 둔다.
- GitLab 프로젝트 설정 변경(`Pipelines must succeed` 등): 사람이 직접 한다.

## 열린 질문

1. **항상 도는 가벼운 job을 둘까?** Git 컨벤션대로 `Pipelines must succeed`를 켜면, 문서만 바꾼 MR은 실행할 job이 없어 파이프라인이 생기지 않고 머지가 막힐 수 있다. 추천: 모든 파이프라인에서 몇 초 만에 끝나는 확인 job 1개를 둔다.
2. **Testcontainers 확인을 옮길 티켓**: S15P31A303-76(BE Dockerfile)에 추가할지, BE 뼈대 티켓에 추가할지.
3. ~~Runner 토큰 발급~~ → 해결 (이가은 발급·등록 완료).
4. **FE build 대상 플랫폼**: Android만 export할지(빠름), iOS도 할지. 추천: 시연이 Android APK 기준이면 Android만.
