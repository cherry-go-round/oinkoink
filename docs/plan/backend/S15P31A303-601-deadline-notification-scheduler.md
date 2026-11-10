# S15P31A303-601 — 신청 일정·서류 기한 알림 스케줄러

## 티켓·완료 기준

- 티켓: [S15P31A303-601](https://ssafy.atlassian.net/browse/S15P31A303-601)
- 브랜치: `feat/S15P31A303-601-deadline-notification-scheduler`
- 진행 중 신청의 적용 가능한 확정 일정은 시작일 09:00 KST에, 미제출 서류 기한은 마감 3일 전·당일 09:00 KST에 알린다. 미정·개별 안내, 종료·계약 완료, 제출된 단계와 취소된 공고는 제외한다.
- 정정 후 현재 일정으로 판단하고 발송 직전에도 검증해 옛 기한을 취소한다. 반복·동시 실행 시 같은 논리 알림의 중복 접수를 막고 신청 기록 id를 전달한다.
- 독립 설정으로 스케줄러를 켜고 끄며 주입된 KST `Clock`과 날짜·시각 경계를 검증한다.

## 왜 필요한가

사용자가 신청 절차와 서류 제출의 확정 기한을 놓치지 않도록 기존 신청·준비 규칙과 푸시 발송 이력을 연결한다.

## 할 일 — 파일 단위

- `backend/src/main/java/com/oinkoink/domain/preparation/`의 기존 `NextTaskService`, `NextTaskRule`, `DocumentDeadlineRule` 및 일정 조회 계약을 살펴 재사용할 수 있는 공개 조회를 구성한다. 신청 구분, 제출 단계, 현재 공고 버전과 취소 상태를 기존 화면 규칙에 맞춘다. 필요한 경우 기존 계산을 공통 사용하도록 최소한으로 분리한다.
- `backend/src/main/java/com/oinkoink/domain/notification/application/`에 일정 시작·기한 후보 판정과 09:00 KST 실행기를 추가한다. 서류 마감 시각이 당일 09:00 이전 또는 같으면 D0를 생략하고 시각이 없으면 발송한다. 신규로 발견한 지난 차수는 소급하지 않는다. `PushDeliveryService`와 회원·신청·종류·이벤트·기준 날짜/시각·차수의 안정적인 논리 키를 사용한다.
- 09:00 대상은 날짜별 스냅샷으로 원자적으로 기록하고 이후 재실행에서는 기록된 대상만 재검증·재접수한다. 최초 스냅샷을 만들지 못한 채 09:00 분이 지나면 새로 발견한 지난 차수를 만들지 않는다. Flyway와 backend 계정 권한을 포함한다.
- 같은 경로의 `PushDeliveryWorker` 및 필요한 발송 계약·저장소에 발송 직전 현재 신청·일정·제출 상태 재검증을 연결한다. 재시도 때도 검증하며 유효하지 않으면 취소한다. 기존 설정·기기 검사와 receipt 처리를 보존한다. 필요한 구조화된 검증 재료와 DB 제약은 Flyway 및 앱 DB 권한까지 함께 반영한다.
- `backend/src/main/java/com/oinkoink/domain/notification/infrastructure/config/` 및 설정 문서에 공고 수집·기존 푸시 워커와 독립적인 활성화 설정을 추가한다. Spring의 전역 스케줄링 활성화가 다른 작업을 우발적으로 켜지 않도록 각 작업의 실행 조건도 확인한다.
- `backend/src/test/java/com/oinkoink/domain/`의 관련 테스트에 규칙·경계·정정·재실행·동시 실행·발송 직전 취소와 설정 독립성 회귀 검증을 추가한다. 외부 푸시는 가짜 게이트웨이를 사용한다.
- 필요 시 `backend/README.md` 및 관련 API·설계 문서에 실행 설정과 실제 계약을 반영하고, `docs/result/backend/S15P31A303-601-deadline-notification-scheduler.md`에 결과와 한계를 기록한다.

## 검증 — 단계 → 확인 방법

- 규칙 테스트 → FIXED/TBD/INDIVIDUAL_NOTICE, 신청 구분과 기간 끝, 제출 여부, 종료·계약 완료, 취소와 정정, D3/D0 및 09:00 경계를 고정 `Clock`으로 확인한다.
- 발송 통합 테스트 → 같은 키 재실행·동시 실행, 정정이나 제출 후 전송 직전 취소, 설정·기기 비활성화, payload의 신청 기록 id를 PostgreSQL과 가짜 게이트웨이로 확인한다.
- 설정 테스트 → 알림 스케줄러와 공고 수집 배치의 활성화 조합이 서로 영향을 주지 않는지 확인한다.
- 최신 develop 반영 후 `backend/.\gradlew.bat build`와 `git diff --check`를 실행하고 실제 결과를 기록한다. Docker가 필요한 테스트를 실행할 수 없으면 사유와 미검증 범위를 기록한다.

## 하지 않을 것

- 지난 일정 상태 확인 리마인드, 공고 정정 자체의 알림, 직접 추가한 일, 날짜 경과에 따른 신청 상태 변경.
- Expo 실기기 표시 보장이나 별도 큐 도입. 제공자 응답 유실 시 중복 가능성은 ADR 0022의 범위를 따른다.

## 열린 질문

- 09:00 대상 스냅샷을 저장해 이후 복구하는 방식으로 결정했다.
- 일정 시작일 오전 9시 안내 및 미제출 서류 마감 3일 전·당일 안내로 변경한다. 3일 전이 시작 전이면 생략하고 시작일과 같거나 마감 당일이 시작일이면 안내를 한 건으로 합친다. 합친 경우 두 설정 중 하나만 켜도 발송한다.
- 실제 [LH 김포수정2단지](https://apply.lh.or.kr/lhapply/apply/wt/wrtanc/selectWrtancInfo.do?aisTpCd=07&ccrCnntSysDsCd=03&mi=1026&panId=2015122300020659&uppAisTpCd=06)는 서류 접수가 2026-10-13~14이고, [LH 북삼휴먼시아](https://apply.lh.or.kr/lhapply/apply/wt/wrtanc/selectWrtancInfo.do?aisTpCd=07&ccrCnntSysDsCd=03&mi=1026&panId=2015122300020719&uppAisTpCd=06)는 2026-10-16 하루다.
