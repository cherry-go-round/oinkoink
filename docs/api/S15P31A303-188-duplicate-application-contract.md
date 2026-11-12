# 188 중복신청 공통 application 계약

- 티켓: [S15P31A303-188](https://ssafy.atlassian.net/browse/S15P31A303-188)
- 구현: `RestrictionMatchService` (`housingapplication.application`)
- 근거: [DUP 기획 사본](https://docs.google.com/document/d/1gDzTocRnnS99YOHeQZgG-ii7fSPVU6SyoiqnDKb3msQ/edit) DUP-01~05, [FE-BE API 명세](notice-analysis-api.md) B1~B6·신청 관리 코드.

## 호출

```java
// 376: 본인 카드들에 표시할 공통 안내 재료
service.findForRecords(memberId, Set.of(applicationId1, applicationId2));
// 377: 새로 열어 본 공고와 본인 기록들을 대조
service.findForNotice(memberId, Set.of(applicationId1, applicationId2), targetNoticeId);
```

두 메서드 모두 `List<RestrictionMatch>`를 반환한다. HTTP 엔드포인트가 아니다. 없는 ID·다른 회원·직접 입력·종료·삭제 기록은 제외한다. 신규 공고 조회에서는 같은 공고의 기록을 제외한다. 신규 공고 상품을 확인하지 못하면 빈 목록이다. 조회 오류는 예외로 전달하며 HTTP 소비자가 실패 정책을 적용한다.

| 결과 | 의미 |
| --- | --- |
| `applicationId` | 안내의 근거가 된 본인 신청 기록 |
| `sourceVersionId`, `ruleRevision` | 대조한 기존 공고의 현재 버전 외부 ID·공개 추출 차수 |
| `restrictionId` | AI 추출 `duplicate_restriction_id` 외부 ID |
| `productKeys` | 실제 비교 범위. 원문 상품 열거를 우선하고 없으면 기존 공고의 상품 키 |
| `guidance.restrictionCode` | `DOC_SUBMITTED` 또는 `RESERVE_HOLD` |
| `guidance.label` | `CURRENT_RESTRICTION`(지금 신청 불가), `FUTURE_IMPACT`(앞으로 영향), `STATUS_CHECK`(상태 확인) |
| `guidance.wording` | 문형 코드. 문장은 FE가 만든다([ADR 0013](../../backend/docs/adr/0013-multiple-application-wording-owner.md)) |
| `guidance.releaseEvent`, `guidance.releaseDate` | 해제 기준과 확정 날짜. 미정·개별 안내면 날짜는 null |
| `guidance.regionCheckRequired` | 지역 범위가 있어 적용 지역 확인이 필요함 |
| `guidance.sourceNoticeName` | 기존 공고의 짧은 이름 |
| `guidance.sourceNoticeId` | 근거가 있는 기존 공고의 서비스 ID |
| `guidance.evidenceClauseIds` | 해당 버전·차수의 외부 원문 조항 ID. 신규 공고 조항으로 바꾸지 않는다 |

빈 목록은 제한 없음이나 신청 가능 판정이 아니다. 조항 없음·확인 실패·정보 부족도 안내가 없을 수 있다. 종합 자격 결과, 신청 버튼, 실제 기관 신청에는 영향을 주지 않는다. 결과는 저장하지 않는다.

## 대조 규칙

- 서류제출 대상은 제출 사실 전 `FUTURE_IMPACT`, `REVIEW` 단계 실제 제출 사실이 있으면 `CURRENT_RESTRICTION`이다. 제출일이 null이어도 유효하고 `APPLY`나 준비 체크만으로 심사 서류 제출을 확정하지 않는다.
- `DOCS_AT_APPLY`가 명시된 공고만 신청 완료부터 제한을 켠다. `WIN_FIRST`·미확인은 이 예외를 적용하지 않는다.
- 예비·당첨은 제출 사실 없이 `RESERVE_HOLD`를 켠다. 이때 이전 `DOC_SUBMITTED` 안내와 중복하지 않는다. `CONTRACTED`는 종료 목록 이동 전에도 두 안내를 끈다.
- 상태 모름은 조건부 문형과 `STATUS_CHECK`다. 검증 통과·근거 조항이 있는 제한만 사용하며 원문 충돌은 가능성 표현으로만 안내한다.
- `DOC_SUBMITTED`의 `release_events`에 `DOC_SUBMIT_END`가 있으면 해당 공고의 서류제출 일정 종료일을 기준으로 한다. 종료일이 미정·개별 안내면 발표일로 대체하지 않는다. 이 사건이 없으면 기존 발표일 기준을 사용한다.
- 제한 조항에 `region_scope`가 있으면 지역을 비교하지 않고 적용 지역 확인(`regionCheckRequired`)을 요청하는 가능성 문형을 사용한다. 제출 전은 `FUTURE_IMPACT`, 제출 후·예비·당첨의 현재 제한은 `STATUS_CHECK`다. 원문 충돌만 있는 경우에는 기존 상태별 라벨을 유지한다. 지역 범위가 확인되지 않았다는 이유로 다른 제한 유형이나 상품까지 확대하지 않는다.
- `sourceNoticeName`은 현재 공개 공고의 지역과 공급유형명으로 조합한다. 한 지역으로 확정되지 않거나 유형을 확인할 수 없으면 원문 공고명을 사용한다.
- KST 기준 발표일 또는 예비 유지기간 종료일의 다음 날부터 상태 등록 문형으로 전환한다. 날짜가 지났다는 이유로 지위·상태를 변경하지 않는다.
- 현재 공고 버전과 공개 차수의 일정을 읽는다. 적용 신청 구분 또는 공통 일정만 사용하며 미정·개별 안내·여러 날짜가 섞인 일정은 하나를 고르지 않는다.
- 예비 유지기간은 제한 조항이 참조한 `waitlist_selection_method_id`의 `waitlist_validity`로 계산한다. 60/90일은 일수, 6개월은 달력 월이다. 기간·시작점이 불명확하거나 원문이 충돌하면 만료일을 생성하지 않는다.

## 후속 API 경계와 한계

- 376이 `MultipleApplicationGuidanceService`로 B1 `multipleApplicationNotice`와 B15를 조립하고, 실패 시 B1 카드를 유지한다.
- 377이 현재 제한 우선 정렬·전체 건수·목록 응답을 정한다. 근거 조회 A8에 중복 제한 대상이 없으므로 HTTP 근거 접근 계약도 후속에서 정리한다.
- B2/B3의 응답 필드, 프런트엔드 및 Python 판정 응답을 변경하지 않는다. 짧은 공고명은 188에서 생성한다. 화면 문장과 삭제 해제 문구는 FE(333)가 다룬다.
- `schedule_pattern`이 비어 있으면 `UNKNOWN`으로 취급한다. 현재 추출 코드가 이 값을 채우지 않는 문제가 있어 실제 `DOCS_AT_APPLY` 예외의 적용에는 데이터 보완이 필요하다. 화면의 `STANDARD_NO_DOC_TARGET`으로 대체하지 않는다.
- 기획 사본에는 Python 책임이라는 이전 표기가 남아 있으나 현재 BE 188 티켓에 따라 Java 공통 규칙으로 구현했다. 별도 Python 중복 API는 추가하지 않았다.
- 186의 실제 상태 변경·제출/취소 HTTP 흐름, 운영 데이터와 화면 연결은 이번 코어 테스트로 검증한 것이 아니다.
