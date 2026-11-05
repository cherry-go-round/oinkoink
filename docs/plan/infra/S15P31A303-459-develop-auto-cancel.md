# S15P31A303-459 — develop·master 파이프라인 자동 취소 끄기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-459
- 브랜치: `ci/S15P31A303-459-develop-auto-cancel`
- 크기: 보통. CI와 배포 동작이 바뀐다.
- 완료 기준:
  - [ ] develop·master 파이프라인은 새 머지가 와도 취소되지 않는다
  - [ ] MR 파이프라인은 새 커밋이 오면 지금처럼 취소된다
  - [ ] 연속 머지에서 앞 파이프라인이 끝까지 돌고 배포까지 되는 것을 확인한다
  - [ ] 리뷰와 develop Merge, 결과 문서 작성. 가은님 복귀 후 확인을 요청한다

## 왜 필요한가

`default.interruptible: true`라서 새 머지가 오면 앞 파이프라인이 취소되고, 시작 전인 배포 job도 함께 취소된다. 배포 job의 `changes`는 이번 머지만 보므로, 뒤 머지가 FE만 고쳤다면 BE·AI 배포 job이 없다. 사람이 Retry하기 전까지 서버에 들어가지 않는다.

- **빈도:** 11/05 09:00~12:54에 머지가 25번으로 약 9분에 한 번이다. 전 파트가 도는 파이프라인은 머지부터 배포까지 약 10분 걸렸다.
- **실제 누락:** 11/05 09:34~09:52, 11:26~11:54. 두 번째는 `69389401`(BE·AI)이 `95edf69f`(FE)에 취소되어 S15P31A303-395, S15P31A303-447이 빠졌고, Retry로 복구했다.
- **일정:** 11/6 13:00 QA 전에 누락 위험을 없앤다.

`interruptible`의 이유인 "이전 파이프라인은 낡은 코드를 검사한다"는 MR에는 맞지만, 머지마다 배포해야 하는 develop·master에는 맞지 않는다. 가은님 설계를 바꾸는 일이라 복귀 뒤에 확인을 요청한다(11/05 재현님 결정).

## 할 일 — 파일 단위

- `.gitlab-ci.yml`:
  - `workflow.rules`에 develop·master 규칙을 `if: $CI_COMMIT_BRANCH` 앞에 추가한다.

    ```yaml
    # develop·master는 머지마다 배포가 있으므로 새 머지가 와도 앞 파이프라인을 취소하지 않는다
    - if: $CI_COMMIT_BRANCH == "develop" || $CI_COMMIT_BRANCH == "master"
      auto_cancel:
        on_new_commit: none
    ```

  - `default.interruptible` 주석에 MR에 적용된다는 설명을 더한다. 값은 바꾸지 않는다.
- `docs/result/infra/S15P31A303-459-develop-auto-cancel.md`: 결과 문서.

GitLab 프로젝트 설정은 바꾸지 않는다.

## 검증 — 단계 → 확인 방법

- yml 문법 → `yaml.safe_load`로 읽고 `workflow.rules` 순서를 확인한다. 로컬에 CI 검사 명령이 없다.
- `auto_cancel` 지원 여부 → MR 파이프라인이 만들어지는지 본다. SSAFY GitLab 버전을 확인하지 못했고, 지원하지 않으면 문법 오류로 파이프라인이 만들어지지 않는다. 이 경우 머지하지 않고 다시 정한다.
- 배포 조건 → `git diff`에 `deploy-`·`resource_group`·`changes:`·job `interruptible` 변경이 없는지 본다.
- MR 취소 유지 → 머지 뒤 MR 브랜치에 커밋을 연속으로 올렸을 때 앞 파이프라인이 취소되는지 본다.
- develop 취소 해제 → 머지 뒤 연속 머지에서 앞 파이프라인이 끝까지 돌고, 서버 이미지와 develop이 맞는지 본다.

## 하지 않을 것

- 러너 `limit`, 슬롯 간 캐시 공유. 가은님 복귀 뒤에 정한다.
- 프로젝트의 Auto-cancel redundant pipelines 설정 변경. MR 취소까지 꺼진다.
- 배포 job의 `changes` 조건 변경과 BE job 합치기.

## 위험

- **MR 대기 증가.** develop 파이프라인이 취소되지 않아 검사 러너 슬롯 2개를 더 오래 쓴다. 머지가 몰리면 MR job이 더 기다린다.
- **배포 지연과 재배포 증가.** 뒤 머지의 배포는 앞 파이프라인 뒤로 밀릴 수 있고, 머지마다 해당 파트의 컨테이너가 다시 시작된다. AI를 고친 머지가 잇따르면 `ai-worker`도 그만큼 자주 교체된다.
- **옛 배포 차단.** 뒤 파이프라인의 같은 환경 배포가 먼저 끝나면 Prevent outdated가 앞 배포를 막아 job이 실패로 보일 수 있다. 뒤 커밋에 앞 커밋이 들어 있어 내용은 빠지지 않는다.
- **머지하면 배포가 돈다.** `.gitlab-ci.yml`이 조건에 있어 BE·Nginx·FE 웹이 배포되고, 진행 중인 develop 파이프라인이 취소될 수 있다. 앞 배포가 끝난 뒤 머지가 뜸할 때 넣고, QA 당일 오전에는 CI를 건드리지 않는다.
- **되돌리기.** 규칙을 뺀 커밋을 머지하면 원래대로 돌아간다.

## 열린 질문

1. **리뷰어:** CI는 가은님 승인 대상인데 부재다. 추천: 재현님이 임시 인프라로 직접 확인해 머지하고, 복귀 후 가은님께 확인을 요청한다.
2. **master 포함:** 추천: 포함한다. master 머지에도 앱 배포 job이 있어 같은 이유가 적용된다. develop만 끄는 것으로 줄여도 이번 문제는 해결된다.
