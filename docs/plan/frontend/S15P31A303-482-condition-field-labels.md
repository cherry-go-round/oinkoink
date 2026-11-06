# S15P31A303-482 — 조건 상세에 DB 칼럼 이름이 보이는 문제 수정

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-482
- 브랜치: `fix/S15P31A303-482-condition-field-labels`
- 크기: 보통. 화면 문구가 바뀌고 FE만 고친다.
- 완료 기준:
  - [ ] `owns_house`가 화면 이름으로 보인다
  - [ ] 판정에 쓰는 카탈로그 칸 이름 기준으로 `FIELD_LABELS`를 맞춘다(소득·자산·자동차·주택 등)
  - [ ] 이름표가 없는 칸이 와도 칼럼 키를 보여 주지 않는다
  - [ ] 예·아니요만 나오는 줄이 무슨 뜻인지 알 수 있게 문구를 고친다
  - [ ] 「내 예」가 사용자의 실제 답과 맞는지 재현 계정의 A3 응답으로 확인한다. 다르면 판정 쪽 담당자와 원인을 확인한다
  - [ ] labels 테스트를 추가한다
  - [ ] 빌드·테스트, 리뷰와 develop Merge, 결과 문서 작성

## 왜 필요한가

조건을 펼치면 `owns_house  아니요 · 내 예`처럼 칼럼 키가 그대로 보인다. `ConditionDetails`가 `parts`를 그릴 때 `subjectLabel`에 `part.field`를 넘겨서, `FIELD_LABELS`에 없는 칸은 키가 대체값으로 나간다. 칸 이름을 더해도 목록은 계속 빠질 수 있으므로, 대체값 자체를 없앤다.

## 전제 — -481과 겹치는 부분

-481이 `labels.ts`의 `FIELD_LABELS`에 소득·자산·자동차 칸을 이미 더했고 develop에 머지됐다. 이 브랜치는 그 위에서 시작한다.

## 할 일 — 파일 단위

- `frontend/src/features/announcementDetail/conditionFields.ts`(새 파일): `labels.ts`의 `FIELD_LABELS`를 옮기고 문구표를 둔다. 표가 길어 `labels.ts`와 나눈다.
- `frontend/src/features/announcementDetail/labels.ts`
  - `FIELD_LABELS`에 -481에 없는 칸을 더한다.

    | 묶음 | 칸 → 이름 |
    | --- | --- |
    | 주택 | `owns_house` 주택 소유, `spouse_owns_house` 배우자 주택 소유, `co_registered_parents_owns_house` 부모 주택 소유, `co_registered_members_owns_house`·`household_member_owns_house` 세대원 주택 소유, `supported_ascendant_owns_house` 직계존속 주택 소유 |
    | 합계 계산 칸 | `household_monthly_income` 세대 소득, `parents_monthly_income` 부모 소득, `household_total_assets` 세대 자산, `parents_total_assets` 부모 자산, `household_car_value` 세대 자동차, `parents_car_value` 부모 자동차, `household_size` 세대원 수 |
    | 나머지 카탈로그 칸 | `column-catalog.json`(1.2.0) 칼럼 전체를 넣는다. 이름은 카탈로그 `name`을 56px 칸에 맞게 줄인다. 이름이 없는 계산 칸은 `derived_from`과 추가 질문 `label`을 보고 쓴다. 세대원 행 칸(`household_members[].x`)은 엔진이 보내는 `x`로 넣는다 |

  - `BOOLEAN_FIELD_COPY`를 새로 만든다. 예·아니요 칸 104개(카탈로그 BOOL 66개와 타입이 비어 있는 결격·계산·절차 칸)의 문구표다. 칸마다 유형 하나를 고른다.

    | 유형 | 칸 예 | 기준 | 내 답변 |
    | --- | --- | --- | --- |
    | 보유 | `owns_house`, `has_children` | 있어야 해요 / 없어야 해요 | 있음 / 없음 |
    | 해당 | `is_university_student`, `is_near_poor` | 해당해야 해요 / 해당하지 않아야 해요 | 해당 / 해당 아님 |
    | 칸 전용 | `is_household_head` | 세대주여야 해요 / 세대원이어야 해요 | 세대주 / 세대원 |

  - `getComparisonText`가 예·아니요 칸의 문구를 만든다. 비교가 하나인 줄, 유형 구분 줄, 순위 줄, `parts` 줄이 모두 이 함수를 쓰므로 한 번에 바뀐다.
    - `noticeText`는 `없어야 해요`, `userText`는 `있음`이다. 문구표에 없는 칸은 지금처럼 `아니요`·`예`다.
    - `!=`와 예·아니요가 함께 오면 뒤집어서 쓴다. `!= true`는 「아니요」다.
    - 숫자·코드 값의 표기는 지금 문구를 유지한다.
  - `getComparisonPartLine(part)`를 새로 만든다. `parts` 줄의 이름과 값을 돌려준다.
    - 이름표가 없는 칸의 줄 이름은 「기타 기준」이다. 카탈로그에 칸이 늘어날 때를 대비한 대체값이다.
    - 예·아니요 칸의 값은 `없어야 해요 · 내 답변 있음`이고, 내 값이 없으면 `없어야 해요`다.
    - 문구표에 없는 예·아니요 칸의 값은 `공고 기준 아니요 · 내 답변 예`다.
    - 숫자·코드 값 줄의 값은 `3,708만 원 이하 · 내 정보 1,000만 원`이다.
- `frontend/src/features/announcementDetail/components/eligibility/ConditionDetails.tsx`: `parts` 줄이 `getComparisonPartLine`을 쓰게 한다. `subjectLabel: part.field`를 지운다.
- `frontend/src/features/announcementDetail/labels.test.ts`: 주택 칸 이름, 이름표가 없는 칸, 문구표 유형별 문구, 문구표에 없는 칸, `!=`, 내 값 없음, 숫자 줄을 시험한다.

## 검증 — 단계 → 확인 방법

- 문구·대체값 → `npx jest`에서 labels 시험 통과
- 타입·형식 → `npx tsc --noEmit`, `npx prettier --check .`, `npx expo lint`
- 화면 → mock에 임시 `parts` 줄을 넣어 펼친 모습과 줄바꿈을 확인하고 되돌린다. mock에는 지금 `parts` 줄이 없다. 줄 이름 칸이 56px이라 긴 이름은 두 줄로 내려간다.
- 칸 누락 → 카탈로그 칸 키와 `FIELD_LABELS`·`BOOLEAN_FIELD_COPY` 키를 한 번 대조하고 결과를 결과 문서에 적는다. FE CI는 `frontend/` 안에서 돌아서 BE 카탈로그를 읽는 시험은 넣지 않는다.
- 「내 예」 → 코드 경로는 확인했다. `parts`의 `owns_house`는 본인 칸 비교뿐이고, 세대 전원 무주택은 `quantify`라 `parts`에 나오지 않으며, 예·아니요 칸을 `agg`로 읽으면 값이 비어 `내 예`가 될 수 없다. 저장된 5-1 답은 뒤집히지 않고 `true` → 「예」로 온다. 남은 확인은 `qx05`의 저장된 5-1 답이 「네, 있어요」인지 하나다. 「아니요, 없어요」면 재현님과 원인을 확인하고, 판정 수정이 필요하면 이 티켓과 나눈다.

## 하지 않을 것

- 옛 칸 이름(`total_asset` 등) 삭제. mock과 `legacy_fields.py`가 쓰고 있어 -415에서 함께 정리한다.
- 코드 값 표기(`VALUE_LABELS`에 없는 값이 그대로 보이는 문제) 수정.
- BE `AskFieldLabeler`의 칸 키 대체값 수정. 같은 모양의 문제지만 BE 코드이고 이 조건 상세 줄과 경로가 다르다.
- 확인 필요 조건의 사유별 표시(-486).
- 판정 엔진·API 응답 변경.

## 열린 질문

- `qx05`의 저장된 5-1 답. 저장소에는 없는 값이라 프로필 화면이나 개발 DB에서 확인해야 한다.
