# S15P31A303-45 — AI 코딩 도구 작업 규칙 정리

## 티켓·완료 기준

- 티켓: [S15P31A303-45](https://ssafy.atlassian.net/browse/S15P31A303-45)
- 브랜치: `docs/S15P31A303-45-agent-guidelines`
- 루트·백엔드·프런트엔드 `AGENTS.md`를 분리하고 `CLAUDE.md`는 각각 `@AGENTS.md`만 포함한다.
- 티켓 처리 절차와 세 확인 지점, 작은 작업의 자율 판단 범위를 문서화한다.
- Git·Jira·함수 네이밍의 상세 규칙은 별도 문서에 두고 지침에서 연결한다.
- 계획서에는 결정과 실행 항목을, 결과 문서에는 변경 이유와 실제 검증 결과를 기록한다.

## 왜 필요한가

공통 협업 절차와 언어별 함수 계약을 섞지 않고, Codex와 Claude가 동일한 원본을 읽게 한다.

## 할 일 — 파일 단위

- `AGENTS.md`, `backend/AGENTS.md`, `frontend/AGENTS.md`: 공통 원칙·확인 지점·파트별 필수 문서 연결.
- 같은 세 위치의 `CLAUDE.md`: 원본을 가져오는 한 줄 파일.
- `docs/workflows/ticket-workflow.md`: 크기 판단부터 사람의 머지 확인까지 작업 절차.
- `docs/conventions/git-convention.md`: 기존 규칙의 중복·모호한 표현 정리.
- `docs/conventions/jira-convention.md`: 제공된 10/14 규칙 정리.
- `docs/conventions/backend/function-naming.md`, `docs/conventions/frontend/function-naming.md`: 첨부 원문을 파트별로 보존.
- `docs/templates/plan.md`, `docs/templates/result.md`: 재사용할 문서 골격.
- `docs/agents-guide.md`: 문서 배치 근거·도구별 로딩·출처·미확정 항목.
- `docs/README.md`: 문서 색인. 루트 `README.md`에는 색인으로 가는 링크만 둔다.
- `docs/result/infra/S15P31A303-45-agent-guidelines.md`: 실제 작업 결과.

## 검증 — 단계 → 확인 방법

- 분리 구조 → 루트에는 공통 규칙, 각 파트에는 해당 네이밍 문서만 연결되는지 검토.
- 참조 → Markdown 내부 파일 링크와 세 `@AGENTS.md` 대상 존재 여부 확인.
- 형식 → UTF-8·LF·최종 개행, `git diff --check` 확인.
- 원문 충실도 → 함수 네이밍 원문 일치, 세 확인 지점·문서 순서·Git/Jira 예외 점검.
- 실행 검사 → 문서 전용 변경이므로 애플리케이션 테스트·빌드·lint는 생략하고 이유를 결과에 기록.

## 하지 않을 것

- 애플리케이션·CI·GitLab 설정 변경, 임의의 빌드 명령 추가.
- 개인 전역 설정 변경, skill 생성, AI의 머지.
- 커밋·push·MR은 사용자 승인 후 수행한다.
- 제공되지 않은 기존 `CLAUDE.md`의 절대 규칙 추정.

## 열린 질문

- 현재 애플리케이션 manifest·wrapper가 없으므로 스택별 검증 명령은 초기 설정 티켓에서 확정한다.
