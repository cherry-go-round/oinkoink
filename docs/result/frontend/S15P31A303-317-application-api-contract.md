# S15P31A303-317 — [FE][APP] 신청 기록·상태 API 계약 정리

## 1. 머리말

- 티켓: [S15P31A303-317](https://ssafy.atlassian.net/browse/S15P31A303-317)
- 브랜치: `docs/S15P31A303-317-application-api-contract` (origin/develop `8f78795` 기준)
- 계획서: [S15P31A303-317 계획](../../plan/frontend/S15P31A303-317-application-api-contract.md)
- 한 줄 요약: 신청 기록 API를 저장소 명세로 옮겼다. B1은 -375 구현을 따르고 B2~B13은 Notion 계약이다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `docs/api/notice-analysis-api.md` | A22를 B1로 바꾸고 신청 관리 B2~B7, 등록 B8~B11, 입력 내용 수정 B12·B13, 코드 Reference 2개, FE 고정 항목, 호출 구성을 더했다. 빠른 탐색·Endpoint 목록·용어·오류 코드·변경 이력을 고쳤다 |
| `docs/README.md`, `AGENTS.md`, `docs/api/notice-list-api.md` | 명세 범위와 A22 참조를 고쳤다 |

## 3. 코드

- 명세는 Notion 본문을 변환해 옮겼다. 저장소 형식에 맞춰 제목 단계를 내리고 토글은 `###` 소절로 바꿨다.
- A20·A21은 저장소가 BE 구현(-374·-389)을 먼저 반영해 Notion보다 최신이다. 그래서 본문을 덮어쓰지 않고 B1 참조와 `closedCount` 설명만 고쳤다.
- -375가 먼저 머지되어 B1은 구현을 기준으로 했다. 경로 `/me/home/applications`, `nextSchedule` 제외, `statusFlow` 값, 완료 여부 분리가 Notion과 다르다.
- `nextSchedule` 정의는 B1에서 빠져 B2가 직접 갖는다.
- B2~B13의 종료 표현과 `STANDARD_NO_DOC_TARGET`은 조은진 님 결정으로 고치지 않았다. 차이는 「B2~B13 구현 전 맞출 것」에 적었다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| Notion 재조회본과 B1~B13 스크립트 비교 | 차이는 B1의 -375 반영분과 3절의 B2·B9 참조, 「구현 전 맞출 것」뿐이다 |
| 옛 값 검색(`A22`, `WAITLIST`, `AWAITING_OCCUPANCY`, `신청 이력으로`, `profileMismatch`) | 변경 이력과 DB 값 설명에만 남았다 |
| `git status --short` | 명세·안내 문서 4개와 계획서·결과 문서만 바뀌었다 |

- 생략·실행 불가 항목과 이유: 문서 전용이라 애플리케이션 검사는 생략했다.
- 최신 기준 브랜치 반영 여부: origin/develop `8f78795`로 rebase했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 저장소 명세 반영은 머지 전까지 미충족이다.
- 남은 작업·위험:
  - 홈 FE는 아직 -375 이전 계약이다(`nextSchedule`, `WAITLIST`, 「신청 이력으로 옮기기」). -375 전달 문서대로 홈 담당(-332)이 맞춘다.
  - 직접 입력 기록이 B1에 오면 `statusFlow`가 `null`이라 `MyApplicationCard`에서 오류가 날 수 있다. 이것도 -332에서 고친다.
  - B2~B13은 구현하면서 -375 계약에 맞춰 고쳐야 한다. `STANDARD_NO_DOC_TARGET`을 BE에 넣을지도 이때 정한다.
  - Notion A20·A21·B1을 저장소에 맞추는 일이 남았다.
- 전달 상태: 미push, MR 없음.
