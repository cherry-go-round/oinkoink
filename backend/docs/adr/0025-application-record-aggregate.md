# ADR 0025: 신청 기록 애그리거트의 경계와 루트

- 상태: Accepted
- 날짜: 2026-11-10
- 관련 티켓: S15P31A303-610
- 대체 관계: 없음. [ADR 0024](0024-merge-preparation-into-housingapplication.md)(preparation 합치기)의 다음 단계다

## 배경

신청 기록은 [애그리거트 구조](../애그리거트구조.mmd)와 도메인 README에 애그리거트 루트로 적혀 있었지만, 코드에는 루트 클래스가 없었다. 조회·저장 계약 안의 값 record(`StoredRecord`, `RecordSummary`, `RecordDetail`)만 있었고, 규칙은 서비스마다 따로 있었다.

코드와 스키마에서 확인한 사실(S15P31A303-610 계획서 "현황"):

- `HousingApplicationRecordService`에 직접 입력 공고 정리·검증, 기록 종류 검사, 삭제 조건이 있었다. `HousingApplicationStatusService`에 상태 전이 판단(`resolveTarget`)과 "종료 기록은 제출을 바꿀 수 없다"가 있었다. `DocumentCheckService`에 같은 "종료 기록 금지"와 "제출한 단계 금지"가 따로 있었다.
- 자식 표 `document_submission_fact`, `confirmation_preference`, `preparation_item`(DOCUMENT·PROCEDURE)은 모두 신청 FK가 필수이고 기록을 지우면 DB CASCADE로 지워진다. 트리거는 제출한 단계의 서류 체크 값을 바꾸지 못하게 한다.
- `confirmation_preference`(상태 확인 건 숨김)는 기록 상태와 엮인 규칙이 없다. 종료 기록도 숨길 수 있다.
- PROCEDURE 행을 쓰는 코드는 없다.

판단에 쓴 외부 자료: Evans의 *Domain-Driven Design Reference*는 루트가 경계 안의 불변식을 지키고 밖에서는 루트만 참조한다고 설명한다. Vernon의 *Effective Aggregate Design*은 진짜 불변식만 경계에 넣어 애그리거트를 작게 두라고 한다.

## 결정

- 루트: `housingapplication/domain/HousingApplicationRecord`. 기록 종류(공고 연결·직접 입력), 진행 상태, 종료 여부·사유, 제출한 단계를 갖고 아래를 판단한다. 저장은 하지 않는다.
  - 상태 변경(B4): `changeStatus`(공고 절차에 있는 상태만), `close`(사유 필수), `closeAsContracted`(`CONTRACTED`에서만). 결과는 `StatusChange`이고 바뀐 값이 없으면 저장하지 않는다.
  - 종료 기록은 제출 기록(B5·B6)과 서류 체크를 바꿀 수 없다(`verifyOpen`). 제출한 단계의 서류 체크는 바꿀 수 없다(`verifyStageNotSubmitted`).
  - 진행 중 기록은 지울 수 없다(`verifyDeletable`). 칸별 답 수정은 공고 연결 기록만(`linkedNoticeId`), 공고명 수정은 직접 입력 기록만(`verifyManual`).
- 값 객체 `ManualNotice`: 직접 입력 공고의 정리·검증(공고명 공백, 빈 공급기관·링크는 null, http·https 링크).
- 자식: 제출 기록(`document_submission_fact`), 서류 체크(`preparation_item` DOCUMENT), 절차 체크(PROCEDURE, 저장 코드가 없어 클래스는 만들지 않음).
- 경계 밖: 상태 확인 설정(`confirmation_preference`). 기록과 수명만 묶인 설정이라 지금 코드(`StatusConfirmationService` → `ConfirmationPreferenceRepository`)를 둔다. 삭제는 DB CASCADE다.
- 부분 로딩: 루트는 기록 행과 제출한 단계(최대 4건)만 읽는다(`ApplicationRecordWriter.findRecord`). 서류 체크 행은 많을 수 있어 싣지 않는다. 루트가 저장해도 되는지만 판단하고, 한 요건·대상자의 현재 항목 하나와 재분석 재연결은 저장 SQL과 부분 유일 인덱스가 지킨다.
- 루트가 던지는 예외(`ApplicationClosedException`, `StatusNotInFlowException`, `ApplicationNotClosedException`, `DocumentStageSubmittedException`)는 `domain` 패키지에 둔다. 이름·HTTP 응답은 그대로다.

## 검토한 대안과 이유

- `confirmation_preference`를 자식으로 싣기: 루트에 숨김 메서드와 로딩이 더해지지만 루트가 지킬 규칙이 없다.
- 서류 체크 행까지 루트에 싣기: 한 기록의 서류 체크는 판본·단계·대상자마다 쌓여 많을 수 있고, 지킬 규칙(현재 항목 하나)은 DB가 원자적으로 지키고 있다.
- 루트는 판단 결과만 돌려주고 서비스가 예외를 던지기: 같은 분기를 두 곳에 두게 된다.
- 칸별 답(`ApplicationAnswers`)과 그 비교를 루트로 옮기기: 칸별 답은 DB JSON과 같은 모양의 application 타입이라 domain에 Jackson 애너테이션이 들어온다. 비교는 공고 현재 버전으로 답을 다시 정하는 일(`resolveAnswers`, notice를 읽음)과 함께 서비스에 둔다.

## 결과

- 신청 기록의 규칙이 루트 한 곳에 모였고 DB 없이 단위 테스트할 수 있다.
- 서비스는 조회 → 루트 호출 → 저장의 순서만 남는다. 다만 요청 모양 검사(진행 상태 요청에 사유를 보냈는지)와 칸별 답 비교는 서비스에 남는다.
- 상태 변경·서류 체크 저장이 `ApplicationRecordQueryRepository` 대신 `ApplicationRecordWriter.findRecord`로 기록을 읽는다. 진행 상태 요청이면 공고 절차를 정하려 공고를 한 번 더 읽는 것은 전과 같다.
- 루트가 던지는 예외의 메시지(로그용)에 경로 값 대신 기록 id 숫자를 쓴다. 앞에 0이 붙은 경로 값(`007`)이면 메시지가 `7`이 된다. HTTP 응답은 그대로다.

## 재검토 조건

- 상태 확인 설정에 기록 상태와 엮인 규칙이 생길 때(자식으로 옮긴다).
- 절차 체크(PROCEDURE) 저장 기능을 만들 때.
- 서류 체크에 행 하나로 지킬 수 없는 규칙(예: 한 단계의 체크 수 제한)이 생길 때.

## 참고 자료

- [Eric Evans — Domain-Driven Design Reference](https://www.domainlanguage.com/ddd/reference/) "Aggregates"
- [Vaughn Vernon — Effective Aggregate Design](https://www.dddcommunity.org/library/vernon_2011/)
