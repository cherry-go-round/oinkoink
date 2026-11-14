# 문서 색인

## 도메인·설계 문서

| 문서 | 용도 |
| --- | --- |
| [용어사전](용어사전.md) | 공공임대와 서비스의 한글·영문 명칭, 의미와 사용 범위 |
| [알림 정책](notification-policy.md) | 알림 종류·발송 시점·설정·숨김과 범위 |
| [백엔드 애그리거트 구조](../backend/docs/애그리거트구조.mmd) | 애그리거트 경계·구성과 참조 관계 |
| [백엔드 ADR](../backend/docs/adr/README.md) | 중요한 설계 선택의 배경·대안·결과와 결정 상태 |

## AI 파트 문서

| 문서 | 용도 |
| --- | --- |
| [AI 파이프라인 한 장 요약](../ai/docs/pipeline.md) | 수집 → 파싱 → 묶기 → 추출 → 검증 → 저장 → 판정 API 단계·모듈·저장 위치 |
| [AI 서버 운영 절차](../ai/docs/operations.md) | 일일 배치 설정, 품질 지표, 지난 공고 채우기 명령, 재추출·적재, 판정 열기 |
| [AI 결과 문서 색인](../ai/docs/result-index.md) | `docs/result/ai/` 결과 문서를 영역별로 티켓·요약·수치와 함께 |
| [상품 평가셋](../ai/eval/README.md) | 평가셋, 판정 개방 합격 기준·기록 |

## 시연 문서 (11/18 최종발표)

| 문서 | 용도 |
| --- | --- |
| [시연 대본](demo/scenario-1118.md) | 장면별 화면 조작·대사, QA·시연 계정과 되돌리기, 연습 날짜별 차이, 조심할 곳 |
| [시연 공고 목록](demo/notice-list-1118.md) | 공고 6개의 기관·접수 일정·판정·장면별 쓰임, 대체 후보 |
| [시연 데이터 매핑](demo/data-requirements-1118.md) | 시연 요구사항을 DB 테이블·칸과 코드에 대조, 분류·담당 |
| [11/11 리허설 기록](demo/rehearsal-1111.md) | 장면별 결과와 고칠 것, 동탄 문제의 원인과 해결 |
| [QA 계정 시드 스크립트](demo/seed-qa-accounts.mjs) | QA 계정에 시연 시작 상태(온보딩·신청 기록 2건)를 넣는 Node 스크립트 |

## API 명세

| 문서 | 용도 |
| --- | --- |
| [FE-BE API 명세](api/notice-analysis-api.md) | 홈·공고 탐색·공고 상세·내 분석·근거·임대조건·신청 기록 FE-BE 계약(A1~A21, B1~B13)과 결정 기록. Notion 「FE-BE API 명세서」와 같은 구조 |
| [공고 목록·지역 계약](api/notice-list-api.md) | 목록·검색·6축 필터, 공통 지역 선택, 다건 판정 식별 상태와 후속 351·247 계약 |
| [지역 코드 연동 기준](api/region-code.md) | 공식 법정동 코드·FE 지역 모델·관심 지역 Key-Value 저장·요청 규칙 |

## AI 작업 지침

| 문서 | 용도 |
| --- | --- |
| [공통 AGENTS.md](../AGENTS.md) | 전체 저장소의 작업 원칙·확인 지점 |
| [백엔드 AGENTS.md](../backend/AGENTS.md) | 패키지·의존 규칙, ADR 작성·참조, 네이밍·가독성 문서 연결 |
| [프런트엔드 AGENTS.md](../frontend/AGENTS.md) | 프런트엔드 적용 범위·함수 네이밍 문서 연결 |
| [AI AGENTS.md](../ai/AGENTS.md) | AI 적용 범위·함수 네이밍 문서 연결 |
| [에이전트 지침 안내](agents-guide.md) | 배치 근거·도구별 로딩·출처·유지 관리 |
| [티켓 작업 절차](workflows/ticket-workflow.md) | 크기 판단·계획·구현·검증·결과·승인 |

## 컨벤션

| 문서 | 용도 |
| --- | --- |
| [Git 컨벤션](conventions/git-convention.md) | 브랜치·커밋·MR·사람의 머지 |
| [MR 템플릿](conventions/mr-template.md) | GitLab 자동 템플릿과 함께 관리 |
| [Jira 컨벤션](conventions/jira-convention.md) | 이슈 생성·SP·상태·스프린트·릴리스 |
| [백엔드 메서드 네이밍](conventions/backend/function-naming.md) | Java/Spring 상세 규칙·예시·참고 자료 |
| [Java 코드 가독성](conventions/backend/readability.md) | NoticeCandidate 실제 개선 사례, 값의 묶음·생성·사용 흐름, Javadoc·검토 기준 |
| [프런트엔드 함수 네이밍](conventions/frontend/function-naming.md) | TypeScript/React 상세 규칙·예시·참고 자료 |
| [프런트엔드 상태 관리](conventions/frontend/state-management.md) | 상태를 두는 곳, 서버 데이터(react-query) 다시 부르기·쿼리 키·무효화 |
| [AI 함수 네이밍](conventions/ai/function-naming.md) | Python/FastAPI 상세 규칙·예시·참고 자료 |

## 설계

| 문서 | 용도 |
| --- | --- |
| [주요 흐름 시퀀스 다이어그램](design/sequence-diagrams.md) | 공고 관통·신청 기록·서류 체크·중복신청 대조 4개 흐름의 호출 순서·저장 위치·입력 버전 |
| [관심 단계 정리](design/house-interest-model.md) | 스크랩·찜·저장·신청 기록의 현재 동작, 애매한 지점, 정리 방안 세 가지 |
| [방안 A 확정판](design/house-interest-plan-a.md) | 화면·문구 단위 정리안: 용어, 신청 관리 세 탭, 바로 정하기, 예외 처리, 티켓, BE 요청 |

## 계획서·결과 문서

- [계획서 템플릿](templates/plan.md) → `docs/plan/<파트>/<KEY>-<설명>.md`
- [결과 문서 템플릿](templates/result.md) → `docs/result/<파트>/<KEY>-<설명>.md`
- `<파트>`: `backend`, `frontend`, `ai`, `infra` 중 주 담당 범위.
- `<KEY>`: `S15P31A303-45`처럼 숫자를 포함한 전체 티켓 키.
- `<설명>`: 브랜치의 영문 소문자·숫자·하이픈 설명과 동일하게 작성.
- [S15P31A303-45 계획](plan/infra/S15P31A303-45-agent-guidelines.md), [결과](result/infra/S15P31A303-45-agent-guidelines.md).
- [S15P31A303-41 계획](plan/frontend/S15P31A303-41-frontend-setup.md), [결과](result/frontend/S15P31A303-41-frontend-setup.md).
- [S15P31A303-43 계획](plan/ai/S15P31A303-43-ai-setup.md), [결과](result/ai/S15P31A303-43-ai-setup.md).
- [S15P31A303-195 계획](plan/frontend/S15P31A303-195-home-screen.md), [결과](result/frontend/S15P31A303-195-home-screen.md).
- [S15P31A303-194 계획](plan/frontend/S15P31A303-194-evidence-viewer.md), [결과](result/frontend/S15P31A303-194-evidence-viewer.md).
- [S15P31A303-316 계획](plan/frontend/S15P31A303-316-api-contract-sync.md), [결과](result/frontend/S15P31A303-316-api-contract-sync.md).
