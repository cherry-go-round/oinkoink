# S15P31A303-762 — 잘못 적재한 공고를 숨김 처리해 서비스에서 내리기

## 1. 머리말

- 티켓: [S15P31A303-762](https://ssafy.atlassian.net/browse/S15P31A303-762)
- 브랜치: `feat/S15P31A303-762-hide-notice`
- 계획서: [S15P31A303-762-hide-notice.md](../../plan/backend/S15P31A303-762-hide-notice.md)
- 한 줄 요약: `notice.hidden_at`을 더해, 운영자가 숨긴 공고와 그 공고로 만든 회원 기록을 서비스 조회에서 뺀다. 행은 지우지 않는다.

## 2. 구조

| 위치 | 변경 |
| --- | --- |
| `db/migration/V202611131100__add_notice_hidden.sql` | `notice.hidden_at`, `notice.hidden_reason` 칼럼과 주석 |
| `notice/search/infrastructure/JdbcNoticeListQueryRepository` | 목록·Home·단건·여러 건 조회의 공통 `where`에 `n.hidden_at is null` |
| `notice/search/infrastructure/JdbcApplicationNoticeSearchQueryRepository` | 신청 기록 등록용 공고 검색(건수·목록) |
| `notice/detail/infrastructure/JdbcNoticeQueryRepository`, `JdbcNoticeTrackQueryRepository` | `findCurrentVersion(noticeId)`. 상세 계열 API가 여기서 비면 기존 `NoticeDetailNotFoundException`(404) |
| `notice/bookmark/infrastructure/NoticeBookmarkRepository` | 등록 전 존재 확인·등록·목록·개수 |
| `housingapplication/applicationrecord/infrastructure/JdbcApplicationRecordQueryRepository` | 진행 중 요약·기록 목록·단건 |
| 같은 패키지 `JdbcClosedApplicationQueryRepository`, `JdbcRestrictionMatchQueryRepository` | 판정에 싣는 종료 목록, 중복 신청 대조·입주 영향 신호 |
| 같은 패키지 `JdbcActiveApplicationNoticeQueryRepository`, `JdbcAffectedApplicationCountQueryRepository` | 진행 중 공고 id, 저장 전 확인의 영향 공고 수 |
| `housingapplication/wishlist/infrastructure/JdbcHouseLikeQueryRepository` | 찜 목록 |
| `notification/deadline/infrastructure/JdbcDeadlineTargetQueryRepository` | 마감 알림 대상 |
| `test/.../notice/search/infrastructure/HiddenNoticeQueryTest` | 위 조회를 숨기기 전·후·되돌린 뒤로 확인 |
| `backend/README.md` 「공고 숨김」 | 숨기기·되돌리기 SQL, 빠지는 곳·남는 것 |
| `docs/api/notice-analysis-api.md` 변경 이력 | 11/13 운영자가 숨긴 공고(-762) |

## 3. 코드

- 숨김 여부는 `hidden_at is null` 하나로 판단한다. 불리언을 따로 두지 않아 「언제 숨겼는지」가 같이 남고 값이 어긋날 일이 없다.
- 공개 차수·판정 기록 보존 트리거와 `RESTRICT` FK는 그대로 둔다. 공고를 지우지 못하는 것은 보존 설계의 결과라 그 설계를 건드리지 않고 조회 쪽에서 뺐다.
- 신청 기록 조회는 `left join housing.notice n`이라, `where`에 `n.hidden_at is null`만 더해도 공고 없는 직접 입력(MANUAL) 기록은 `n`이 비어 그대로 남는다. 반복을 줄이려고 `JdbcApplicationRecordQueryRepository`에 `VISIBLE` 상수를 두었다.
- 공고 조인이 없던 쿼리(`JdbcActiveApplicationNoticeQueryRepository`, `JdbcAffectedApplicationCountQueryRepository`, `JdbcDeadlineTargetQueryRepository`)는 `join housing.notice`를 더했다. LINKED 기록이나 `notice_id is not null`만 보던 쿼리라 inner join으로 결과 행이 늘거나 MANUAL이 새로 빠지지 않는다. 마감 알림의 `notice_id is not null`은 join이 대신한다.
- 상세는 `service_notice_id`로 들어오는 진입점(`findCurrentVersion`)만 막았다. 버전 id로 읽는 내부 조회는 이미 걸러진 공고·기록에서만 불리므로 그대로 두었다.
- 바꾸지 않은 것: `JdbcNoticeRecordCountQueryRepository`(이미 걸러진 공고 id만 받음), `JdbcApplicationRecordWriter.findRecord`(상태 변경·삭제용, 숨긴 기록은 화면에서 닿지 않음), AI 적재(기존 공고는 `current_notice_version_id`만 바꿔 `hidden_at`이 유지됨, `ai/src/oinkoink_ai/store/notice_store.py` 확인).

### 가독성 검토

- 각 쿼리에 같은 조건 `n.hidden_at is null`을 같은 별칭으로 붙여, 검색 한 번으로 숨김이 걸린 곳을 모두 찾을 수 있다.
- 왜 거르는지는 마이그레이션 주석·`VISIBLE` 상수·`existsNotice` Javadoc에 티켓 번호와 함께 남겼다. 쿼리마다 주석을 반복하지 않았다.
- 한계: 공통 조건을 한 곳에서 강제하지 않는다. 앞으로 공고를 읽는 새 쿼리는 이 조건을 직접 넣어야 한다(README 「공고 숨김」에 빠지는 곳 목록을 둠).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `.\gradlew.bat compileJava compileTestJava checkstyleMain checkstyleTest` | 성공. 처음엔 checkstyle 줄 길이(122자) 1건 → 줄을 나눠 해결 |
| `.\gradlew.bat test --tests "*HiddenNoticeQueryTest"` | 성공. 3개 테스트(숨기기 전·숨긴 뒤·되돌린 뒤) |
| `.\gradlew.bat build` | 성공. 테스트 1684개, 실패·오류·건너뜀 0. `FlywayMigrationTest`가 새 마이그레이션을 적용 |

- 생략·실행 불가 항목과 이유: 계획서의 `bootTestRun` 앱 확인은 하지 않았다. 바뀐 것이 SQL 조건뿐이고 `HiddenNoticeQueryTest`가 실제 PostgreSQL(Testcontainers)에서 같은 Repository를 직접 확인한다. 상세 404는 기존 `NoticeDetailNotFoundException` 경로를 그대로 쓰는 것을 코드로 확인했다.
- 최신 기준 브랜치 반영 여부: 작업 시작 때 `origin/develop`(7aa9da4f)에서 브랜치를 땄고, 현재 HEAD가 이를 포함한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음
- 남은 작업·위험:
  - 새로 공고를 읽는 쿼리를 만들 때 숨김 조건을 빠뜨리면 숨긴 공고가 다시 보인다. 구조로 막지 않는다.
  - AI 배치는 숨긴 공고의 새 정정도 계속 처리해 크레딧을 쓴다. 필요하면 별도 티켓.
  - 숨긴 기록에 대한 상태 변경·삭제 API는 막지 않았다(화면에서 닿을 수 없음).
- 전달 상태: 미커밋·미push. 커밋·push·MR은 각각 확인받는다.
