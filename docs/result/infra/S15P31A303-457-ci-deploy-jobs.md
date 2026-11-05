# S15P31A303-457 — CI 검사 job needs 추가

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-457
- 브랜치: `fix/S15P31A303-457-ci-deploy-jobs`
- 계획서: [S15P31A303-457-ci-deploy-jobs.md](../../plan/infra/S15P31A303-457-ci-deploy-jobs.md)
- 한 줄 요약: 검사 job에 `needs`를 걸어 파트끼리 기다리지 않게 했다. 파트 안의 lint → build → test 순서와 배포 job은 바꾸지 않았다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `.gitlab-ci.yml` | FE·BE·AI 검사 job에 `needs`, 상단 단계 주석 |

## 3. 코드

- **`needs`:** 파트 안에서는 순서를 유지한다. `fe-lint` → `fe-build` → `fe-test`, `be-lint` → `be-build` → `be-test`, `ai-lint` → `ai-build` → `ai-test`다.
- **`fe-web-export`:** 배포 스크립트만 바뀐 머지에 `fe-lint`가 없을 수 있어 `optional: true`다.
- **배포 job:** `needs`를 넣지 않았다. 앞 단계 전체가 통과해야 도는 것은 그대로다.
- **BE job 합치기를 뺀 이유:** S15P31A303-75가 lint → build → test 순서를 완료 기준으로 두었고, 이유가 "빠른 검사에서 실패하면 무거운 단계를 돌리지 않는다"이다. 합치면 이 구조가 바뀌어 가은님 복귀 뒤에 제안한다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `yaml.safe_load`와 `needs` 대상 확인 스크립트 | job 17개, `needs` 대상이 모두 있고 앞 단계임. `optional`이 아닌 대상은 규칙이 같음. 배포 job에 `needs` 없음 |
| `git diff`에서 `deploy-`·`resource_group`·`interruptible`·`changes:`·`script`·`gradlew` 줄 | 변경 없음 |
| `fe-build`·`be-build`·`ai-build`, `fe-web-export`, `deploy-frontend-web`의 산출물 사용 | 끊기는 산출물 없음. `deploy-frontend-web`은 `dependencies: [fe-web-export]`로 받음 |

- 생략·실행 불가 항목과 이유: GitLab CI Lint와 실제 파이프라인은 로컬에서 돌릴 수 없다. MR 파이프라인으로 확인한다. 전후 파이프라인 시간은 머지 뒤에 잰다. 기준값은 BE 약 5:15~6:20, FE 약 3:40~5:25, AI 약 1:15다(11/05). 검사 명령을 바꾸지 않아 FE·BE·AI 검사는 로컬에서 돌리지 않았다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`fa5db91`) 위에서 작업했다. push 전에 다시 rebase한다.

## 5. 남은 것·위험

- 미충족 완료 기준: MR 파이프라인 확인, 전후 시간 비교, 리뷰와 머지, 가은님 복귀 후 확인.
- 남은 작업·위험:
  - **배포 순서:** 배포 job은 develop에서만 만들어져 MR로 볼 수 없다. 머지 뒤 첫 파이프라인에서 검사가 끝난 다음 배포가 도는지 확인한다.
  - **머지 시 배포:** `.gitlab-ci.yml`이 조건에 있어 BE·Nginx·FE 웹이 배포된다. AI는 배포되지 않는다.
  - **실패 시 부담:** 한 파트가 실패해도 다른 파트는 계속 돌아 러너를 더 쓴다.
  - **효과:** 여러 파트가 도는 MR과 develop 머지에서만 줄어든다. 한 파트만 고친 MR과 BE 5~6분은 그대로다. 수치는 머지 뒤에 확인한다.
  - **BE job 합치기:** 가은님 복귀 뒤에 제안한다. 로컬에서 합친 Gradle 명령은 131초, 테스트 510개 실패 0이었다(JDK 21, CI 이미지는 `eclipse-temurin:25-jdk`).
  - **배포 누락:** 연속 머지로 앞 파이프라인이 취소되면 배포가 빠지는 문제는 그대로다. 가은님 복귀 뒤에 정한다. 그때까지 서버 이미지와 develop을 사람이 맞춰 본다.
