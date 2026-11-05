# 376 중복신청 안내 — 프런트엔드 전달 사항

- 대상: 홈 카드, 07 목록, 07-6 상세, 02 공고 상세의 중복신청 안내
- 티켓: [S15P31A303-376](https://ssafy.atlassian.net/browse/S15P31A303-376), 후속 [S15P31A303-333](https://ssafy.atlassian.net/browse/S15P31A303-333)
- 상세 계약: [FE-BE API 명세](notice-analysis-api.md) B1, B14, B15
- 상태: 백엔드 브랜치 구현. 이번 작업에서 프런트엔드 파일은 수정하지 않았다.

## 머지 영향

**홈 카드를 먼저 고쳐야 한다.** B1 `multipleApplicationNotice`에서 `message`가 사라지고 실제 값이 내려오기 시작한다. FE가 반영하기 전까지 안내가 있는 카드에는 「중복신청 안내」 제목과 「제한 내용 확인」만 있고 문장이 비어 보인다.

고칠 곳: `frontend/src/features/home/types.ts`, `api.ts`, `mocks.ts`, `components/MyApplicationCard.tsx`, `api.applications.test.ts`.

## 달라진 점

1. 안내 문장을 FE가 만든다. BE는 `message` 대신 문형 코드 `wording`과 값을 내린다. 02와 카드는 같은 판단이어도 문장이 달라서다([ADR 0013](../../backend/docs/adr/0013-multiple-application-wording-owner.md)).
2. 07·07-6은 새 B15 `GET /me/housing-applications/multiple-application-notices`를 부른다. 파라미터는 없다. 07은 `applicationId`로 카드에 나눠 붙이고, 07-6은 자기 기록의 항목만 쓴다.
3. 카드에는 기록별 첫 항목을 한 줄로 표시한다. 서버가 지금 신청 불가를 먼저 정렬한다. 홈 B1은 이미 한 건만 내려준다.
4. B15·B14가 실패하면 안내 줄만 숨기고 화면은 유지한다. B1은 실패하면 `multipleApplicationNotice`가 `null`이다.
5. 빈 목록과 `null`은 제한이 없다는 뜻이 아니다. 제한 없다는 문구를 만들지 않는다.
6. 모르는 `wording`을 받으면 안내 줄만 숨긴다.

## 응답 항목

B1 `multipleApplicationNotice`, B14·B15 `items[]`가 같은 모양이다.

```json
{
  "applicationId": "1024",
  "restrictionId": "DX-M08-01",
  "restrictionCode": "DOC_SUBMITTED",
  "label": "CURRENT_RESTRICTION",
  "wording": "RESTRICTED",
  "sourceNoticeId": "N-M08",
  "sourceNoticeName": "제주 청년매입",
  "releaseEvent": "ANNOUNCEMENT",
  "releaseDate": "2026-12-14",
  "regionCheckRequired": false,
  "sameTypeNames": ["청년 매입임대", "든든전세주택"]
}
```

- `label`: `CURRENT_RESTRICTION` 지금 신청 불가, `FUTURE_IMPACT` 앞으로 영향, `STATUS_CHECK` 상태 확인.
- `sameTypeNames`: 기획의 "동일 유형:" 범위 줄. 비어 있으면 줄을 숨긴다. 표시명은 공급유형명 그대로라 기획 예시("청년·신혼Ⅰ·Ⅱ·든든전세")보다 길 수 있다.
- 근거 보기: `GET /notices/{sourceNoticeId}/evidences?subjectType=DUPLICATE_RESTRICTION&subjectId={restrictionId}`.

## 카드 문장 초안

카드는 그 공고 자신의 안내라 공고명을 문장에 넣지 않았다. 최종 카피는 화면 작업에서 정한다. 02 문장 예는 [API 명세](notice-analysis-api.md)의 「중복신청 안내의 문형 코드」에 있다.

| `wording` | 문장 |
| --- | --- |
| `WILL_RESTRICT` | 서류를 내면 {시점}까지 동일 유형 공고에 신청할 수 없게 돼요 |
| `MAY_RESTRICT` | 서류를 내면 {시점}까지 동일 유형 공고 신청이 제한될 수 있어요 |
| `RESTRICTED` | {시점}까지 동일 유형 공고에 신청할 수 없어요 |
| `MAY_BE_RESTRICTED` | 공고 규정에 따라 {시점}까지 동일 유형 공고 신청이 제한될 수 있어요 |
| `STATUS_UNKNOWN` | 서류를 냈거나 예비·당첨 상태라면 동일 유형 공고 신청이 제한될 수 있어요 · 상태 등록하기 |
| `RESULT_CHECK` | 아래 표 |

| `releaseEvent` | {시점} | `RESULT_CHECK` 문장 |
| --- | --- | --- |
| `ANNOUNCEMENT` | 12.14 발표. 날짜가 없으면 발표 | 발표가 났을 수 있어요 · 결과 등록 |
| `DOC_SUBMIT_END` | 12.10 서류제출 종료. 날짜가 없으면 서류제출 종료 | 서류제출 기간이 끝났을 수 있어요 · 상태 등록 |
| `STATUS_END` | 계약하거나 지위가 끝날. 날짜를 쓰지 않는다 | 예비자 지위가 끝났을 수 있어요 · 상태 등록 |

`regionCheckRequired`가 `true`면 " · 적용 지역을 확인해 주세요"를 붙인다.

## 삭제 해제 문구

"서류제출 마감 전 신청서 삭제 시 해제"는 FE에서 넣을지 정한다. 공고별 값이 필요 없어 BE는 내려주지 않는다.

- 공고 30개 조사에서 서류제출 제한이 있는 8개 공고에 모두 같은 조항이 있었다. `restrictionCode`가 `DOC_SUBMITTED`일 때 표시할 수 있다.
- 조사 범위 밖의 공고까지 보장하지는 않는다.
- 서울 신혼Ⅰ처럼 삭제 마감이 시각까지 정해진 공고가 있어 "당일까지"라고 쓰지 않는다.
- 앱 기록 삭제가 아니라 LH에 낸 신청서 삭제다.
