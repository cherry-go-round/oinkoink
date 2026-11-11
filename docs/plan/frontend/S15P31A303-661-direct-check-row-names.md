# S15P31A303-661 — 직접 확인 목록 줄 이름을 원문으로 바꿔 「국적」 중복 없애기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-661 (11/11 「진행 중」으로 바꿈)
- 브랜치: `fix/S15P31A303-661-direct-check-row-names` (develop `809b11ba`에서 땀, 워크트리 `.claude/worktrees/fix+S15P31A303-661-direct-check-row-names`)
- 크기: 보통. 화면에 보이는 이름이 바뀌어서 「작은 작업」으로 보지 않는다.
- 완료 기준:
  - [ ] 직접 확인 목록의 줄 이름이 원문 대상으로 나온다(외국인 줄과 배우자 줄이 서로 다르게 보인다)
  - [ ] 직접 확인 목록 줄에 「기타 」 접두가 붙지 않는다
  - [ ] 일반 조건 줄·순위 줄의 이름은 바뀌지 않는다
  - [ ] FE 테스트 추가, 빌드·테스트 통과
  - [ ] FE 담당 확인, 리뷰와 develop Merge, 결과 문서 작성

## 왜 필요한가

공고 상세 1단계 「신청 전에 직접 확인하세요」 목록에서 「외국인 신청 불가」와 「배우자 미등록 외국인·재외국민 신청 불가」가 둘 다 「국적」으로 보여 구분되지 않는다.

- 원인: 목록(`DirectCheckList`)이 줄 이름을 `getConditionName`으로 만든다. 이 함수는 항목 코드 → 비교 칸 → 원문 대상 순서로 고른다. 두 규칙이 둘 다 항목 코드 `FOREIGNER`(→ 「국적」)라서 이름이 같아진다.
- 칸이 없는 규칙(항목 코드 `OTHER_…`)은 「기타 임대주택 기 거주 임차인의 배우자는…」처럼 「기타 」가 붙는다.
- 직접 확인 줄은 결과에 들어가지 않고, 사용자가 원문을 읽고 스스로 확인하는 줄이다. 그래서 짧은 항목 이름보다 원문 대상(`subjectLabel`, 예: 「외국인 신청 불가」)이 맞다.

## 결정

### D1. 이름을 고르는 곳 — A로 정함(11/11)

| 안 | 동작 | 장점 | 단점 |
| --- | --- | --- | --- |
| **A. `getConditionName`이 직접 확인 줄이면 원문 대상을 고른다 (추천)** | `labels.ts`의 `getConditionName`에 「사유가 `DIRECT_CHECK`이고 `subjectLabel`이 비어 있지 않으면 `subjectLabel`」을 맨 앞에 더한다. 입력 타입(`NamedCondition`)에 `reasonCode`를 선택 칸으로 더한다 | 한 곳만 고친다. 목록 줄 이름과 펼쳤을 때 근거 시트 제목(`ConditionDetails`)이 같이 바뀐다. `DirectCheckList.tsx`는 그대로라 같은 파일을 고치는 -485와 충돌하지 않는다 | `getConditionName`의 분기가 하나 늘어난다 |
| B. 직접 확인용 함수 `getDirectCheckName`을 따로 둔다 | 목록과 근거 시트 제목에서 직접 확인 줄이면 새 함수를 부른다 | `getConditionName`은 그대로 | 두 곳(`DirectCheckList`, `ConditionDetails`)을 고쳐야 하고, 한 곳을 빠뜨리면 목록과 근거 시트 제목이 달라진다 |
| C. 목록에서만 `subjectLabel`을 쓴다 | `DirectCheckList`에서 바로 바꾼다 | 가장 짧다 | 근거 시트 제목은 여전히 「국적」이다. -485와 같은 파일을 고친다 |

- 다른 곳에서 `getConditionName`을 부르는 경우는 바뀌지 않는다. 신청 구분 식별의 막힌 조건(`blockingConditions`), 일반 조건 줄, 순위 줄은 사유가 `DIRECT_CHECK`가 아니다.
- `subjectLabel`이 비어 있으면(옛 판정 기록·표시 재료가 없는 경우) 지금처럼 항목 코드 이름을 쓴다.

## 할 일 — 파일 단위

- `frontend/src/features/announcementDetail/labels.ts`: `getConditionName` 앞부분에 직접 확인 분기를 더하고 주석을 고친다. `NamedCondition`에 `reasonCode?: string | null`을 더한다. 판별은 기존 `isDirectCheckCondition`을 `reasonCode`만 받게 넓혀 재사용한다(커밋 전 규칙 대조에서 추가).
- `frontend/src/features/announcementDetail/labels.test.ts`: 시험을 더한다.
  - 직접 확인 줄은 원문 대상이다(외국인·배우자 줄이 서로 다르다)
  - 칸 없는 직접 확인 줄에 「기타 」가 붙지 않는다
  - `subjectLabel`이 비면 항목 코드 이름이다
  - 사유가 다른 줄(확인 필요·충족 등)은 지금처럼 항목 코드 이름이다
- `frontend/src/features/announcementDetail/mocks.ts`(구현 중 추가): 목업 직접 확인 줄의 원문 대상이 기본값 「신청자」·「1순위 신청자」라 바꾼 뒤 그대로 줄 이름이 된다. 개발 DB와 비슷한 문장(「외국인 신청 불가」 등)으로 바꾸고, 같은 `FOREIGNER` 배우자 줄을 하나 더해 「국적」 중복을 목업 화면에서도 볼 수 있게 한다.
- `docs/api/notice-analysis-api.md`: A3 `subjectLabel` 줄과 `itemCode` 표의 `OTHER_…` 줄에 「직접 확인 줄(`reasonCode` `DIRECT_CHECK`)은 항목 코드와 상관없이 이 값을 그대로 줄 이름으로 쓴다(-661)」를 더한다. 변경 이력에 11/11 절을 더한다.
- `docs/result/frontend/S15P31A303-661-direct-check-row-names.md`: 결과 문서.

## 검증 — 단계 → 확인 방법

- 준비 → 새 워크트리라서 `frontend/`에서 `npm ci`로 의존성을 설치한다.
- 단위 시험 → `npx jest src/features/announcementDetail/labels.test.ts`로 새 시험과 기존 이름 시험이 통과한다.
- FE 검사 → `frontend/`에서 `npm test`, `npm run typecheck`, `npm run lint`(package.json 스크립트).
- 화면 → 개발 서버 데이터로 외국인·배우자 줄이 있는 공고를 열어 목록 이름과 근거 시트 제목을 본다. 이 PC에서 앱을 띄울 수 없으면 결과 문서에 이유를 적고, 지영이 머지 뒤 개발 서버에서 확인한다.
- 명세 → diff로 표·용어를 검토한다.

## 하지 않을 것

- 직접 확인 목록의 체크박스·펼치기·확인 상태(S15P31A303-485), 체크 저장 API(S15P31A303-665). 11/11부터 둘 다 지영이 맡는다.
- 일반 조건 줄·순위 줄 이름 규칙 변경, `OTHER_…` 일반 줄의 「기타 」 접두 변경.
- 추출의 항목 코드(`topic_code`)나 `subject_label` 문구 변경.
- 노션 FE-BE API 명세 수정(지영이 고친다).

## 명세 재점검 (노션 FE-BE API 명세서, Drive 사본 「Notion 최종 수정 2026. 11. 9. 11:12」)

| 항목 | 노션 | 저장소 명세 | 이 티켓 |
| --- | --- | --- | --- |
| A3 `subjectLabel` | 규칙의 원문 대상, `OTHER_…`면 "기타" + 이 값 | 같음 | 직접 확인 줄은 이 값을 그대로 쓴다는 줄을 더한다 |
| 직접 확인 줄 이름 | 규칙 없음 | 규칙 없음 | 위와 같다 |

## -485 화면 의견(11/11, 이 티켓 범위 밖)

D1을 정하면서 지영이 직접 확인 목록 화면에 대해 낸 의견이다. 이 티켓에서는 고치지 않고 -485에 넘긴다. -485는 11/11 지영이 가져갔고, 같은 날 Jira -485 설명을 이 의견대로 다시 썼다.

- 「신청 전에 직접 확인하세요」 목록 전체를 펼치기·접기 하나로 묶고, 목록 전체에 확인 상태(확인 전·확인 중·확인 완료)를 단다.
- 목록 안의 줄은 따로 펼치지 않는다. 줄마다 그 자리에 「해당 없음」 체크박스만 둔다.
- 「해당하면 신청이 제한될 수 있어요」 안내는 줄마다 쓰지 않고 목록 전체에 한 번만 쓴다. 지금은 줄을 펼치면 사유 한 줄(`REVIEW_REASON_TEXTS.DIRECT_CHECK`)로 줄마다 나온다.
- 함께 정할 것: 줄을 펼치지 않으면 지금 펼친 곳에 있는 「공고문에서 보기 ›」(근거 시트)를 어디서 열지 -485에서 정해야 한다. 근거 시트 제목은 이 티켓에서 `getConditionName`이 정하므로, -485에서 어디서 열든 같은 원문 이름이 나온다.
- 줄을 펼치지 않으면 줄 이름이 사용자가 읽는 거의 유일한 글이 된다. 이 티켓에서 원문 대상으로 바꾸는 이유가 더 커진다.

## 열린 질문

- FE 담당(은진님) 허락: `labels.ts`는 FE 공용 파일이다. 지영이 은진님께 알리고 허락을 받는다. D1 A라서 -485가 고치는 `DirectCheckList.tsx`는 건드리지 않는다. 공용 코드라 머지 전에 허락을 받는다(Git 컨벤션 머지 규칙).
