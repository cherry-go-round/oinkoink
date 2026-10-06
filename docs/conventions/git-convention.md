# Git 컨벤션

> `KEY`는 추후 Jira 프로젝트 키가 나오면 수정 예정. 키는 반드시 **대문자** (소문자는 Jira가 인식 못 함)
>
> 이 컨벤션은 추후 Claude skill 등으로 재가공할 예정입니다.

## 브랜치

| 브랜치 | 어디서 따고 → 어디로 |
| --- | --- |
| `feat/` `fix/` `refactor/` `docs/` `chore/` `ci/` | develop → develop |
| `hotfix/` (웬만하면 안 쓸 예정) | master → master + develop |
| develop | 시연·배포 때 → master |

- 이름: `feat/KEY-23-oauth-login` (영문 소문자 + 하이픈)
- 티켓 발급은 Jira 컨벤션 기준으로 적을 예정

## 커밋

```
feat: [KEY-23] OAuth 로그인 구현
```

- type: `feat` `fix` `refactor` `docs` `test` `chore` `ci`
- 한 커밋 = 한 목적. `수정` `WIP` 같은 메시지 금지
- `.env`, 비밀값, 빌드 산출물 커밋 금지

## 작업 흐름

1. Jira 티켓 → `진행 중`
2. `git switch develop && git pull && git switch -c feat/KEY-23-oauth-login`
3. 커밋 & push (작업 중이면 `Draft:` MR)
4. MR 직전: `git fetch origin && git rebase origin/develop && git push --force-with-lease`, 로컬 검사 1회
5. MR 제목 `[KEY-23] OAuth 로그인 구현`, 템플릿 채우기
6. CI 통과 → 직접 머지, DB·공용 코드·CI 변경은 담당자 승인 후 (Merge commit, **Squash 체크 해제**)
7. 머지 확인 후 Jira 티켓 → `완료`

## 머지 규칙

| 대상 | 조건 |
| --- | --- |
| → develop | CI 통과 + 최신 develop 반영 → 셀프 머지 (예외 아래 참고) |
| → master | 위 조건 + 인프라 담당 승인 (부재 시 파트장) |

- master, develop 직접 push 금지
- 리뷰는 비차단: MR에 파트장을 리뷰어로 지정만 하고, CI 통과하면 바로 머지. 파트장은 나중에 보고 문제가 있으면 코멘트나 후속 티켓으로
- 예외: DB(스키마·마이그레이션), 공용 코드, CI 설정을 바꾸면 해당 담당자 승인을 받은 뒤 머지
- GitLab 설정: `Pipelines must succeed` 켜기 (CI 실패 시 머지 버튼 잠김)
- squash 말고 rebase 기반으로 머지
- 충돌날 경우 더 나중에 머지하는 팀원이 해결

## MR 템플릿

[`.gitlab/merge_request_templates/Default.md`](../../.gitlab/merge_request_templates/Default.md)에 등록되어 있어 GitLab에서 MR 생성 시 자동으로 채워진다.

```markdown
## 관련 이슈
- KEY-

## 작업 내용
<!-- 무엇을, 왜 바꿨는지 2~3줄 -->

## 주요 변경 사항
<!-- API, DB, 화면, 설정 중 무엇이 달라졌는지 -->
-

## 테스트
- [ ] 단위 테스트 통과
- [ ] 빌드 통과
- [ ] 로컬 검사(lint, 타입 체크) 1회 통과
- [ ] 수동 테스트 완료

## 머지 전 확인
- [ ] 최신 develop을 반영했다
- [ ] diff를 직접 한 번 훑었다 (AI가 짠 코드 포함)
- [ ] 커밋 메시지가 컨벤션을 따른다
- [ ] DB·공용 코드·CI를 바꿨다면 담당자 승인을 받았다
```
