# 백엔드 아키텍처 결정 기록

ADR(Architecture Decision Record)은 중요한 설계 선택의 배경·결정·결과를 기록한다. 현재 코드의 전체 명세나 작업 일지를 대신하지 않는다. 작성·참조 규칙은 [백엔드 AGENTS](../../AGENTS.md#adr-작성과-참조)를 따른다.

| 번호 | 결정 | 상태 | 날짜 |
| --- | --- | --- | --- |
| [0001](0001-python-judgment-client.md) | Python 판정 API에 구체 Client 직접 사용 | Accepted | 2026-10-30 |
| [0002](0002-common-api-response-and-errors.md) | 공개 API 성공 응답을 Controller에서 명시적으로 래핑 | Accepted | 2026-10-31 |
| [0003](0003-string-error-identifiers.md) | 오류 식별자는 문자열로 유지하고 별도 숫자 코드를 추가하지 않음 | Accepted | 2026-10-31 |
| [0004](0004-jspecify-nullness-checking.md) | 표시한 패키지의 JSpecify 계약을 NullAway로 검사 | Accepted | 2026-10-31 |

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
