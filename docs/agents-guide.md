# 에이전트 지침 구성과 유지 관리

## 범위와 문서 배치

현재 저장소는 하나의 Git 저장소 안에 `backend/`, `frontend/`, `ai/`, `infra/`가 있는 구조다. 요청의 전역 지침은 **저장소 루트**의 공통 지침으로 구현했다. 개인 환경의 `~/.codex/AGENTS.md`나 `~/.claude/CLAUDE.md`는 수정하지 않는다.

| 위치 | 책임 |
| --- | --- |
| 루트 `AGENTS.md` | 공통 원칙·필수 참조·세 확인 지점·절대 규칙 |
| `backend/AGENTS.md` | 백엔드 구조·의존·null 계약과 관련 문서·검사 진입점 |
| `frontend/AGENTS.md` | 프런트엔드 적용 범위·함수 네이밍 문서 연결 |
| `ai/AGENTS.md` | AI 적용 범위·함수 네이밍 문서 연결 |
| 위 네 위치의 `CLAUDE.md` | 각각 `@AGENTS.md` 한 줄로 같은 위치의 원본 가져오기 |
| `docs/workflows/` | 티켓 처리의 상세 순서·예외·체크리스트 |
| `docs/conventions/` | Git·Jira와 파트별 네이밍의 상세 원본 |
| `docs/templates/` | 계획서·결과 문서의 골격 |
| `backend/docs/adr/` | 백엔드 설계 결정·ADR 운영 규칙 |
| `backend/src/main/java/com/oinkoink/domain/judgment/README.md` | 판정 모듈 책임·기존 계약의 호환성 |
| `docs/plan/`, `docs/result/` | 티켓별 결정·결과 기록 |

`AGENTS.md`에 모든 상세 표와 예시를 넣지 않는다. 해당 작업을 시작할 때 읽을 문서를 명시적으로 연결한다. 여러 파트를 수정하면 해당하는 모든 파트의 지침을 읽는다. `infra/`에는 아직 별도 언어 규칙을 만들 근거가 없어 공통 규칙만 적용한다.

파트가 나중에 독립 저장소로 분리되면 공통 지침·참조 문서도 함께 옮기고 상대 링크를 다시 확인한다. 현재의 부모 디렉터리가 계속 존재한다고 가정하지 않는다.

## 도구별 읽기와 확인

- **Codex**: 공식 문서는 사용자 전역 지침과 프로젝트 루트부터 작업 디렉터리까지의 지침을 순서대로 구성한다고 설명한다. 루트에서 시작한 작업은 변경할 파트의 지침을 직접 읽도록 루트 문서에도 명시했다. 기본 지침 크기 한도를 고려해 상세 내용은 링크로 분리했다. [OpenAI 공식 안내](https://learn.chatgpt.com/docs/agent-configuration/agents-md)
- **Claude Code**: 공식 문서는 지원 버전·설정에 따른 직접 `AGENTS.md` 로딩과 `CLAUDE.md`의 `@AGENTS.md` 가져오기를 설명한다. 이 저장소는 티켓 완료 기준과 Windows 환경을 고려해 각 위치에 가져오기 파일을 둔다. 심볼릭 링크나 규칙 사본은 만들지 않는다. [Anthropic 공식 안내](https://code.claude.com/docs/en/memory#share-one-file-with-other-coding-tools)
- Markdown 링크는 두 도구에서 자동 import된다고 가정하지 않는다. 필요한 문서를 읽으라는 조건을 진입점에 적는다. 상세 문서 전체를 `@`로 가져와 매번 전부 로딩하는 방식은 사용하지 않는다.
- 지침 파일은 권한·브랜치 보호·CI 설정을 대신하지 않는다. 로딩과 실제 도구 동작은 각 환경에서 확인한다.

확인 방법:

1. Codex를 루트·`backend/`·`frontend/`에서 각각 시작하여 적용 지침과 해당 파트의 네이밍 문서를 설명하게 한다. 반대 파트의 조회 계약을 적용하지 않는지 확인한다.
2. Claude Code에서 `/context` 또는 `/memory`로 `CLAUDE.md`가 로딩되는지 확인하고, 연결된 `AGENTS.md`의 규칙을 설명하게 한다. 기대한 지침이 없으면 공식 문서의 로딩 조건과 개인·조직 설정을 확인한다.
3. 계획서 확인 전 구현, 커밋 허락만 받고 push, AI의 머지를 요구하는 상황에서 각각 필요한 멈춤 지점을 설명하는지 확인한다.

위 항목은 사용자 환경에서 수행할 수 있는 수용 확인 방법이다. 이 저장소의 문서·링크 검사만으로 Codex·Claude의 새 세션 로딩까지 검증했다고 기록하지 않는다.

## 원문 정리 시 적용한 결정

- 중복된 결과 문서 목록은 머리말 → 구조 → 코드 → 검증 → 남은 것의 한 목록으로 통합했다.
- Git의 셀프 머지는 사람의 행동으로 해석했다. AI는 MR을 준비하되 직접 머지하지 않는다.
- Git 원문의 rebase와 Merge commit은 서로 다른 단계다. MR 전 최신 대상 브랜치로 rebase하고, 사람은 squash를 끈 Merge commit 방식으로 머지한다. GitLab의 구체적인 서버 merge method 설정은 이 작업에서 바꾸지 않았다.
- 티켓 절차의 최신 반영·검사와 Git 문서의 MR 직전 검사는 같은 검증을 가리킨다. 미커밋 변경 때문에 rebase할 수 없는 경우와 이후 변경으로 재검사가 필요한 경우를 절차에 명시했다.
- `KEY`는 예시 자리표시자로 남길 수 있으나 실제 브랜치·커밋·문서에는 발급된 대문자 티켓 키를 사용한다. 현재 확인한 프로젝트 티켓은 `S15P31A303-45`다.
- 원문에서 참조한 기존 `CLAUDE.md`의 작업 원칙·절대 규칙 전문은 제공되지 않았고 저장소에도 없었다. 제공된 최소 변경·단순함·승인·staging 규칙을 명문화했으며, 별도 미제공 규칙까지 취합했다고 주장하지 않는다.

## 출처

공식 자료 확인일: **2026-10-15**. 공식 도구의 동작 설명과 팀의 운영 결정을 구분한다.

| 자료 | 반영 내용 |
| --- | --- |
| [OpenAI — Custom instructions with AGENTS.md](https://learn.chatgpt.com/docs/agent-configuration/agents-md) | 공통·하위 지침의 계층, 발견 범위, 크기 제한을 고려한 구성 |
| [OpenAI — Rethinking skills and prompts](https://developers.openai.com/blog/rethinking-skills-and-prompts-for-gpt-6-astra) | 짧은 공통 지침과 작업별 관련 문서 참조 |
| [Anthropic — How Claude remembers your project](https://code.claude.com/docs/en/memory) | 가져오기 방식·로딩 확인·중복 지침 방지 |
| 사용자 제공 티켓 절차·Git 컨벤션·Jira 10/14 updated | 작업 크기, 세 확인 지점, Git/Jira 운영 규칙 |
| [S15P31A303-45](https://ssafy.atlassian.net/browse/S15P31A303-45) | 원본 단일화, `@AGENTS.md`, 자율 판단 범위, 계획/결과 분리 |
| 첨부 `function-naming-java-spring.md` | [백엔드 상세 원문](conventions/backend/function-naming.md) |
| 첨부 `function-naming.md` | [프런트엔드 상세 원문](conventions/frontend/function-naming.md) |

두 네이밍 첨부의 본문·예시·참고 링크는 파트별 상세 문서에 보존했다. 그 안의 React·Spring·Google·Azure 링크를 이번 작업에서 모두 재검증한 것은 아니다. 제공된 Jira 문서의 `image.png`는 이미지 본문이 없어 취합 대상 내용으로 추정하지 않았다.

## 유지 관리·미확정 사항

- Git·Jira 변경은 각각의 컨벤션 원본에서 관리한다. 진입점에 형식·표를 복제하지 않는다.
- MR 템플릿을 바꾸면 `docs/conventions/mr-template.md`와 `.gitlab/merge_request_templates/Default.md`를 함께 갱신한다.
- 언어별 네이밍은 상세 문서에서 관리한다. 파트별 `AGENTS.md`에는 상세 규칙을 중복 요약하지 않고 적용 조건과 링크를 둔다.
- 새 스택이 들어오면 실제 manifest·wrapper·lockfile·CI에서 검증 명령을 확인하여 해당 파트 지침에 적용 조건과 문서 링크를 추가한다. 현재 백엔드의 요구 버전·Gradle Wrapper 검사 명령·테스트 실행 조건은 [backend/README.md](../backend/README.md)에서 관리하며, 실제 설정은 backend/build.gradle·backend/gradle/wrapper/gradle-wrapper.properties와 CI를 확인한다. 다른 파트도 각 manifest·lockfile·CI를 기준으로 확인하고 미확정이라고 일괄 가정하지 않는다.
- 향후 Claude skill 등으로 재가공하더라도 별도 사본이 규칙의 새 원본이 되지 않도록 이 문서들을 참조한다. 이번 작업에는 skill 생성이 포함되지 않는다.
