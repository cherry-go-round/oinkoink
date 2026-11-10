# S15P31A303-610 — 업무 모듈 기준·절차와 preparation 합치기 결정(MR 1)

## 1. 머리말

- 티켓: [S15P31A303-610](https://ssafy.atlassian.net/browse/S15P31A303-610)
- 브랜치: `refactor/S15P31A303-610-module-rules`(`origin/develop` 7c1498b0 기준)
- 계획서: [S15P31A303-610-application-aggregate.md](../../plan/backend/S15P31A303-610-application-aggregate.md). 세 MR을 덮는 계획서이고 이 문서는 MR 1의 결과다.
- 한 줄 요약: 업무 모듈을 만드는 기준(자기 애그리거트가 있어야 하고, 애그리거트 하나는 한 모듈에, 같은 업무 개념은 한 모듈에)과 결정 절차를 `backend/AGENTS.md`에 두고, preparation을 housingapplication에 합친다는 결정을 ADR 0024로 남겼다. 문서 전용 MR이다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `backend/AGENTS.md` | "의존과 계약" 끝에 "업무 모듈 추가" 절. 모듈 순서 문장이 그 절을 가리킨다 |
| `backend/docs/adr/0024-merge-preparation-into-housingapplication.md` | 새 ADR |
| `backend/docs/adr/README.md` | 목록에 0024 |
| `backend/src/main/java/com/oinkoink/domain/README.md` | "기능명으로 독립 모듈을 만들지 않는다"를 AGENTS 링크로 바꿈. preparation 트리 설명과 문단에 합칠 예정·ADR 0024 |
| `docs/plan/backend/S15P31A303-610-application-aggregate.md` | 계획서 |

Java 코드·빌드 설정·테스트는 바뀌지 않았다.

## 3. 코드(문서 구성과 이유)

### AGENTS "업무 모듈 추가"

- 기준 세 줄은 계획서 결정 1 그대로다. 첫 줄(자기 애그리거트가 하나 이상)로 조회·화면만 있는 모듈을 막고, 셋째 줄(같은 업무 개념의 애그리거트는 한 모듈에)로 애그리거트가 따로 있다는 것만으로 모듈을 나누는 경우를 막는다. 635 이전의 preparation(직접 추가 할 일이라는 별도 애그리거트가 있었음)이 셋째 줄에 걸리는 경우다.
- 애그리거트 = 모듈(일대일)은 적지 않았다. 지금도 housingapplication과 notification이 애그리거트를 둘씩 가진다.
- 위치는 "의존과 계약"의 끝이다. 모듈 순서 목록 바로 아래에 두면 그 뒤의 일반 규칙까지 새 절에 묶여 읽힌다.
- 모듈 순서 문장의 "새 모듈은 이 순서와 테스트의 목록에 먼저 넣는다"는 한 줄만 더하면 통과하던 절차라 새 절을 가리키도록 바꿨다.

### ADR 0024

- 근거는 635 이후의 코드 사실(preparation이 저장하는 것은 신청 기록의 자식인 서류 체크뿐, 나머지는 조회, 다른 모듈의 참조 0건)과 AGENTS 기준, 외부 자료(Evans, Vernon)다. 기존 ADR은 근거로 쓰지 않았다.
- 버린 대안(조회만 맡기는 preparation, 저장 전 검사만 루트를 거치기)과 옮길 파일 수가 기준이 아니라는 판단을 적었다.

### 하지 않은 것(계획 변경)

처음 계획에 있던 "모듈마다 근거 ADR이 있는지 `DependencyRulesTest`로 검사"와 "기존 모듈 여섯 개의 소급 ADR"은 2026-11-10 사용자 결정으로 뺐다. 모듈 설명은 도메인 README에 있고, 문서의 존재를 테스트가 검사하는 방식은 쓰지 않는다. 한때 작성했던 검사 코드와 ADR 초안은 커밋하지 않고 지웠다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 새·바뀐 상대 링크의 대상 파일 존재 확인(README → AGENTS·ADR 0024, ADR 0024 → AGENTS·ADR 0010, 계획서 → ADR 0024, 결과 문서 → 계획서) | 모두 있음. AGENTS의 `#업무-모듈-추가` 앵커 대상 제목(78행) 있음 |
| `git diff`·`git status` 검토 | 의도한 문서 파일만 바뀜 |

- 생략·실행 불가 항목과 이유: 문서 전용 MR이라 `./gradlew build`·OpenAPI 비교를 하지 않았다(티켓 작업 절차 5-4). Java·빌드 설정·테스트 변경이 없다.
- 참고(이번 MR 결과와 무관): 계획 변경 전 같은 작업 트리에서 검사 코드를 넣은 상태로 `./gradlew build`를 돌려 성공했지만, 그 코드는 뺐으므로 이 MR의 검증으로 세지 않는다.
- 최신 기준 브랜치 반영 여부: `origin/develop` 7c1498b0(635 머지 이후) 위에서 작업했다. 그 뒤 `origin/develop`이 92ae024d로 바뀌었지만 이 MR의 파일(AGENTS, ADR, 도메인 README)과 preparation은 건드리지 않았다. 커밋 뒤 rebase한다.

## 5. 남은 것·위험

- 미충족 완료 기준(610 전체, 이번 MR 밖): preparation 합치기 → MR 2. 루트 모델·서비스 정리·단위 테스트·`애그리거트구조.mmd` → MR 3. OpenAPI·JSON 변화 없음 확인 → MR 2·3.
- 위험: ADR 0024는 Accepted지만 이행은 MR 2다. 그 사이 코드는 결정과 다른 위치에 있다.
- 전달 상태: 미커밋·미push. 커밋 승인 뒤 커밋하고, push·MR은 별도 승인을 받는다. 머지는 사람이 한다.
