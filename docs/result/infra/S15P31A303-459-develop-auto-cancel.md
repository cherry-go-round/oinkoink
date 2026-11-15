# S15P31A303-459 — develop·master 파이프라인 자동 취소 끄기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-459
- 브랜치: `ci/S15P31A303-459-develop-auto-cancel`
- 계획서: [S15P31A303-459-develop-auto-cancel.md](../../plan/infra/S15P31A303-459-develop-auto-cancel.md)
- 한 줄 요약: develop·master 파이프라인은 새 머지가 와도 취소되지 않게 했다. MR 파이프라인의 취소와 배포 job 조건은 바꾸지 않았다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `.gitlab-ci.yml` | `workflow.rules`에 develop·master 규칙(`auto_cancel.on_new_commit: none`), 관련 주석 |

## 3. 코드

- **규칙 위치:** `$CI_OPEN_MERGE_REQUESTS` 규칙 뒤, `$CI_COMMIT_BRANCH` 규칙 앞에 두었다. 파이프라인이 만들어지는 조건은 그대로다.
- **`default.interruptible: true`는 유지:** MR 파이프라인은 지금처럼 새 커밋이 오면 취소된다.
- **프로젝트 설정은 바꾸지 않음:** Auto-cancel redundant pipelines를 끄면 MR 취소까지 꺼진다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `yaml.safe_load`와 `workflow.rules` 확인 스크립트 | 규칙 4개, 순서 확인. `auto_cancel`은 develop·master 규칙에만 있고 `default.interruptible`은 `true` |
| `needs` 대상 확인 스크립트 | 통과 |
| `git diff`에서 `deploy-`·`resource_group`·`changes:`·`script`·`interruptible:`·`needs:` 줄 | 변경 없음 |
| MR 파이프라인과 머지 뒤 develop 파이프라인 | 파이프라인이 만들어지고 배포까지 돌아, SSAFY GitLab이 `auto_cancel`을 받아들이는 것을 확인 |
| 연속 머지 11/05 15:32 `3133ed3`(AI+BE), 15:34 `dea5a38`(BE) 러너 로그 | 앞 파이프라인이 취소되지 않음. `deploy-backend`(842256) 15:40, `deploy-ai`(842257) 15:41, 뒤 파이프라인 `deploy-backend`(842313) 15:45 성공 |

- 생략·실행 불가 항목과 이유: GitLab CI Lint와 실제 파이프라인은 로컬에서 돌릴 수 없다. job과 머지의 대응은 러너 로그의 순서로 판단했다(로그의 파이프라인 번호가 0이다). 검사 명령을 바꾸지 않아 FE·BE·AI 검사는 로컬에서 돌리지 않았다.
- 확인하지 못한 것: MR 연속 커밋의 취소는 보지 못했다. 16:24에 `be-test`(843106) 1건이 취소된 기록이 있지만 서버 로그로는 원인을 구분할 수 없다. master는 그동안 머지가 없어 동작을 보지 못했다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`8218b2b`)를 기준으로 했다.

## 5. 남은 것·위험

- 미충족 완료 기준: MR 연속 커밋의 취소 확인, master 머지 동작 확인, 가은님 복귀 후 확인.
- 남은 작업·위험:
  - **MR 대기 증가:** develop 파이프라인이 취소되지 않아 검사 러너 슬롯 2개를 더 오래 쓴다. 머지가 몰리면 MR job이 더 기다린다.
  - **배포 지연과 재배포 증가:** 뒤 머지의 배포는 앞 파이프라인 뒤로 밀릴 수 있고, 머지마다 해당 파트의 컨테이너가 다시 시작된다.
  - **옛 배포 차단:** 뒤 파이프라인의 같은 환경 배포가 먼저 끝나면 Prevent outdated가 앞 배포를 막아 job이 실패로 보일 수 있다. 뒤 커밋에 앞 커밋이 들어 있어 내용은 빠지지 않는다.
  - **별도 확인 사항:** `$CI_OPEN_MERGE_REQUESTS` 규칙이 먼저 걸리므로, develop을 원본으로 하는 MR(develop → master)이 열려 있으면 develop push에 브랜치 파이프라인이 만들어지지 않을 수 있다. 이전부터 있던 규칙이라 바꾸지 않았고, 실제 동작은 확인하지 못했다. 가은님 복귀 뒤에 함께 본다.
