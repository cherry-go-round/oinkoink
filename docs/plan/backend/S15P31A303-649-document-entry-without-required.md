# S15P31A303-649 — 필수 서류가 없는 단계에서 서류 체크 입구가 사라지는 문제

## 티켓·완료 기준

- 티켓: [S15P31A303-649](https://ssafy.atlassian.net/browse/S15P31A303-649)
- 브랜치: `fix/S15P31A303-649-document-entry-without-required`
- 완료 기준:
  - [ ] B22: 지금 단계에 서류가 하나라도 있으면(필수·해당자) `READY`, 없을 때만 `NO_TARGETS`. 해당자 서류 수를 함께 내린다.
  - [ ] FE 신청 상세·목록: `READY`면 세는 대상이 0이어도 서류 체크 입구를 보이고, 0일 때는 해당자 서류 수로 표시한다.
  - [ ] API 명세 B22를 고치고 BE·FE 테스트를 통과한다.

## 왜 필요한가

-638에서 진행률을 「필수 서류는 늘 세고 해당자 서류는 체크한 것만 센다」로 바꿨다. B22는 셀 대상이 0이면 `NO_TARGETS`이고, FE는 `READY`가 아니거나 `total`이 0이면 「서류 준비 n / m」 줄을 숨긴다(`application/documentProgress.ts`). 신청 상세에서 서류 체크로 가는 입구는 이 줄 하나뿐이다(`NextTaskCard`). 그래서 지금 단계 서류가 모두 해당자 서류면 입구가 사라진다.

실제 사례: 공주시(덕성그린시티빌·신한1차) 국민임대(`NV-LH-2015122300020962-1`) 서류제출 대상 기록. 심사 단계 서류가 1건이고 그게 해당자 서류라 0/0이 되어 서류 체크로 들어갈 수 없다. (심사 서류가 1건뿐인 것 자체는 추출 단계 분류 문제로 AI 쪽에 따로 문의한다.)

## 결정

| 항목 | 결정 |
| --- | --- |
| B22 `progress` | 지금 단계에 서류가 1건 이상이면 `READY`(B20 `totalCount` > 0), 0건이면 `NO_TARGETS`. 셀 대상(`total`)과 상관없다 |
| B22 새 칸 | `conditionalCount`: 지금 단계의 해당자 서류(`CONDITIONAL`) 수. 화면이 「해당하면 내는 서류 n개」를 쓴다 |
| `prepared`·`total`·`groups` | 그대로(-638 규칙). `READY`인데 `total`이 0일 수 있다 |
| 신청 상세 입구(`NextTaskCard`) | `READY`면 보인다. `total` > 0이면 지금처럼 「(단계) 서류 준비 p / t」(-650), 0이면 「해당하면 내는 서류 n개」(서류 제출 단계 밖이면 앞에 「계약 · 」처럼 단계 이름). 「서류 체크 ›」는 같다 |
| 신청 목록 카드(`ActiveApplicationCard`) 기한 줄 | `total` > 0이면 「서류 t개 중 p개 준비」, 0이면 「해당하면 내는 서류 n개」. 진행 막대는 `total` > 0일 때만 |
| 종료 기록(`ClosedRecordSection`) | 같은 규칙으로 「서류 준비 p / t」 또는 「해당하면 내는 서류 n개」 |
| 입구를 보이는 단계 | 바꾸지 않는다(-650에서 정한 대로 지금 단계에 체크할 서류가 있으면 보인다) |

## 할 일 — 파일 단위

BE (`backend/src/main/java/com/oinkoink/domain/housingapplication/`)

- `application/DocumentProgressService.java`: `progress`를 B20 `totalCount`로 정하고 `conditionalCount`를 센다.
- `application/dto/response/DocumentProgressResponse.java`: `conditionalCount`, `Progress` 설명.
- `presentation/api/DocumentProgressExamples.java`(이름이 바뀌었으면 그 파일): 예시.
- 테스트: `DocumentProgressIntegrationTest`(해당자 서류만 있는 단계 → `READY`·`total` 0·`conditionalCount`), 컨트롤러 테스트 생성자.

FE (`frontend/src/features/`)

- `documentCheck/types.ts`: `DocumentProgressResponse.conditionalCount`.
- `application/documentProgress.ts`: `READY`면 요약을 돌려준다(`total` 0 허용), `conditionalCount` 포함. 표시 문구 함수.
- `application/documentProgress.test.ts`: 0일 때 경우.
- `application/components/NextTaskCard.tsx`, `ActiveApplicationCard.tsx`, `ClosedRecordSection.tsx`: 문구, 0으로 나누지 않기.
- `documentCheck/mocks.ts`: B22 mock에 `conditionalCount`, 진행 상태 규칙 맞추기.

문서

- `docs/api/notice-analysis-api.md`: B22 필드 표·예시·변경 이력.
- `docs/result/backend/S15P31A303-649-document-entry-without-required.md`.

## 검증 — 단계 → 확인 방법

- BE → `./gradlew build`. 통합 테스트에 해당자 서류만 있는 단계 경우를 더한다
- FE → `npm run typecheck`, 바꾼 파일 eslint, `npm run format:check`, `npm test -- --ci`
- 화면 → Expo 웹 mock 모드로 해당자 서류만 있는 기록의 신청 상세에 「해당하면 내는 서류 n개 · 서류 체크 ›」가 보이는지

## 하지 않을 것

- 추출 단계 분류 수정(AI 문의), 접수 서류를 심사 단계로 보이는 임시 처리.
- 서류 체크 입구를 보이는 단계 넓히기(-650 범위), 접수 서류를 다른 단계로 넘겨 보이는 처리. AI가 추출 단계 분류를 고치는 중이라 기다린다.
- 진행률 계산 규칙 변경.

## 열린 질문

- 없음. 문구(「해당하면 내는 서류 n개」)를 바꾸고 싶으면 알려 주세요.
