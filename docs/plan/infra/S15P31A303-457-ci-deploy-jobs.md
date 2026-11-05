# S15P31A303-457 — CI 검사 job needs 추가

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-457
- 브랜치: `fix/S15P31A303-457-ci-deploy-jobs`
- 크기: 보통. CI 동작이 바뀐다.
- 완료 기준:
  - [ ] 검사 job에 `needs`를 걸어 파트끼리 기다리지 않는다. 파트 안의 lint → build → test 순서와 배포 job의 조건은 바꾸지 않는다
  - [ ] 전후 파이프라인 시간을 비교한다
  - [ ] 리뷰와 develop Merge, 결과 문서 작성. 가은님 복귀 후 확인을 요청한다

## 왜 필요한가

job 시간(11/05)은 BE 5:15~6:20, FE 3:40~5:25, AI 1:15다. 지금은 파트끼리 단계를 기다려서, 여러 파트가 도는 파이프라인은 가장 느린 job이 끝나야 다음 단계로 넘어간다.

**범위:** 11/05 재현님 결정으로 `needs`만 추가한다.

- **BE job 합치기는 뺐다.** S15P31A303-75의 완료 기준이 lint → build → test 순서이고, 이유가 "빠른 검사에서 실패하면 무거운 단계를 돌리지 않는다"이다. 합치면 이 구조가 바뀌므로 가은님 복귀 뒤에 수치와 함께 제안한다.
- **연속 머지로 배포가 빠지는 문제**는 `interruptible: true`라는 가은님 설계와 관련되어 복귀 뒤에 정한다.

## 할 일 — 파일 단위

- `.gitlab-ci.yml`:
  - `needs`: `fe-build` → `fe-lint`, `fe-test` → `fe-build`, `be-build` → `be-lint`, `be-test` → `be-build`, `ai-build` → `ai-lint`, `ai-test` → `ai-build`, `fe-web-export` → `fe-lint`(`optional: true`). `fe-web-export`는 배포 스크립트만 바뀌어도 만들어져 `fe-lint`가 없을 수 있다.
  - 배포 job에는 `needs`를 넣지 않는다. 지금처럼 앞 단계 전체가 통과해야 돈다. `deploy-frontend-web`의 `dependencies: [fe-web-export]`도 그대로다.
  - 상단 단계 주석을 고친다.
- `docs/result/infra/S15P31A303-457-ci-deploy-jobs.md`: 결과 문서.

job 이름이 그대로라 파트 README는 고치지 않는다.

## 검증 — 단계 → 확인 방법

- yml 문법 → `yaml.safe_load`로 읽고, MR 파이프라인이 만들어지는지 본다. 로컬에 CI 검사 명령이 없다.
- `needs` 대상 → 대상 job이 있고 앞 단계이며, `optional`이 아니면 규칙이 같은지 스크립트로 확인한다. 대상 job이 없으면 파이프라인 생성이 실패하기 때문이다.
- 배포 조건 → 배포 job에 `needs`가 없고 규칙이 그대로인지 diff로 확인한다.
- job 구성 → MR 파이프라인에 `.gitlab-ci.yml` 변경으로 전 파트가 돈다. 파트끼리 기다리지 않는지 본다.
- 배포 순서 → 배포 job은 develop에서만 만들어지므로, 머지 뒤 첫 파이프라인에서 검사가 끝난 다음 배포가 도는지 본다.
- 시간 → 머지 전후 파이프라인의 job 시간을 표로 비교한다.

## 하지 않을 것

- BE lint·build·test 합치기. 가은님 복귀 뒤에 제안한다.
- develop 자동 취소와 배포 누락. 서버 이미지 태그 비교 방식까지 포함해 가은님 복귀 뒤에 정한다.
- develop 테스트 제거. MR 파이프라인은 브랜치 끝을 검사해 합친 결과를 못 잡는다.
- FE lint·test 합치기, 러너 증설, Spring 컨텍스트 줄이기.
- 배포 스크립트와 배포 job 조건 변경.

## 위험

- **머지하면 배포가 돈다.** `.gitlab-ci.yml`이 조건에 있어 BE·Nginx·FE 웹이 배포되고, AI는 388 조건 때문에 배포되지 않는다. 내용이 바뀌지 않은 컨테이너도 다시 시작될 수 있다.
- **실패 시 부담.** FE lint가 실패해도 AI·BE는 계속 돌아 러너를 더 쓴다.
- **효과가 작을 수 있다.** 한 파트만 고친 MR은 원래 다른 파트를 기다리지 않아 빨라지지 않는다. BE 5~6분도 그대로다.
- **일정.** 11/6 13:00 QA 전에 머지한다면 다른 머지가 뜸할 때 넣고, QA 당일 오전에는 CI를 건드리지 않는다.

## 열린 질문

1. **리뷰어:** `infra/`는 가은님 리뷰인데 오늘 부재다. 추천: 재현님이 임시 인프라로 직접 확인해 머지하고, 복귀 후 가은님께 확인을 요청한다.
