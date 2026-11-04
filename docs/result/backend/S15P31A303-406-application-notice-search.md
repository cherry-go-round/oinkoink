# S15P31A303-406 — 신청 기록용 공고 검색 API

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-406
- 브랜치: `feat/S15P31A303-406-application-notice-search`
- 계획서: [S15P31A303-406-application-notice-search.md](../../plan/backend/S15P31A303-406-application-notice-search.md)
- 한 줄 요약: `GET /api/me/housing-applications/notice-search`(B8)를 만들었다. 마감·취소 공고까지 공고일 최신순으로 찾고, 공고마다 회원 본인의 신청 기록 수를 붙인다.

## 2. 구조

경로의 `…/`는 `backend/src/main/java/com/oinkoink/domain/`다.

| 위치 | 새로 만듦·바꿈 | 내용 |
| --- | --- | --- |
| `…/housingapplication/application/NoticeRecordCountQuery` | 새로 만듦 | 공고별 신청 기록 수 공개 계약 |
| `…/housingapplication/infrastructure/JdbcNoticeRecordCountQuery` | 새로 만듦 | 위 계약의 SQL(`LINKED`만, 종료(`is_completed`) 기록 포함) |
| `…/notice/infrastructure/ApplicationNoticeSearchReader` | 새로 만듦 | 검색·정렬·페이지 SQL과 행 매핑 |
| `…/notice/application/ApplicationNoticeSearchService`·`ApplicationNoticeSearchResponse` | 새로 만듦 | 제목 접두어 제거, 지역 요약, 기록 수 결합. 응답 record |
| `…/notice/application/NoticePageAssembler` | 바꿈 | 지역 요약 식을 `summarizeRegions(regions, nationwide)`로 꺼냄. A11 동작은 같음 |
| `…/notice/presentation/ApplicationNoticeSearch{Api,Controller,Request,Examples}` | 새로 만듦 | HTTP 계약·입력 검증·OpenAPI 예시 |
| `…/notice/README.md`, `…/README.md` | 바꿈 | 새 클래스와 계약 기록 |
| `docs/api/notice-analysis-api.md` | 바꿈 | -317이 넣은 공식 B8 섹션에 「BE 구현(-406)에서 정한 것」 표를 더하고 `recordedCount` 설명을 `is_completed` 기준으로 고침 |
| 테스트 | 새로 만듦·바꿈 | `ApplicationNoticeSearchServiceTest`(Testcontainers), `ApplicationNoticeSearchControllerTest`(WebMvc), `OpenApiDocumentationTest` 경로 수 27 → 28 |

## 3. 코드

- **전용 SQL**: A11 `NoticeListReader.SELECT`는 금액·호수·판정 재료까지 모으고 결과를 메모리에서 거르고 정렬한다. B8은 제목·기관·공고일·취소·지역만 필요하고 기간 제한이 없어 대상이 계속 늘어나므로, SQL 하나로 `count(*)`와 `order by … limit/offset`을 처리한다. 제목·공고일·취소·지역 식은 A11과 같게 맞췄다.
- **검색 조건**: 모든 공고 버전 제목(`history.titles`)과 `n.title`, 기관 코드, 기관 정식 이름(`case n.agency when 'LH' then '한국토지주택공사' …`), 현재 버전 지역 별칭 중 하나라도 `ilike`로 일치하면 찾는다. `%`·`_`·`\`는 A11과 같은 방식으로 이스케이프한다.
- **정렬**: `v.notice_date desc nulls last, n.notice_id desc`. 공고일이 같으면 나중에 들어온 공고가 먼저 오도록 고정했다.
- **모듈 경계**: 신청 기록 수는 housingapplication의 값이라 notice SQL에서 `housing_application_record`를 읽지 않는다. -374 `ActiveApplicationNoticeQuery`와 같은 방식으로 공개 계약을 두고, 검색 결과 페이지의 공고 id만 넘겨 한 번에 센다(N+1 없음).
- **입력 검증**: `ApplicationNoticeSearchRequest`의 `@NotBlank`·`@Size(max = 200)`·`@Min`·`@Max`를 쓴다. 실패하면 전역 처리기가 400 `VALIDATION_FAILED`로 답한다. 기존 A11 요청(`NoticeSearchRequest`)과 같은 방식이다.

### 가독성 검토

- `Row`는 같은 타입이 반복되는 값(문자열 4개, boolean 2개)이 있지만 최상위 값이 8개다. 생성부(`toRow`)는 컬럼 순서대로 한 줄에 하나씩 두었고, record Javadoc에 null·기준을 적었다. 묶음 record를 만들 만큼 함께 쓰이는 묶음이 없어 나누지 않았다.
- 지역 요약은 `NoticePageAssembler`에 그대로 두고 식만 꺼냈다. A11과 B8이 같은 식을 쓴다는 것을 메서드 하나로 보이게 했다. 대가로 `region(Card)`가 한 줄 위임 메서드가 되었다.
- 서비스의 공개 메서드는 검색 → 기록 수 → 카드 조립 → `hasNext` 순서로 읽힌다.
- 남은 한계: SQL 문자열 안의 기관명 대응은 A11 기관 필터(`Set.of("LH", "SH", "GH")`)와 따로 있다. 기관이 늘면 두 곳을 함께 고쳐야 한다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew compileJava` (NullAway 포함) | 성공 |
| `./gradlew test --tests '*ApplicationNoticeSearch*' --tests '*OpenApiDocumentationTest' --tests '*NoticeListReaderTest'` | 성공. 서비스 6·컨트롤러 8·OpenAPI 3·A11 리더 37건 |
| `./gradlew build` 1차 | 실패. `checkstyleTest`가 테스트 파라미터 이름 `q`(두 글자 미만)를 지적 → `keyword`로 바꿈 |
| `./gradlew build` 2차 (Docker 29.7.2) | 성공. 테스트 415건, 실패·건너뜀 0 |
| `postman collection run` (로컬 `bootTestRun` 18081, 샘플 공고 3건·qx15 기록 1건) | 성공. 요청 9·검증 18, 실패 0, exit 0. 로그인→검색·기관명·정렬·페이지·0건·400·401 |
| rebase 후 `./gradlew build` 3차 (-375 머지분 반영) | 성공. 테스트 420건, 실패·건너뜀 0 |

서비스 테스트(실제 DB와 실제 JWT)로 확인한 것:

- 마감(2020년)·취소 공고가 나온다
- 공고일 최신순이고, 공고일이 없는 공고는 맨 뒤다
- 옛 버전 제목으로 찾으면 현재 제목이 「[정정공고]」 없이 나온다
- 기관 정식 이름과 지역명으로 찾힌다
- 페이지·`hasNext`·`totalCount`가 맞다
- `%`는 글자로 찾는다. 결과가 0건인 경우도 확인했다
- `recordedCount`는 본인 기록 2건(종료 목록으로 옮긴 `is_completed` 1건 포함)만 센다. 남의 기록과 직접 입력 기록은 세지 않는다
- 빈 검색어는 400 `VALIDATION_FAILED`, 토큰이 없으면 401이다

컨트롤러 테스트로 확인한 것: 응답 JSON 모양, 기본 페이지 값, 빈·공백 `q`와 `q` 누락, `size` 0·21, `page` -1이 모두 서비스 호출 전에 400이다.

- 생략·실행 불가 항목과 이유:
  - 계획서의 「로컬 서버에서 QA 계정으로 호출」은 위 Postman 실행으로 했다. 다만 샘플 공고가 모두 게시 중·버전 1개라 마감·취소·정정·공고일 없음은 Postman으로는 확인하지 않았고 통합 테스트에서만 확인했다. Postman 실행은 -375 반영 전 코드였다.
  - 계획서는 테스트 데이터를 SQL 파일(`application-notice-search-fixture.sql`)로 둔다고 했다. 실제로는 기존 `NoticeListReaderTest`처럼 테스트 안의 도우미 메서드로 넣었다. 시나리오를 정하는 값(공고일·게시 상태·기관)이 테스트 파일 안에서 바로 보이게 하려는 것이다.
  - 공고일이 같은 공고끼리의 순서(내부 id 역순)는 SQL로만 정했고 테스트는 없다.
- 최신 기준 브랜치 반영 여부: push 직전 `origin/develop`에 -375(`8f78795`)가 머지되어 rebase했다. 충돌은 `OpenApiDocumentationTest`(경로 수 28 → 29, A22·B8 둘 다 확인)와 `domain/README.md`(housingapplication 행에 -375·-406 함께 기록)였다. -375가 `CLOSED` 상태를 없애고 종료 여부를 `is_completed`로 나눠서, 테스트 기록 생성과 Javadoc·명세 표현을 맞췄다. 기록 수 SQL은 상태로 거르지 않아 바꾸지 않았다.
- 그 뒤 push 직전에 -317(`c195ee9`, 신청 기록 명세 B1~B13)이 또 머지되어 다시 rebase했다. 처음에 따로 넣었던 B8 섹션·목록 행은 빼고 공식 B8 섹션을 기준으로 했다. -317은 문서만 바꿨고 이 브랜치의 코드·테스트는 3차 빌드와 같아서 빌드는 다시 돌리지 않았다.
- rebase는 작업 트리의 다른 미커밋 변경을 건드리지 않으려고 별도 worktree(`.claude/worktrees/S15P31A303-406`)에서 했다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 공통 완료 기준 「코드 리뷰 및 병합 완료」는 아직이다. 커밋·push·MR 전이다.
  - 나머지 완료 기준(B8 API, 검색 대상, 본인 기록만 세기, 테스트)은 충족했다.
- 남은 작업·위험:
  - 경로는 명세의 `/me/…` 앞에 `/api`를 붙였다. FE(-205·-207)에 이 경로를 알려야 한다.
  - 명세의 「A11과 합칠지」는 따로 두기로 했다(계획서 열린 질문 1). 이 결정과 기관명 대응·입력 검증·동점 정렬은 공식 B8 섹션의 「BE 구현(-406)에서 정한 것」에 적었다.
  - `size`는 1~20만 받는다. 명세에는 최소값이 없지만, 0은 400으로 답하게 했다.
- 전달 상태: 커밋 3개(기능, 문서, -375 반영)를 `origin/feat/S15P31A303-406-application-notice-search`에 push. MR·머지는 아직이다. 머지는 사람이 한다.
