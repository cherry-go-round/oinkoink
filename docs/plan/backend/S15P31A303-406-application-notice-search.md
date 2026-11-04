# S15P31A303-406 — 신청 기록용 공고 검색 API

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-406
- 브랜치: `feat/S15P31A303-406-application-notice-search`
- 기준 명세: 「신청 기록 등록 (07-3) · API 요약 명세 v0.3 안」(11/04) B8
- 완료 기준:
  - [ ] B8 공고 검색 API (마감·취소 공고 포함, 공고일 최신순·미상 맨 뒤, 페이지네이션)
  - [ ] 검색 대상: 모든 공고 버전 제목·공급기관명·지역명 부분 일치
  - [ ] `recordedCount`가 회원 본인의 기록만 센다
  - [ ] 테스트: 검색 일치·0건 / 빈 검색어 400 / 마감·취소 공고 노출 / 공고일 `null` 정렬 / 정정공고 제목 / 다른 회원 기록 미포함 / 미인증 401

## 왜 필요한가

07-3 ① 「검색」에서 회원이 예전에 신청한 공고를 찾아야 한다. A11 `GET /api/notices`는 마감 후 30일까지만 보이고 접수 상태순으로 정렬하며, 판정·금액까지 모으는 무거운 집계라 신청 기록용 검색에 맞지 않는다. FE 07-3 ①(-205·-207)이 이 API를 기다린다.

## 설계

### API

```
GET /api/me/housing-applications/notice-search?q=&page=&size=
```

명세의 `/me/…` 앞에 저장소 관례대로 `/api`를 붙인다(A21 `/api/me/home/schedules`와 같음). 로그인 필요.

| 파라미터 | 규칙 |
| --- | --- |
| `q` | 필수. 앞뒤 공백을 지우고 비면 400 `VALIDATION_FAILED`. `%`·`_`·`\`는 글자로 찾는다(A11과 같은 이스케이프) |
| `page` | 0 이상, 기본 0 |
| `size` | 1~20, 기본 20. 범위 밖은 400 `VALIDATION_FAILED` |

응답은 명세 B8 그대로다(`ApiResponse.success` 안).

```json
{ "page": 0, "size": 20, "hasNext": false, "totalCount": 1,
  "items": [{ "noticeId": "notice-lh-jeju", "title": "…", "agency": "LH",
    "region": { "nationwide": false, "first": { "province": "제주", "district": "제주시" }, "otherCount": 0 },
    "noticeDate": "2026-10-02", "canceled": false, "recordedCount": 0 }] }
```

### 검색·정렬

전용 SQL 하나로 읽는다. A11 `NoticeListReader.SELECT`는 금액·판정까지 집계해서 재사용하지 않는다. 같은 값을 내는 식은 A11과 맞춘다.

| 항목 | 식 |
| --- | --- |
| 대상 | `housing.notice` 전부. 현재 버전이 없는 공고도 포함(제목은 `n.title`) |
| 검색 | 공고의 **모든 버전** 제목(`notice_version.payload_json->>'title'`)·`n.title`, 공급기관 코드(`n.agency`)와 기관명(아래 표), 현재 버전 모집단위의 지역명·별칭(`region.aliases`) 중 하나라도 `ilike` |
| `title` | `coalesce(현재 버전 title, n.title)`에서 앞의 「[정정공고]」를 뗀다(A21과 같은 정규식) |
| `region` | A11 카드와 같은 `RegionSummary`(전국이면 `nationwide: true`, 지역이 없으면 `null`, 코드순 첫 지역 + 나머지 수) |
| `noticeDate` | 현재 버전 `notice_date`. 없으면 `null`(수집일로 채우지 않음) |
| `canceled` | 현재 버전 `post_status = 'CANCELLED'`(A11과 같음) |
| 정렬 | `notice_date desc nulls last, notice_id desc`(같은 날 순서 고정) |
| 페이지 | SQL `limit size+1 offset page*size`로 `hasNext`, `count(*)`로 `totalCount` |

기관명 대응(기관 코드는 LH·SH·GH 세 개, A11 필터와 같음):

| 코드 | 검색되는 이름 |
| --- | --- |
| LH | LH, 한국토지주택공사 |
| SH | SH, 서울주택도시공사 |
| GH | GH, 경기주택도시공사 |

### `recordedCount`와 모듈 경계

신청 기록 수는 housingapplication 모듈의 값이라 notice SQL에서 신청 기록 테이블을 직접 읽지 않는다. -374(`ActiveApplicationNoticeQuery`)와 같은 방식으로 housingapplication에 공개 application 계약을 하나 두고 notice가 소비한다.

```java
// housingapplication/application/NoticeRecordCountQuery.java
/** 회원이 공고별로 남긴 신청 기록 수. LINKED만, 종료(is_completed) 기록 포함. 기록이 없는 공고는 키가 없다. */
public interface NoticeRecordCountQuery {
    Map<Long, Integer> countByNoticeIds(long memberId, Collection<Long> noticeIds);
}
```

검색 결과 페이지의 공고 내부 id만 넘겨 한 번에 센다. 같은 공고의 기록 여러 건은 모두 센다(v0.3은 재등록을 막지 않음).

### 배치

검색은 공고를 읽는 일이라 notice 모듈에 둔다. 경로가 `/me/housing-applications/…`여도 A21(`/api/me/home/schedules`)처럼 notice가 HTTP를 맡고 housingapplication 계약을 쓴다.

## 할 일 — 파일 단위

경로의 `…/`는 `backend/src/main/java/com/oinkoink/domain/`다.

- `…/housingapplication/application/NoticeRecordCountQuery.java`: 위 계약
- `…/housingapplication/infrastructure/JdbcNoticeRecordCountQuery.java`: `select notice_id, count(*) … where member_id = :memberId and registration_kind = 'LINKED' and notice_id in (:noticeIds) group by notice_id`. 빈 목록이면 SQL 없이 빈 맵
- `…/notice/infrastructure/ApplicationNoticeSearchReader.java`: 검색·정렬·페이지 SQL과 행 매핑(내부 id·서비스 id·제목·기관·공고일·취소·지역 목록·전국 여부)
- `…/notice/application/ApplicationNoticeSearchService.java`: 입력 정리(trim), 리더 호출, `recordedCount` 합치기, 제목 접두어 제거, `RegionSummary` 조립
- `…/notice/application/ApplicationNoticeSearchResponse.java`: 응답 record(`page`·`size`·`hasNext`·`totalCount`·`items[]`). `region`은 기존 `NoticePageResponse.RegionSummary` 재사용
- `…/notice/application/NoticePageAssembler.java`: A11의 지역 요약 식을 위 서비스와 함께 쓰도록 지역 목록 → `RegionSummary` 정적 메서드로 꺼낸다(동작 변화 없음)
- `…/notice/presentation/ApplicationNoticeSearchApi.java`·`ApplicationNoticeSearchController.java`·`ApplicationNoticeSearchExamples.java`: `@NotBlank q`, `@Min(0) page`, `@Min(1) @Max(20) size`. 검증 실패는 전역 처리기가 `VALIDATION_FAILED`로 답한다
- `…/notice/README.md`·`…/housingapplication/README.md`(없으면 `…/README.md`의 해당 줄): 새 클래스·계약 기록
- `docs/api/notice-analysis-api.md`: B8을 목록·본문에 추가(경로 `/api` 포함, 기관명 대응, 정렬 동점 규칙)
- 테스트(`backend/src/test/...`):
  - `src/test/resources/notice/application-notice-search-fixture.sql`: 기존 `sample-notices.sql` 위에 마감·취소·공고일 없음·정정(버전 2, 옛 제목으로만 일치)·지역 별칭 공고, 신청 기록(본인 LINKED 2건(종료 1건), 남의 기록, MANUAL)
  - `ApplicationNoticeSearchServiceTest`(Testcontainers): 제목·옛 버전 제목·기관명·지역명 일치, 0건, 마감·취소 노출, 공고일 `null` 맨 뒤·동점 순서, 정정 접두어 제거, 페이지·`hasNext`·`totalCount`, `recordedCount`(본인만·종료 기록 포함·MANUAL 제외), `%` 글자 검색
  - `ApplicationNoticeSearchControllerTest`(WebMvc): JSON 모양, 빈·공백 `q` 400, `size` 21 400, 미인증 401
  - `OpenApiDocumentationTest`: 경로 수·요약 갱신

## 검증 — 단계 → 확인 방법

- `backend/`에서 `.\gradlew.bat build`(Docker Desktop 켬, Checkstyle·NullAway·테스트 포함) → 성공, 실패 0
- 가독성·메서드 네이밍 지침에 맞춰 선언·생성·사용부를 검토하고 결과 문서에 따로 적는다
- 로컬 서버에서 QA 계정으로 `GET /api/me/housing-applications/notice-search?q=제주` 호출 → 200, 정렬·`recordedCount` 확인(신청 기록 데이터가 없으면 0)

## 하지 않을 것

- A11 `GET /api/notices` 동작 변경(지역 요약 식을 꺼내는 것 외)
- 모집단위 이름·주택 주소 검색(A11에는 있음). 명세 B8의 검색 대상은 제목·기관명·지역명이다
- 신청 기록 등록·B9(-310·-241), FE 연동
- 결과 0건 화면·「기록함」 표시(FE)

## 열린 질문

1. **B8을 따로 둘지, A11에 합칠지**(명세 `검토 필요`): 따로 둔다(추천). A11은 마감 30일 제한·접수 상태 정렬·판정 집계가 기본이라 파라미터로 끄면 분기가 늘고, A11 응답 모양(`NoticePageResponse`)과 B8 모양도 다르다.
2. **기관명 검색**: 위 표처럼 코드와 정식 이름을 고정 대응한다(추천). 기관명 테이블이 없어서 코드만 찾으면 「한국토지주택공사」로 검색되지 않는다.
3. **검색 대상 지역**: 현재 버전 모집단위의 지역만 본다(추천, A11과 같음). 정정으로 지역이 바뀐 옛 버전 지역까지는 찾지 않는다.
