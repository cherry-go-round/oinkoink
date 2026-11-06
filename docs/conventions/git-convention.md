# Git 컨벤션

> `KEY`는 예시의 프로젝트 키 자리표시자다. 실제 작업에는 발급된 전체 티켓 키를 쓴다. 현재 확인된 예: `S15P31A303-45`. 프로젝트 키는 반드시 **대문자**로 유지한다.
>
> 이 컨벤션은 추후 Claude skill 등으로 재가공할 예정입니다.

## 브랜치

| 브랜치 | 어디서 따고 → 어디로 |
| --- | --- |
| `feat/` `fix/` `refactor/` `docs/` `chore/` `ci/` | develop → develop |
| `hotfix/` (웬만하면 안 쓸 예정) | master → master + develop |
| develop | 시연·배포 때 → master |

- 이름: `<type>/<전체 티켓 키>-<설명>`. 예: `feat/KEY-23-oauth-login`, `docs/S15P31A303-45-agent-guidelines`.
- type과 설명은 영문 소문자·숫자·하이픈을 사용한다. 티켓 키의 대문자는 유지한다.
- 티켓 발급·상태·완료 조건은 [Jira 컨벤션](jira-convention.md)을 따른다.
- 이미 해당 티켓의 작업 브랜치면 재사용한다.

## 커밋

```
feat: [KEY-23] OAuth 로그인 구현
```

- type: `feat` `fix` `refactor` `docs` `test` `chore` `ci`
- 한 커밋 = 한 목적. `수정` `WIP` 같은 메시지 금지
- `.env`, 비밀값, 빌드 산출물 커밋 금지

## 작업 흐름

아래 커밋·push·셀프 머지는 팀원의 일반 흐름이다. AI 작업은 [티켓 작업 절차](../workflows/ticket-workflow.md)의 계획서·커밋·push/MR 확인 지점을 함께 적용하고, **머지는 사람이 한다**.

1. Jira 티켓 → `진행 중`
2. 작업 트리 확인 후 `develop` 최신화와 브랜치 생성. 예: `git switch develop`, `git pull --ff-only origin develop`, `git switch -c feat/KEY-23-oauth-login`. 명령은 순서대로 실행하고 실패 시 다음 단계로 넘어가지 않는다.
3. 커밋 & push (작업 중이면 `Draft:` MR). AI는 각각 필요한 허락을 받는다. 기능 브랜치는 push만으로는 CI가 돌지 않고 MR(Draft 포함)을 열어야 검사가 돈다(S15P31A303-474). MR 없이 검사하려면 GitLab 화면의 Run pipeline을 쓴다.
4. MR 직전: `git fetch origin`, `git rebase origin/develop`, 로컬 검사 1회, 허락받은 push 순으로 실행한다. 동일 내용으로 최신 반영·검사를 마쳤으면 중복 실행하지 않는다. 내용 변경·실패 수정 시 영향받는 검사는 다시 한다.
5. MR 제목 `[KEY-23] OAuth 로그인 구현`, 템플릿 채우기
6. CI 통과 → 직접 머지, DB·공용 코드·CI 변경은 담당자 승인 후 (Merge commit, **Squash 체크 해제**)
7. 머지 확인 후 Jira 티켓 → `완료`

처음 push할 때는 `git push -u origin <작업 브랜치>`로 대상 원격 브랜치를 명시한다. 공개된 작업 브랜치를 rebase하여 이력이 바뀌었으면 `git push --force-with-lease origin <작업 브랜치>`를 사용한다. 일반 `--force`는 사용하지 않는다. push 허락은 커밋 허락과 별개다.

문서 전용 티켓은 애플리케이션 로컬 검사를 생략하고 결과 문서 또는 작은 작업의 MR 본문에 이유를 적는다. 실행하지 않은 테스트 체크박스는 통과로 표시하지 않고, 해당 없음·생략 이유를 적는다.

hotfix는 `origin/master`를 기준으로 분리·최신 반영하고 `master`와 `develop` 양쪽 반영을 확인한다. 실제 릴리스의 `develop` → `master` MR은 별도 대상과 승인 조건을 확인한다.

## 머지 규칙

| 대상 | 조건 |
| --- | --- |
| → develop | CI 통과 + 최신 develop 반영 → 셀프 머지 (예외 아래 참고) |
| → master | 위 조건 + 인프라 담당 승인 (부재 시 파트장) |

- master, develop 직접 push 금지
- 리뷰는 비차단: MR에 파트장을 리뷰어로 지정하고, CI 통과·최신 대상 브랜치 반영 등 머지 조건을 충족하면 사람이 셀프 머지한다. 파트장은 나중에 보고 문제가 있으면 코멘트나 후속 티켓으로 남긴다. 아래 담당자 승인 예외와 master 승인 조건은 생략하지 않는다.
- 예외: DB(스키마·마이그레이션), 공용 코드, CI 설정을 바꾸면 해당 담당자 승인을 받은 뒤 머지
- GitLab 설정: `Pipelines must succeed` 켜기 (CI 실패 시 머지 버튼 잠김)
- MR 전에 최신 대상 브랜치로 rebase한다. 이후 사람이 **Merge commit**, **Squash 체크 해제**로 머지한다. rebase는 사전 최신화 단계이고 Merge commit은 최종 머지 방식이다.
- 충돌날 경우 더 나중에 머지하는 팀원이 해결

## MR 템플릿

[mr-template.md](mr-template.md) 참고. GitLab에서 MR 생성 시 본문에 자동으로 채워진다.

> GitLab은 `.gitlab/merge_request_templates/` 경로만 인식하므로 [`Default.md`](../../.gitlab/merge_request_templates/Default.md)에 같은 내용이 있다. 템플릿을 고치면 두 파일을 같이 수정할 것.
