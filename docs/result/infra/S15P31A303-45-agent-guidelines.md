# S15P31A303-45 — AI 코딩 도구 작업 규칙 정리

## 1. 머리말

- 티켓: [S15P31A303-45](https://ssafy.atlassian.net/browse/S15P31A303-45)
- 브랜치: `docs/S15P31A303-45-agent-guidelines`
- 계획서: [작업 계획](../../plan/infra/S15P31A303-45-agent-guidelines.md)
- 한 줄 요약: 공통·백엔드·프런트엔드 지침과 상세 규칙을 분리하고, Claude가 같은 원본을 가져오게 했다.

## 2. 구조

| 위치 | 내용 |
| --- | --- |
| 루트 `AGENTS.md` | 공통 원칙·세 확인 지점·상세 문서 연결 |
| `backend/AGENTS.md`, `frontend/AGENTS.md` | 파트별 적용 범위·네이밍 문서 연결 |
| 위 세 위치의 `CLAUDE.md` | `@AGENTS.md` 한 줄 |
| `docs/workflows/ticket-workflow.md` | 크기 판단부터 머지 확인까지 상세 절차 |
| `docs/conventions/` | Git·Jira와 backend/frontend 함수 네이밍 |
| `docs/templates/` | 계획서·결과 문서 골격 |
| `docs/agents-guide.md`, `docs/README.md`, `README.md` | 배치 근거·공식 출처·문서 탐색 |
| `docs/plan/infra/`, `docs/result/infra/` | 이 티켓의 계획·결과 |

기존 두 MR 템플릿은 내용이 같아 유지했다. 애플리케이션·CI·GitLab 설정은 변경하지 않았다.

## 3. 코드

문서 전용 작업이다. `AGENTS.md`에는 공통으로 반드시 적용할 규칙과 관련 문서를 읽는 조건을 두고, 상세 절차·표·예시는 `docs/`로 분리했다. `CLAUDE.md`에는 규칙 사본을 두지 않았다.

두 첨부의 상세 본문은 줄바꿈을 LF로 통일하여 각 파트 문서에 보존했다. 파트별 `AGENTS.md`는 적용 범위와 해당 상세 문서를 읽는 조건만 둔다. 다른 파트와의 비교나 상세 규칙의 중복 요약은 넣지 않았다.

계획서·커밋·push/MR의 확인 지점은 공통 지침에 남기고, 세부 행동은 작업 절차에 뒀다. 작은 작업의 예외는 계획서·별도 결과 문서에만 적용한다. 계획서는 결정 중심, 결과 문서는 구조 → 코드 → 실제 검증 순서로 구성했다.

사람의 셀프 머지와 AI의 머지 금지를 구분했다. Git 원문의 rebase는 MR 전 최신화, Merge commit은 squash를 끈 최종 머지로 정리했다. Jira의 깨진 표와 중복 결과 문서 항목도 정돈했다.

공식 자료와 도구별 확인 방법은 [에이전트 지침 안내](../../agents-guide.md)에 기록했다. 문서 목차는 `docs/README.md`에서 관리하고 루트 README는 색인으로 연결한다. 개인 전역 설정은 변경하지 않았다.

## 4. 검증 결과

| 실제 실행한 명령·확인 방법 | 결과 |
| --- | --- |
| `git fetch origin` | 성공. 기본 권한에서는 `.git/FETCH_HEAD` 쓰기 제한으로 실패했으나 허용된 권한으로 재실행하여 성공 |
| `git rev-list --left-right --count develop...origin/develop` | `0 0`: 로컬 develop과 원격 develop 일치 |
| `git switch -c docs/S15P31A303-45-agent-guidelines origin/develop` | 성공. 파일 변경 전에 최신 원격 develop 기준 브랜치 생성·전환 |
| `rg --files --hidden -g '*.md' -g '!.git'`와 PowerShell 인라인 문서 검사 | Markdown 20개, 로컬 파일 링크 43개 확인. 링크 대상 모두 존재 |
| PowerShell `[System.Text.UTF8Encoding]::new($false, $true).GetString(...)` 및 개행·코드 펜스 검사 | 20개 문서가 UTF-8(BOM 없음)·LF·최종 개행 준수. 닫히지 않은 코드 펜스 없음 |
| PowerShell `ReadAllText` 및 `-cne` 비교 | 세 CLAUDE 파일이 정확히 `@AGENTS.md` 한 줄. 연결 대상 존재. 두 네이밍 원문은 LF 정규화 후 동일. 기존 MR 템플릿 두 파일도 동일 |
| `git diff --check` | 성공, 출력 없음 |
| `git status --short`, `git diff --stat`, `git diff -- docs/conventions/git-convention.md README.md` | 문서 검토 시점에 문서 변경만 존재. 기존 파일 변경은 README와 Git 컨벤션. 신규 파일은 문서·지침 |

세 확인 지점·개별 staging·사람의 머지·미충족 기준 기록을 내용 검토했다. 공통 지침은 45줄이며, 파트별 지침은 적용 범위와 상세 네이밍 문서 연결로 각각 7줄로 줄였다.

애플리케이션 테스트·빌드·lint는 문서 전용 작업이며 실행 설정도 아직 없어 생략했다. 브랜치는 원격 develop에서 분리했다. 커밋 후 최신 develop 반영 여부와 최종 검증·전달 상태는 MR 본문 및 Git 이력에서 확인한다.

## 5. 남은 것·위험

- 티켓의 문서 작성 완료 기준은 모두 문서에 반영했다. 계획서 → 확인 → 구현 → 결과 → 커밋 확인 → 커밋의 흐름과 별도 push/MR 허락, 작은 작업의 범위, 단일 지침 원본을 확인했다.
- 실제 Codex·Claude 새 세션에서의 로딩 확인은 수행하지 않았다. 수용 확인 방법을 안내 문서에 남겼다.
- 애플리케이션 manifest·wrapper가 없어 빌드·테스트·lint 명령을 확정하지 않았다. 실제 스택 도입 시 파트별 지침을 갱신해야 한다.
- 기존 `CLAUDE.md` 절대 규칙의 별도 전문과 Jira 원문의 `image.png`는 제공되지 않아 추가 내용을 추정하지 않았다.
- 이 규칙 도입 작업은 사용자의 문서 생성 요청으로 진행했다. 별도의 계획 확인을 받은 것으로 기록하지 않는다.
- 커밋·push·MR은 사용자 승인을 받아 진행한다. 최종 전달 상태는 Git 이력과 MR에서 확인한다. Jira는 조회 당시 `진행 중`이며 실제 머지 전 완료 처리하지 않는다.
