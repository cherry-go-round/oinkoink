# 백엔드 아키텍처 결정 기록

ADR(Architecture Decision Record)은 중요한 설계 선택의 배경·결정·결과를 기록한다. 현재 코드의 전체 명세나 작업 일지를 대신하지 않는다. [백엔드 AGENTS](../../AGENTS.md#adr-작성과-참조)의 적용 조건에 따라 아래 운영 규칙을 따른다.

| 번호 | 결정 | 상태 | 날짜 |
| --- | --- | --- | --- |
| [0001](0001-python-judgment-client.md) | Python 판정 API에 구체 Client 직접 사용 | Accepted | 2026-10-30 |
| [0002](0002-common-api-response-and-errors.md) | 공개 API 성공 응답을 Controller에서 명시적으로 래핑 | Accepted | 2026-10-31 |
| [0003](0003-string-error-identifiers.md) | 오류 식별자는 문자열로 유지하고 별도 숫자 코드를 추가하지 않음 | Accepted | 2026-10-31 |
| [0004](0004-jspecify-nullness-checking.md) | 표시한 패키지의 JSpecify 계약을 NullAway로 검사 | Accepted | 2026-10-31 |
| [0005](0005-jwt-auth-and-refresh-token-storage.md) | JWT Access 토큰 + DB 저장 불투명 Refresh 토큰(기기별) | Accepted | 2026-11-01 |
| [0006](0006-region-reference-and-link-storage.md) | 공통 지역 사전·모집단위 연결을 적재 트랜잭션에서 유지 | Accepted | 2026-11-02 |
| [0007](0007-region-code-api-contract.md) | 홈 지역 필터는 공식 지역 코드로 전달 | Accepted | 2026-11-03 |
| [0008](0008-application-status-and-completion.md) | 신청 진행 상태와 기록 완료의 분리 | Accepted | 2026-11-04 |
| [0009](0009-member-profile-column-storage.md) | 회원 프로필을 카탈로그 항목별 칼럼으로 저장 | Accepted | 2026-11-04 |

| [0010](0010-custom-task-ownership.md) | 직접 추가 할 일의 회원 소유권 | Deprecated | 2026-11-05 |
| [0011](0011-java-time-default-zone-check.md) | 시간대 없는 now()를 Error Prone으로 main·test에서 막음 | Accepted | 2026-11-05 |
| [0012](0012-household-member-rows-from-onboarding-counts.md) | 세대원 행을 온보딩 관계별 인원으로 서버가 만든다 | Accepted | 2026-11-05 |
| [0013](0013-multiple-application-wording-owner.md) | 중복신청 안내 문장은 FE가 문형 코드와 값으로 만듦 | Accepted | 2026-11-05 |
| [0014](0014-request-dto-in-presentation.md) | 요청 DTO는 presentation에 두고 서비스에 넘기지 않는다 | Accepted | 2026-11-06 |
| [0015](0015-query-repository-with-jdbc.md) | DB 읽기 전용 조회는 JdbcClient 기반 QueryRepository로 두고 interface로 제공한다 | Accepted | 2026-11-06 |
| [0016](0016-response-dto-in-application.md) | 응답 타입은 application에만 두고 presentation에 따로 두지 않는다 | Accepted | 2026-11-06 |
| [0017](0017-notice-module-order-violations.md) | 앞 순서 모듈이 뒤 모듈의 정보를 쓸 때는 Port로 받고, 뒤 모듈의 기능은 그 모듈로 옮긴다 | Accepted | 2026-11-09 |
| [0018](0018-push-delivery-provider.md) | 푸시 발송 경로 | Accepted | 2026-11-09 |
| [0019](0019-scheduled-push-delivery.md) | PostgreSQL 발송 기록과 스케줄러로 푸시 발송 | Accepted | 2026-11-09 |
| [0020](0020-member-profile-fact-history.md) | 프로필 시점별 값을 이력 표에 두고 판정 요청 fact_history로 보낸다 | Accepted | 2026-11-09 |
| [0021](0021-house-like-and-saved-house-storage.md) | 찜과 저장한 주택을 한 표에 두고 주택을 natural_key로 가리킨다 | Accepted | 2026-11-09 |
| [0022](0022-push-retry-and-retention.md) | 푸시 결과 불명 시 재시도와 이력 보관 | Accepted | 2026-11-10 |
| [0023](0023-b14-future-reserve-impact.md) | B14 예비 지위의 조건부 미래 영향과 근거를 구분한다 | Accepted | 2026-11-10 |
| [0024](0024-merge-preparation-into-housingapplication.md) | preparation 모듈을 housingapplication에 합친다 | Accepted | 2026-11-10 |
| [0025](0025-application-record-aggregate.md) | 신청 기록 애그리거트의 경계와 루트 | Accepted | 2026-11-10 |
| [0026](0026-direct-check-confirmation-storage.md) | 직접 확인 「해당 없음」 체크를 새 표에 두고 공고 버전·규칙 id로 가리킨다 | Accepted | 2026-11-11 |
| [0027](0027-area-packages-in-modules.md) | 모듈 안에 영역 패키지를 두고 영역마다 계층을 둔다 | Accepted | 2026-11-12 |
| [0028](0028-profile-root-single-save.md) | 프로필 쓰기는 루트 Profile과 저장 진입점 하나를 거친다 | Accepted | 2026-11-12 |
| [0029](0029-notice-bookmark-aggregate.md) | 공고 북마크를 독립 애그리거트로 둔다 | Accepted | 2026-11-12 |
| [0030](0030-aggregate-aware-subpackages.md) | 애그리거트 핵심을 함께 두고 계층 안의 주변 기능을 묶는다 | Accepted | 2026-11-12 |

## 운영 규칙

- 대안을 비교해 중요한 설계 선택을 하거나 기존 결정을 바꾸면 `NNNN-영문-설명.md`에 한 결정씩 기록하고 목록을 갱신한다. 단순 파일 이동·클래스 목록·진행 상황은 README나 계획·결과 문서에 둔다.
- 상태·날짜·관련 티켓, 배경·결정·대안과 이유·결과·재검토 조건을 적는다. 단점과 수용한 비용도 기록한다. 형식과 참고 자료는 아래 항목을 따른다.
- 미확정 결정은 `Proposed`, 사용자에게 확인받은 결정은 `Accepted`로 기록한다. 거절은 `Rejected`, 후속 결정으로 대체되면 `Superseded`, 대안 없이 폐기되면 `Deprecated`로 표시한다. 문서 작성 자체를 결정 승인으로 간주하지 않는다.
- 확정된 결정의 의미를 바꿀 때는 새 ADR을 작성한다. 이전 기록은 보존하고 상태·대체 링크를 갱신한다. 오탈자·깨진 링크 수정은 같은 문서에서 할 수 있다.
- AGENTS에는 적용·참조 규칙을, ADR에는 선택의 배경과 근거를 둔다. 적용할 기록의 현재 상태와 대체 관계를 확인하고 `Proposed`를 확정 규칙으로 적용하지 않는다.

## 작성 형식

`NNNN-영문-설명.md`에 아래 항목을 작성한다. 번호는 순서대로 부여하고 재사용하지 않는다.

```markdown
# ADR NNNN: 결정 제목

- 상태: Proposed
- 날짜: YYYY-MM-DD
- 관련 티켓: 티켓 링크
- 대체 관계: 없음 또는 이전/후속 ADR 링크

## 배경

선택이 필요한 상황과 제약을 적는다.

## 결정

적용 범위와 선택한 방식을 적는다.

## 검토한 대안과 이유

실제로 검토한 대안과 선택 이유를 적는다.

## 결과

이점과 함께 결합·운영·유지보수 비용도 적는다.

## 재검토 조건

어떤 상황이 생기면 이 결정을 다시 검토할지 적는다.

## 참고 자료

판단에 사용한 자료를 연결한다. 없으면 이 항목은 생략한다.
```

## 형식과 운영의 근거

- [Michael Nygard — Documenting Architecture Decisions](https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions): 짧은 결정 단위의 기록, 배경·상태·결정·결과, 순차 번호와 대체 이력 보존을 참고했다.
- [AWS — Architectural decision record process](https://docs.aws.amazon.com/prescriptive-guidance/latest/architectural-decision-records/adr-process.html): 구조·의존·계약에 영향을 주는 선택의 기록과 결정 상태 관리를 참고했다.
- [AWS — Best practices](https://docs.aws.amazon.com/prescriptive-guidance/latest/architectural-decision-records/best-practices.html): 저장소에 기록을 모으고 문서 진입점에서 연결하는 방식을 참고했다.

경로·번호 자릿수·세부 항목은 이 저장소의 운영 규칙이다. 위 자료의 별도 회의·승인 절차를 추가 도입하지 않으며 기존 저장소 승인 절차를 따른다.
