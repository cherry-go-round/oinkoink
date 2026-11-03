# S15P31A303-357 — 공고 선정 방식 조회 API (A5)

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-357
- 브랜치: `feat/S15P31A303-357-selection-methods` (develop `943e539`에서 분리)
- 완료 기준:
  - [ ] A5 API가 명세 A5 응답 모양으로 동작
  - [ ] 테스트 작성·통과, FE 선정 방식 영역이 실 API로 표시

티켓 본문의 「로그인 불필요」는 지금 명세(로그인 필요, `/api/notices/**` 인증)와 다르다. 명세를 따른다.

### 명세 재점검 (Drive 「FE-BE API 명세서(11/02)」, 노션 최종 수정 11/02 16:23)

- A5 응답 모양·칸 이름은 저장소 명세와 같다.
- 차이 하나: 노션 A5 표는 `shortfallTransferTrackId`를 「v1은 항상 `null`」로 적었고, 노션 결정 목록(재현과 정한 부분)과 저장소 명세는 「추출이 `AT-…` id를 채우면 BE가 `trackId`로 바꿈, 그전엔 `null`」이다. 열린 질문 3으로 둔다.
- 「나중에 새로 정할 것」의 `stepCodes`가 원문 순서인지(AI 확인)는 그대로 열려 있다. BE는 추출 순서를 바꾸지 않고 내린다.

## 왜 필요한가

FE 「내 분석」 선정 방식 영역(`ranking/SelectionMethodSteps` 등)이 A5를 부르도록 연동돼 있다(지금은 목 응답). 공고에서 추출한 `selection_method`를 신청 구분별로 코드·원문 그대로 내린다. 판정 API는 부르지 않는다.

## 데이터

| 칸 | 출처 |
| --- | --- |
| `noticeId`·`noticeDate` | 현재 공고 버전(-299 `NoticeQuery.findCurrentVersion`) |
| `tracks[]` | 현재 버전·차수의 `notice_revision.supporting_objects_json.selection_method`(신청 구분당 1행). 순서는 추출 순서 |
| `trackId` | `selection_method.apply_track_id`(추출 id = A1 `trackId`) |
| `stepCodes` | `steps` 그대로. 고정 8개 밖의 값이 오면 `OTHER`(추출이 이미 바꾸지만 한 번 더) |
| `rankLevels[]` | 같은 신청 구분의 `assessment_rule` 중 `effect.kind = ASSIGN_RANK`. `effect.value`(순위)별로 묶고 순위 오름차순, 묶음 안은 `source_order` 순. `labels`는 규칙 `source_label` |
| `tieBreakerSourceText` | `tie_breaker` 원문 |
| `priorityRatio` | `priority_ratio`(추출 지시상 % 숫자, 예: 30). 없으면 `null` |
| `shortfallTransferTrackId` | `shortfall_transfer_track_id`(추출 `AT-…` id). 같은 버전 신청 구분에 있으면 그대로, 없거나 비면 `null` |
| `waitlistValidity` | `waitlist_validity {value, unit, start_event}` → `{value, unit, startEvent}`. 없으면 `null` |
| `evidenceCount` | `selection_method.evidence_clause_ids` 수 |

- 규칙은 판정용이라 -299에서 「Java가 읽지 않는다」고 했지만, A5는 명세상 순위 원문 표기가 필요해 `ASSIGN_RANK` 규칙의 표시 칸(순위·원문·순서·신청 구분)만 읽는다. 조건식은 읽지 않는다.
- 공개 차수가 없으면(분석 전) `tracks: []`. 없는 공고는 404 `NOTICE_NOT_FOUND`.

## 할 일 — 파일 단위

- `notice/application/NoticeQuery`·`notice/infrastructure/JdbcNoticeQuery`: `findSelectionMethods`(보조 객체), `findRankRules`(`ASSIGN_RANK` 규칙 표시 칸)
- `notice/application/NoticeSelectionService`, `SelectionMethodsResponse`
- `notice/presentation/NoticeDetailApi`·`NoticeDetailController`·`NoticeDetailExamples`: `GET /api/notices/{noticeId}/selection-methods`(열린 질문 1)
- 테스트:
  - DB(`sample-notices.sql`): 제주(단계 RANK·POINTS·LOTTERY, 1순위 규칙 3개 묶음·2·3순위), 전세임대(ELIGIBILITY·UNTIL_QUOTA, 1순위 3개), SH(신청 구분 2개), 없는 공고 404
  - 단위(가짜 조회): 목록 밖 단계 → `OTHER`, 예비입주자 기간, 전환 대상 있음/다른 버전 id면 `null`
  - 컨트롤러: JSON 모양, 404, 잘못된 id 400. `OpenApiDocumentationTest` 경로 수 15 → 16
- `notice/README.md`, 명세 A5 「BE 구현(-357)」

## 검증 — 단계 → 확인 방법

- `./gradlew build`(`backend/`, Docker Desktop 켬)
- 가독성 지침 검토를 결과 문서에 따로 적음
- FE 실 API 표시: 로그인 회원이 필요해 못 하면 이유를 적음

## 하지 않을 것

- A1 `autoTransferTrackId`(`rejected_transfer_track_id`) 연결: -355 코드다. 같은 방식으로 이제 이을 수 있지만 범위 밖이라 결과 문서에 후속으로 남긴다
- 선정 방식 근거 열기(A8 `SELECTION_METHOD`, -301)
- `rank_mode`·`points_max` 등 명세에 없는 칸

## 열린 질문

11/03 사용자 확인: 1·2·3 모두 추천안(A)으로 진행.

1. **경로를 어디에 둘지**

   | 선택지 | 내용 | 장단점 |
   | --- | --- | --- |
   | A(추천) | 공고 상세 API(`NoticeDetailApi`·Controller)에 메서드 하나를 더하고, 조립은 새 `NoticeSelectionService`로 | 같은 `/api/notices/{noticeId}/…` 묶음이라 Swagger 태그가 같다. 300줄이 넘은 `NoticeDetailService`를 더 키우지 않는다 |
   | B | 새 `SelectionMethodApi`·Controller | 파일이 더 늘고 공고 상세 404 처리기를 하나 더 둬야 한다 |
   | C | `NoticeDetailService`에 메서드 추가 | 파일이 하나지만 이미 긴 서비스가 더 길어진다 |

2. **`noticeDate`가 없을 때**: 원문에서 공고일을 못 찾으면 `null`이에요. FE 타입은 `string`(null 불가)이라 A14·A17처럼 `null`로 두고 결과 문서에 FE 타입 차이로 적을게요(추천). 다른 값(수집일 등)으로 채우지 않아요.
3. **`shortfallTransferTrackId` 연결**

   | 선택지 | 내용 | 장단점 |
   | --- | --- | --- |
   | A(추천) | 추출 `shortfall_transfer_track_id`가 같은 버전 신청 구분에 있으면 그대로(추출 id = A1 `trackId`), 아니면 `null` | 노션 결정 목록·저장소 명세대로. 추출이 채우는 날(337 재적재 뒤) 코드를 다시 고칠 필요가 없다. 지금 데이터로는 늘 `null`이라 노션 표 「v1은 항상 null」과도 실제 응답은 같다 |
   | B | 늘 `null` | 노션 A5 표 문구 그대로. 추출이 채운 뒤 BE를 다시 고쳐야 한다 |
