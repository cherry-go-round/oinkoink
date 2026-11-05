# S15P31A303-317 — [FE][APP] 신청 기록·상태 API 계약 정리

## 티켓·완료 기준

- 티켓: [S15P31A303-317](https://ssafy.atlassian.net/browse/S15P31A303-317)
- 브랜치: `docs/S15P31A303-317-application-api-contract` (origin/develop `8f78795` 기준)
- 크기: 큼(공통 API 계약 추가, 문서 전용)
- 완료 기준(Jira 수정안 기준):
  - [ ] 등록·목록·상세·수정·삭제 요청/응답 구조가 정리된다.
  - [ ] 공고 단위 상태 모름 표현이 확정된다. 전체 단위 이력 없음·잘 모름은 두지 않는다.
  - [ ] 공고 연결/직접 입력 기록 구분 방식이 확정된다.
  - [ ] 정리한 계약이 팀 참조 문서에 반영된다. BE 구현 중 바뀌는 내용은 BE 담당자가 문서에 직접 반영한다.

현재 상태(11/04):

| 완료 기준 | 상태 | 근거·남은 것 |
| --- | --- | --- |
| 요청/응답 구조 | Notion 완료 | 등록 B10·B11, 목록 B2, 상세 B3, 수정 B12·B13, 삭제 B7 |
| 상태 모름 표현 | 결정 완료 | 공고 단위 「현재 상태 모름」은 `UNKNOWN`이다. 전체 단위 값은 07-4와 함께 없앴다 |
| 공고 연결/직접 입력 구분 | Notion 완료 | `noticeId`가 `null`이면 직접 입력이다. 등록 응답은 `source`로 구분한다. 표시는 「직접 입력」이다 |
| 팀 참조 문서 반영 | 진행 중 | Notion은 반영했다. 저장소 `docs/api/` 반영이 남았다 |

## 왜 필요한가

Notion 명세서에는 신청 기록 API B1~B13이 있지만 저장소 `docs/api/`는 A22까지만 있고 옛 값(`WAITLIST`, 「신청 이력으로 옮기기」)이 남아 있다. FE·BE가 저장소 문서를 기준으로 구현할 수 있게 Notion 내용을 옮긴다.

## 할 일 — 파일 단위

- `docs/api/notice-analysis-api.md`
  - 머리말: 기준일을 고치고 대상에 B1~B13을 더한다.
  - 변경 이력: 「11/04 신청 기록 API (-317)」를 더한다. A22 → B1과 B번호 규칙을 적는다.
  - 빠른 탐색: 홈의 `A22`를 `B1`로 바꾸고 「신청 관리」·「신청 기록 등록」 행을 더한다.
  - 전체 Endpoint 목록: A22 행을 B1로 바꾸고 B2~B13을 더한다.
  - 호출 구성: 「홈 호출 구성」의 A22를 B1로 고치고, 「신청 관리 호출 구성」·「등록 호출 흐름」·「등록 핵심 원칙」을 더한다.
  - Reference · 오류 코드: `STATUS_NOT_IN_FLOW`·`VALIDATION_FAILED`·`APPLICATION_NOT_FOUND`·`APPLICATION_CLOSED`·`APPLICATION_NOT_CLOSED`·`OPTION_NOT_AVAILABLE`을 더한다.
  - A14: 「신청 기록 여부는 B2 `noticeId`로 확인한다」를 더한다. 하단 버튼 규칙은 그대로다.
  - A20: 「A22 카드」를 「B1 카드」로 고치고 `closedCount` 설명에 「마감 후 30일」을 더한다.
  - A22 → B1: 번호를 바꾸고 내용은 -375 구현을 따른다. 버튼 문구만 「종료 목록으로 옮기기」로 고친다.
  - B2~B13과 -375의 차이는 「B2~B13 구현 전 맞출 것」에 적고, B2~B13 본문은 구현 때 고친다.
  - 새 장: Notion 순서대로 Reference · 신청 관리 코드, B2~B7, 신청 관리 FE 고정 항목, B8~B13, Reference · 신청 기록 등록 코드를 B1 뒤에 넣는다. Reference · 결정 기록은 맨 뒤에 둔다.
- `docs/README.md`: FE-BE API 명세 설명의 「A1~A22」를 고치고 신청 기록을 더한다.
- `docs/api/notice-list-api.md`: 후속 줄의 A22를 B1로 고친다.
- `AGENTS.md`: 필수 문서 표의 화면 예시에 신청 기록을 더한다.
- `docs/result/frontend/S15P31A303-317-application-api-contract.md`: 결과 문서를 쓴다.

Git 밖의 일(쓰기 전에 내용을 보여 주고 허락받는다):

- Notion A20·A21을 저장소에 맞춘다. 저장소가 더 최신이다: `region` 5자리 코드, A21 `to`의 `INVALID_NOTICE_FILTER`, `eventId`, 달력 일정 범위, BE 티켓 -374·-389.
- Notion B1을 -375 구현에 맞춘다: 경로, `nextSchedule` 제외, `statusFlow`, 완료 여부. B2·B9 참조와 「B2~B13 구현 전 맞출 것」도 옮긴다.

## 검증 — 단계 → 확인 방법

- Notion과 일치 → Notion을 다시 받아 B1~B13의 경로·필드·오류 코드를 저장소 문서와 스크립트로 비교한다. 차이는 B1과 -375 반영분만 남아야 한다.
- 옛 값 제거 → `A22`·`WAITLIST`·`AWAITING_OCCUPANCY`·`신청 이력으로 옮기기`·`profileMismatch`를 검색한다. 변경 이력에만 남아야 한다.
- 문서 안 링크 → 새 제목의 앵커와 빠른 탐색 링크를 확인한다.
- 범위 → `git diff --stat`으로 위 파일만 바뀌었는지 본다.
- 애플리케이션 검사 → 문서 전용이라 생략하고 결과 문서에 이유를 적는다.

## 하지 않을 것

- 홈 FE 코드 수정. B1 경로, `statusFlow`, 직접 입력 카드, 「종료 목록으로 옮기기」 문구는 홈 담당(-332)이 맡는다.
- 신청 관리·등록 화면(07 계열) FE 구현과 공고 상세 기록 버튼 구현.
- BE 구현과 마이그레이션(`status_changed_at`, `CONTRACT_COMPLETED`).
- 공통 정책, APP 기획안, 용어사전 수정.
- -317 밖의 Jira 티켓 수정. 조은진 님이 보류했다.
- BE 확인 사항을 기다리는 것. 구현 중 바뀌는 계약은 BE 담당자가 문서에 반영한다.
- A17·A18 `houseType` 이름 변경, 분기 프레임 정리.
- 머지된 계획서·결과 문서 수정.

## 열린 질문

없음.
