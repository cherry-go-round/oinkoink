# S15P31A303-837 — 내 신청 목록(B2)에 다음 할 일 안내 코드 추가

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-837
- 브랜치: `feat/S15P31A303-837-b2-next-task-guide`
- 완료 기준:
  - [ ] B2 `items[]`에 `nextTaskGuide`를 더한다. 값은 B17 `guide`와 같은 enum(`WAIT_DOC_TARGET_ANNOUNCE`·`WAIT_RESULT_ANNOUNCE`·`SUBMIT_DOCUMENTS`·`SELECT_HOUSE_AND_CONTRACT`·`WAIT_RESERVE_TURN`·`SEARCH_HOUSE`·`CONTRACTED`·`REGISTER_STATUS`·`CLOSED`)
  - [ ] 같은 기록이면 B2 `nextTaskGuide`와 B17 `guide`가 같다(`NextTaskRule` 재사용, 아래 두 경우 테스트 포함)
  - [ ] 목록의 기록마다 제출 기록·공고 행동을 따로 읽지 않는다(한 번에 읽기)
  - [ ] 명세 B2 표와 B17 「`due` 규칙」의 「B2를 맞출지는 -252 담당과 정한다」 줄을 고친다
  - [ ] backend 검사 통과

## 왜 필요한가

신청 관리 진행 중 카드의 「다음 할 일」을 FE가 B2 `status`만 보고 정해서, 카드를 누르면 여는 할 일 화면(B17 `guide`)과 말이 어긋난다.

- `DOCUMENT_TARGET`에서 「제출했어요」(B5 `REVIEW`)를 남긴 뒤: 카드 「서류 제출하기」 / 화면 「결과 발표 기다리기」
- 당첨 먼저 공고(`STANDARD_NO_DOC_TARGET`)의 `SELECTED`, 서류 제출 전(결정 67): 카드 「계약 준비하기」 / 화면 「서류 제출하기」

B17 `guide`를 정하는 `NextTaskRule.decide()`에 B2도 같은 재료를 넘겨, 두 API가 같은 안내 코드를 내리게 한다.

## 할 일 — 파일 단위

- `backend/.../applicationrecord/application/status/DocumentSubmissionQueryRepository.java`, `.../infrastructure/JdbcDocumentSubmissionQueryRepository.java`
  - 신청 id 여러 개 중 심사 단계(`REVIEW`) 제출 기록이 있는 id 집합을 쿼리 한 번으로 읽는 메서드를 더한다(`where housing_application_record_id in (:ids) and stage = 'REVIEW'`). 기존 `findSubmissions`는 그대로 둔다.
- `backend/.../notice/detail/application/NoticeActionQueryRepository.java`, `.../infrastructure/JdbcNoticeActionQueryRepository.java`
  - 공고 버전 여러 개(버전 id + 규칙 차수)의 공고 행동을 쿼리 한 번으로 읽어 버전 id별로 묶어 돌려주는 메서드를 더한다. SQL은 기존 `findActions`와 같은 칸·정렬을 쓰고 `notice_version_id in (:ids)`로 읽은 뒤, 버전마다 그 차수의 행만 남긴다. 기존 `findActions`는 그대로 둔다.
- `backend/.../applicationrecord/application/MyApplicationService.java`
  - `findApplications`: 기록마다 공고(`LinkedNotice`)를 먼저 읽은 뒤, 진행 중 기록만 모아 제출 기록과 공고 행동을 위 두 메서드로 한 번씩 읽는다.
  - 기록마다 B17(`NextTaskService`)과 같은 규칙으로 `NextTaskRule.Situation`을 만들고 `decide(...).guide()`를 `nextTaskGuide`로 싣는다.
    - 공고 미연결 → 절차 `null`, 일정·행동 없음
    - 공고가 취소(`CANCELLED`)됐거나 공개한 규칙 차수가 없음 → 절차는 정하되 일정·행동은 빈 목록. B2가 지금 쓰는 `LinkedNotice` 일정은 취소된 공고도 그대로 담고 있으므로, guide를 정할 때만 B17처럼 비운다. `nextSchedule`은 바꾸지 않는다.
    - 종료 기록 → `CLOSED`(DB를 더 읽지 않는다)
  - 공고 행동은 기한 일정을 잇지 않고 `NoticeTask`로 바꾼다. 안내 코드는 행동의 종류·신청 구분·검증 결과만 보고 기한은 보지 않으며, B2의 공고 일정(`LinkedNotice`)에는 일정 id가 없다. `NextTaskService`는 바꾸지 않는다(구현 중 변경: 처음에는 B17의 변환을 옮겨 함께 쓰려 했다).
- `backend/.../applicationrecord/application/dto/response/MyApplicationListResponse.java`
  - `Item`에 `String nextTaskGuide`를 더한다(항상 값이 있음. 종료 기록은 `CLOSED`).
- `backend/src/test/.../presentation/schedule/NextTaskIntegrationTest.java`
  - 기존 두 시나리오(제출 후 결과 발표 대기·취소 후 서류 제출 / 당첨 먼저 공고의 당첨 후 서류 제출·제출 뒤 계약)에서 B2 `nextTaskGuide`도 B17 `guide`와 같은지 단계마다 확인한다. 취소된 공고도 같은지 확인한다.
- `backend/src/test/.../application/MyApplicationServiceTest.java`
  - 종료 기록 `CLOSED`, 공고 미연결 기록의 값을 확인한다. 생성자가 바뀌면 맞춘다.
- `docs/api/notice-analysis-api.md`
  - B2 응답 예시와 필드 표에 `nextTaskGuide`를 더한다(값·뜻은 B17 「상태별 안내」를 가리킨다).
  - 「11/08 다음 할 일 (-243)」의 「B2를 맞출지는 -252 담당과 정한다」 줄과 B17 「`due` 규칙」·「B17 추가 확인」의 해당 줄을 고친다: 안내 코드는 B2 `nextTaskGuide`로 맞췄고, 기한(`nextSchedule`과 `due`)은 그대로 다를 수 있다.
  - 변경 이력에 11/16 항목을 더한다.

## 검증 — 단계 → 확인 방법

- 기준 브랜치 반영 → `git fetch origin`, `git rebase origin/develop`
- backend 검사 → backend의 Gradle wrapper와 CI 설정에서 확인한 검사 묶음을 한 번 실행(테스트는 Testcontainers 사용)
- B2·B17 일치 → `NextTaskIntegrationTest`의 시나리오에서 두 값이 같음
- 한 번에 읽기 → 코드에서 `findApplications`가 기록 수와 관계없이 제출 기록·공고 행동 쿼리를 한 번씩만 부르는지 확인

## 하지 않을 것

- B2 `nextSchedule`을 B17 `due`에 맞추지 않는다. 카드 날짜 줄은 지금처럼 제출 기록을 보지 않는다(명세에 「다를 수 있음」으로 남김).
- B2가 이미 기록마다 하는 공고 버전·일정·판정·주택 조회는 이번에 한 번에 읽도록 바꾸지 않는다.
- B17 응답·`NextTaskRule` 규칙은 바꾸지 않는다.
- FE 변경(카드 문구가 `nextTaskGuide`를 쓰는 것)은 FE 담당이 한다.

## 열린 질문

- `nextSchedule`을 이번에 맞추지 않는 것으로 진행해도 될지(위 「하지 않을 것」). 요청자에게 답장 초안으로 같이 물어보기로 했다.
