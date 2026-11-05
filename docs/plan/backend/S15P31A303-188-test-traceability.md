# 188 테스트와 명세 대응

- 기준: [188 Jira](https://ssafy.atlassian.net/browse/S15P31A303-188), [DUP 기획 사본](https://docs.google.com/document/d/1gDzTocRnnS99YOHeQZgG-ii7fSPVU6SyoiqnDKb3msQ/edit) DUP-01~05, [FE-BE API 명세](../../api/notice-analysis-api.md) B1~B6, [추출 스키마](../../../ai/src/oinkoink_ai/schema/codes.py) `PeriodUnit`.
- 기획 사본의 Notion 최종 수정 표시는 10/28이며 원본 접근 권한은 확인하지 못했다. 최신 Jira와 불일치하는 내용은 아래에 별도로 둔다.

| 명세 | 테스트 | 기대 결과 |
| --- | --- | --- |
| DUP-04 상태·제출·제한 코드, 결정 77 | `MultipleApplicationSpecificationTest` S01 | 신청·제출 대상·예비·당첨·계약·모름 및 두 코드의 조합. 원문에 없는 다른 세 코드는 안내하지 않음 |
| DUP-01·04 직접 입력·종료·검증 실패·근거 없음 | S02, I03·I04·I09·I15·I16 | 상태와 무관하게 제외. 타 회원·삭제·미공개·추출 실패도 제외 |
| DUP-04 발표·유지기간 경과 | S03·S04·S07, I05·I13·I14 | 전날·당일 유지, 다음 날 확인 요청. 미정·개별 안내·근거 불명확이면 날짜 추정 금지. 날짜 정정 반영 |
| DUP-01 동일 유형 비교 | S06, I15·I17 | 명시 상품 목록 우선, 없을 때만 기관을 포함한 상품 키 일치 |
| DUP-02·04 충돌·상태 모름 | S05, I09 | 조건부 문형·상태별 라벨과 기존 공고 근거 유지 |
| B5·B6 실제 제출 사실 | I01·I02 | REVIEW 사실 전/후/취소 재조회. 제출일 null 및 다른 단계와 구별 |
| 정정공고·공개 차수 | I06·I07 | 경쟁하는 구·현·미공개 조항과 정정 버전을 만들어 현재 공개된 원문만 선택 |
| DUP-01 기록별 대조·신청 구분 미선택 | I10·I12 | 다건 근거·날짜·제출 상태 격리. 신청 구분이 없어도 공통 일정으로 대조 |
| 조회 시 계산·저장 금지 | I11 | 신청·제출·회원·판정 기록 조회 전후 비교 |
| AI 적재 근거와 377 계약 | `readsAiEvidenceLinksInsteadOfPayload` | payload에 근거 없이 `evidence_link`와 `source_evidence`의 외부 조항 ID를 읽음. `source_duplicate_restriction_id` 유지 |

## 확정하지 않은 범위

- 정정 후 기존 상태가 새 절차에 없는 경우의 중복 안내 규칙은 명시되지 않았다. 상태를 자동 변경하지 않는 규칙과 별개로, 어떤 안내를 내는지는 추측해 테스트하지 않는다.
- 188에는 HTTP 화면 응답이 없다. 카드 문구 조립, 공고 상세 정렬·건수, 근거 보기 HTTP 및 상태 변경 API는 376·377·186에서 별도 테스트한다.
- 기획 사본에는 Python 대조 표기가 있으나 현재 Jira 188은 BE 공통 계약으로 분리되어 있다. 이미 승인된 Java 코어 방향은 유지하되 Python API 구현을 임의로 가정하지 않는다.
- `DOCS_AT_APPLY`는 명세상 예외지만 추출 코드가 `schedule_pattern`을 현재 채우지 않는다. 명시된 데이터로 양성 테스트하고 실제 데이터의 미확인 범위는 별도로 남긴다.
- 188 이슈는 공고 짧은 이름과 서류 마감일을 문형 재료로 명시한다. 현재 공개 결과에는 서류 마감일이 없고 화면별 문형 배치는 376과 경계가 겹친다. 정확한 공통 결과 표현을 확정하기 전까지 이 항목을 충족한 것으로 표시하지 않는다.
- 기존 payload 기반 DB 픽스처를 실제 AI 적재와 같은 `source_evidence`·`evidence_link` 기반으로 전환했다. 같은 차수의 다른 제한 ID·다른 종류 근거도 섞어 조회 범위를 검증한다.

## 전달받은 377 호환 조건

- `findForNotice(long, Set<Long>, String)` 시그니처 유지.
- `Review.applicationId`, `Review.restrictionId`와 `Guidance.restrictionCode`, `label`, `message`, `sourceNoticeId` 유지.
- `Label` 선언 순서 `CURRENT_RESTRICTION`, `FUTURE_IMPACT`, `STATUS_CHECK` 유지.
- `restrictionId`는 `source_duplicate_restriction_id`이며 evidence_link의 `source_owner_id`도 같은 외부 제한 ID다. 조항 외부 ID는 연결된 `source_evidence.source_clause_id`다.
