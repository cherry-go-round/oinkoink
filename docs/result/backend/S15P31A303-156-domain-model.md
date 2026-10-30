# S15P31A303-156 — 도메인별 계층 패키지 구성과 기존 코드 재배치

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-156
- 브랜치: `docs/S15P31A303-156-domain-model`
- 계획서: [구현 계획](../../plan/backend/S15P31A303-156-domain-model.md)
- 한 줄 요약: 업무별 네 계층을 만들고 판정 코드·설정·테스트를 이동했다. 기존 API·DB·엔진 계약과 실행 로직은 보존했다.

## 2. 구조

```text
com/oinkoink/
├── OinkoinkApplication.java
├── domain/
│   ├── member/              # 네 계층, 현재는 .gitkeep만 있음
│   ├── notice/              # 네 계층, 현재는 .gitkeep만 있음
│   ├── housingapplication/  # 네 계층, 현재는 .gitkeep만 있음
│   └── judgment/
│       ├── presentation/             # Controller
│       ├── application/              # 사용 사례·화면 결과 조립
│       │   └── dto/response/         # 사용 사례 결과
│       ├── domain/entity/            # 기존 판정 기록 Entity
│       └── infrastructure/
│           ├── client/dto/           # 클라이언트·요청 조립·외부 계약
│           ├── config/               # 판정 전용 설정
│           ├── persistence/          # 저장·조회·JSON 매핑·재사용 키
│           └── profile/              # 개발용 임시 파일 조회
└── global/                           # 실제 공통 코드만, 현재 Java 코드 없음
```

- [백엔드 AGENTS](../../../backend/AGENTS.md): DDD 적용 범위, 계층·의존 규칙과 config·util 등의 배치 기준.
- [도메인 README](../../../backend/src/main/java/com/oinkoink/domain/README.md): 업무별 책임, 주요 클래스와 구현/예정 상태, 후속 기능의 담당 위치.
- [판정 README](../../../backend/src/main/java/com/oinkoink/domain/judgment/README.md): 현재 클래스·패키지·설정의 실제 위치와 보존한 동작.
- 백엔드·global README도 새 구조를 가리키도록 갱신했다. 도메인별 AGENTS는 추가하지 않았다.

## 3. 코드

- 구현 59개와 테스트 8개, 총 67개 Java 파일을 이동했다. 메서드·필드·애너테이션·상수·문자열·SQL은 유지하고 package·import·완전한 클래스 참조만 바꿨다.
- Controller는 presentation, 판정 사용 사례와 화면 결과 조립은 application, 판정 기록 Entity는 내부 domain에 두었다.
- Python API 계약 DTO·직렬화·요청 조립·호출은 infrastructure/client, JPA·SQL·기록 JSON 변환·재사용 키는 infrastructure/persistence에 두었다.
- `DevProfileStore`는 infrastructure/profile로, `JudgmentClientConfig`와 `JudgmentClientProperties`는 global에서 판정 전용 infrastructure/config로 옮겼다. 설정 prefix·Bean 이름과 서울 기준 시계는 유지했다.
- package-private인 화면 조립 협력 클래스와 해당 테스트는 application의 같은 패키지에 유지했다.
- 신규 업무 모듈 세 곳의 네 계층에 `.gitkeep` 12개만 추가했다. 후보 클래스 목록은 README에 적었고 빈 Java 클래스는 만들지 않았다.
- 현재 JPA 매핑, application의 기존 응답 DTO 재사용 및 404 예외 애너테이션은 계획에서 확인받은 호환 범위로 유지했다. 순수 모델·영속 모델 이중화나 새 포트 계층은 도입하지 않았다.

## 4. 검증 결과

사용자의 후속 요청으로 [ADR 0001](../../../backend/docs/adr/0001-python-judgment-client.md)에 Python 판정 API를 구체 Client로 직접 호출하는 결정·대안·결합 비용·재검토 조건을 기록했다. ADR 목록에 작성 형식과 Michael Nygard·AWS 참고 자료를 두고, 백엔드 AGENTS에 작성·참조·상태·대체 이력 규칙을 추가했다. 백엔드 README와 전체 문서 색인에서 연결했다. 이 추가 작업은 문서만 변경하므로 Gradle 빌드는 다시 실행하지 않고 링크·공백을 확인한다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| `backend/`에서 `.\gradlew.bat build` | 성공, 1분 48초. Checkstyle main/test, assemble, 기존 테스트 포함 |
| `build/test-results/test/TEST-*.xml` 집계 | 12개 suite, 99개 테스트. 실패 0, 오류 0, 생략 0 |
| 비승격 `docker info` 및 승격 재확인 | 최초 named pipe 권한 오류. 승격 후 Docker 29.9.2 접근 성공, DB 통합 테스트 실제 실행 |
| 이전 Java 본문과 새 파일 대조 | 67개 모두 package·import·완전한 클래스 참조를 제외한 본문 일치. 필드·메서드·JSON·SQL 변경 없음 |
| 옛 Java 패키지 참조 검색 | 이전 service/controller/client/dto/entity/repository 및 global/config의 FQCN이 구현·테스트에 남지 않음 |
| 문서의 상대 링크 확인 | 수정한 AGENTS·README·계획서·결과 문서 링크 정상 |
| 빈 계층의 내용 확인 | 세 신규 모듈 × 네 계층에 `.gitkeep`만 있음 |
| `git diff --check` | 통과 |
| `git fetch origin`, `git merge-base --is-ancestor origin/develop HEAD` | 최종 확인한 기준 `30e5611` 포함, 종료 코드 0 |

- 실행하지 않은 검사: 별도 프런트엔드·Python 검사. 해당 코드와 계약은 변경하지 않았다.
- 새 동작을 추가하지 않아 구현을 복제하는 새 테스트는 만들지 않았다. 기존 HTTP·직렬화·요청 조립·화면 값·재사용 키·DB 기록 검증을 이동 후 그대로 실행했다.

## 5. 남은 것·위험

- 구현 범위의 미충족 완료 기준: 없음. 팀 공유와 사람의 MR 검토·머지는 아직 수행하지 않았다.
- `member`, `notice`, `housingapplication`은 구조만 있다. AI 스키마 조회 계층·인증·프로필·신청 관리 등의 기능이 구현됐다는 뜻은 아니다.
- 기존 `JudgmentTargetReader`·`DevProfileStore`는 임시 구현으로 유지했다. 후속 기능에서 각 모듈의 application 계약으로 교체할 위치를 README에 명시했다.
- 판정 입력 전체의 보존은 용어사전에서 필수 요건으로 요구하지 않지만, 현재 DB·기존 API 재사용 코드는 입력 JSON을 저장·조회한다. 이번 작업에서는 승인한 범위에 따라 그 저장 정책과 스키마를 바꾸지 않았다.
- 기존 JPA 매핑·응답 DTO·404 예외의 적용 예외는 AGENTS에 명시했다. 완전한 프레임워크 독립 도메인으로 전환한 것은 아니다.
- 검증 완료 시점 상태: 미커밋·미push·MR 미생성·미머지. Jira는 진행 중이며 완료로 바꾸지 않았다. Notion은 조회·수정하지 않았다.

## 6. 커밋 단위

- 메시지: `refactor: [S15P31A303-156] 도메인별 계층 패키지 정리`
- DDD 적용 범위·패키지 규칙과 기존 코드·테스트 이동, 책임 문서와 계획·결과를 포함한다.
- 사용자의 단위별 커밋 요청에 따라 아래 경로만 개별 add한다. push·MR은 별도 승인 대상이다.

### 개별 add 파일 목록 (153개 경로)

```text
backend/AGENTS.md
backend/README.md
backend/src/main/java/com/oinkoink/domain/housingapplication/application/.gitkeep
backend/src/main/java/com/oinkoink/domain/housingapplication/domain/.gitkeep
backend/src/main/java/com/oinkoink/domain/housingapplication/infrastructure/.gitkeep
backend/src/main/java/com/oinkoink/domain/housingapplication/presentation/.gitkeep
backend/src/main/java/com/oinkoink/domain/judgment/application/AskFieldLabeler.java
backend/src/main/java/com/oinkoink/domain/judgment/application/dto/response/ConditionLine.java
backend/src/main/java/com/oinkoink/domain/judgment/application/dto/response/JudgmentFailureReason.java
backend/src/main/java/com/oinkoink/domain/judgment/application/dto/response/JudgmentStatus.java
backend/src/main/java/com/oinkoink/domain/judgment/application/dto/response/NoticeJudgmentResponse.java
backend/src/main/java/com/oinkoink/domain/judgment/application/dto/response/NoticeJudgmentSummary.java
backend/src/main/java/com/oinkoink/domain/judgment/application/dto/response/TrackJudgment.java
backend/src/main/java/com/oinkoink/domain/judgment/application/dto/response/TrackView.java
backend/src/main/java/com/oinkoink/domain/judgment/application/JudgmentPhrases.java
backend/src/main/java/com/oinkoink/domain/judgment/application/NoticeJudgmentService.java
backend/src/main/java/com/oinkoink/domain/judgment/application/NoticeVersionNotFoundException.java
backend/src/main/java/com/oinkoink/domain/judgment/application/TrackJudgmentAssembler.java
backend/src/main/java/com/oinkoink/domain/judgment/client/JudgmentClient.java
backend/src/main/java/com/oinkoink/domain/judgment/client/JudgmentJsonMapper.java
backend/src/main/java/com/oinkoink/domain/judgment/client/JudgmentRequestFactory.java
backend/src/main/java/com/oinkoink/domain/judgment/client/JudgmentResult.java
backend/src/main/java/com/oinkoink/domain/judgment/client/NoticeAnswers.java
backend/src/main/java/com/oinkoink/domain/judgment/client/ProfileSnapshot.java
backend/src/main/java/com/oinkoink/domain/judgment/client/RequestFailureReason.java
backend/src/main/java/com/oinkoink/domain/judgment/controller/NoticeJudgmentController.java
backend/src/main/java/com/oinkoink/domain/judgment/domain/entity/AssessmentRecord.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/Applies.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/AskField.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/BaseDate.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/BatchItem.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/Condition.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/Display.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/DisplayPart.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/DocItem.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/Documents.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/History.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/Identification.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/Judged.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/JudgmentBatchRequest.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/JudgmentBatchResponse.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/JudgmentDetailRequest.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/JudgmentDetailResponse.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/Member.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/NoticeAskField.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/NoticeContext.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/NoticeResult.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/NoticeStatus.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/Person.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/PointItem.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/Points.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/Rank.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/response/ConditionLine.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/response/JudgmentFailureReason.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/response/JudgmentStatus.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/response/NoticeJudgmentResponse.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/response/NoticeJudgmentSummary.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/response/TrackJudgment.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/response/TrackView.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/ScopeUnit.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/ScopeUnitResult.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/Threshold.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/Track.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/TrackSummary.java
backend/src/main/java/com/oinkoink/domain/judgment/dto/UnitResult.java
backend/src/main/java/com/oinkoink/domain/judgment/entity/AssessmentRecord.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/Applies.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/AskField.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/BaseDate.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/BatchItem.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/Condition.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/Display.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/DisplayPart.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/DocItem.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/Documents.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/History.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/Identification.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/Judged.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/JudgmentBatchRequest.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/JudgmentBatchResponse.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/JudgmentDetailRequest.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/JudgmentDetailResponse.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/Member.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/NoticeAskField.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/NoticeContext.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/NoticeResult.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/NoticeStatus.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/Person.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/PointItem.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/Points.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/Rank.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/ScopeUnit.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/ScopeUnitResult.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/Threshold.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/Track.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/TrackSummary.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/UnitResult.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/JudgmentClient.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/JudgmentJsonMapper.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/JudgmentRequestFactory.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/JudgmentResult.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/NoticeAnswers.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/ProfileSnapshot.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/RequestFailureReason.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/config/JudgmentClientConfig.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/config/JudgmentClientProperties.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/persistence/AssessmentRecordMapper.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/persistence/AssessmentRecordRepository.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/persistence/JudgmentTargetReader.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/persistence/ReuseKeyCalculator.java
backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/profile/DevProfileStore.java
backend/src/main/java/com/oinkoink/domain/judgment/presentation/NoticeJudgmentController.java
backend/src/main/java/com/oinkoink/domain/judgment/README.md
backend/src/main/java/com/oinkoink/domain/judgment/repository/AssessmentRecordRepository.java
backend/src/main/java/com/oinkoink/domain/judgment/repository/JudgmentTargetReader.java
backend/src/main/java/com/oinkoink/domain/judgment/service/AskFieldLabeler.java
backend/src/main/java/com/oinkoink/domain/judgment/service/AssessmentRecordMapper.java
backend/src/main/java/com/oinkoink/domain/judgment/service/DevProfileStore.java
backend/src/main/java/com/oinkoink/domain/judgment/service/JudgmentPhrases.java
backend/src/main/java/com/oinkoink/domain/judgment/service/NoticeJudgmentService.java
backend/src/main/java/com/oinkoink/domain/judgment/service/NoticeVersionNotFoundException.java
backend/src/main/java/com/oinkoink/domain/judgment/service/ReuseKeyCalculator.java
backend/src/main/java/com/oinkoink/domain/judgment/service/TrackJudgmentAssembler.java
backend/src/main/java/com/oinkoink/domain/member/application/.gitkeep
backend/src/main/java/com/oinkoink/domain/member/domain/.gitkeep
backend/src/main/java/com/oinkoink/domain/member/infrastructure/.gitkeep
backend/src/main/java/com/oinkoink/domain/member/presentation/.gitkeep
backend/src/main/java/com/oinkoink/domain/notice/application/.gitkeep
backend/src/main/java/com/oinkoink/domain/notice/domain/.gitkeep
backend/src/main/java/com/oinkoink/domain/notice/infrastructure/.gitkeep
backend/src/main/java/com/oinkoink/domain/notice/presentation/.gitkeep
backend/src/main/java/com/oinkoink/domain/README.md
backend/src/main/java/com/oinkoink/global/config/JudgmentClientConfig.java
backend/src/main/java/com/oinkoink/global/config/JudgmentClientProperties.java
backend/src/main/java/com/oinkoink/global/README.md
backend/src/test/java/com/oinkoink/domain/judgment/application/NoticeJudgmentRecordTest.java
backend/src/test/java/com/oinkoink/domain/judgment/application/NoticeJudgmentServiceTest.java
backend/src/test/java/com/oinkoink/domain/judgment/application/TrackJudgmentAssemblerTest.java
backend/src/test/java/com/oinkoink/domain/judgment/client/JudgmentClientTest.java
backend/src/test/java/com/oinkoink/domain/judgment/client/JudgmentRequestFactoryTest.java
backend/src/test/java/com/oinkoink/domain/judgment/controller/NoticeJudgmentControllerTest.java
backend/src/test/java/com/oinkoink/domain/judgment/dto/JudgmentDtoTest.java
backend/src/test/java/com/oinkoink/domain/judgment/infrastructure/client/dto/JudgmentDtoTest.java
backend/src/test/java/com/oinkoink/domain/judgment/infrastructure/client/JudgmentClientTest.java
backend/src/test/java/com/oinkoink/domain/judgment/infrastructure/client/JudgmentRequestFactoryTest.java
backend/src/test/java/com/oinkoink/domain/judgment/infrastructure/persistence/ReuseKeyCalculatorTest.java
backend/src/test/java/com/oinkoink/domain/judgment/presentation/NoticeJudgmentControllerTest.java
backend/src/test/java/com/oinkoink/domain/judgment/service/NoticeJudgmentRecordTest.java
backend/src/test/java/com/oinkoink/domain/judgment/service/NoticeJudgmentServiceTest.java
backend/src/test/java/com/oinkoink/domain/judgment/service/ReuseKeyCalculatorTest.java
backend/src/test/java/com/oinkoink/domain/judgment/service/TrackJudgmentAssemblerTest.java
docs/plan/backend/S15P31A303-156-domain-model.md
docs/result/backend/S15P31A303-156-domain-model.md
```

### ADR 도입 커밋

- 메시지: `docs: [S15P31A303-156] 판정 Client ADR과 운영 규칙 추가`
- ADR·작성 형식·참조 규칙, 문서 색인과 계획·결과의 ADR 항목만 포함한다.
- AGENTS·백엔드 README·계획·결과는 첫 커밋 이후 ADR 관련 부분만 추가한다.

### 개별 add 파일 목록 (7개 경로)

```text
backend/AGENTS.md
backend/README.md
backend/docs/adr/0001-python-judgment-client.md
backend/docs/adr/README.md
docs/README.md
docs/plan/backend/S15P31A303-156-domain-model.md
docs/result/backend/S15P31A303-156-domain-model.md
```
