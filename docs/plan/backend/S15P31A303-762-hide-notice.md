# S15P31A303-762 — 잘못 적재한 공고를 숨김 처리해 서비스에서 내리기

## 티켓·완료 기준

- 티켓: [S15P31A303-762](https://ssafy.atlassian.net/browse/S15P31A303-762)
- 브랜치: `feat/S15P31A303-762-hide-notice`
- 완료 기준:
  - [ ] `notice`에 숨김 칼럼을 더하는 마이그레이션
  - [ ] 숨긴 공고가 공고 목록·검색·상세에 나오지 않는다
  - [ ] 숨긴 공고의 신청 기록·북마크·좋아요가 회원 목록에 나오지 않고 마감 알림 대상에서 빠진다
  - [ ] 숨기는 SQL과 되돌리는 SQL을 운영 문서에 남긴다
  - [ ] 백엔드 테스트 통과

## 왜 필요한가

판정을 연 공고는 회원의 판정 기록(`assessment_record`)이 공고 버전·차수를 `ON DELETE RESTRICT`로 참조한다. 공개한 차수와 추출 행은 트리거(`guard_notice_revision`, `guard_extracted_row`)가 삭제를 막는다. 그래서 잘못 적재한 공고를 DB에서 지울 수 없다. 이 보존 설계는 그대로 두고, 공고에 숨김 표시를 해 서비스 조회에서만 뺀다. 회원이 숨긴 공고로 만든 기록도 함께 숨긴다(사용자 결정).

## 핵심 결정

- 칼럼: `notice.hidden_at timestamptz NULL`(NULL이면 보임), `notice.hidden_reason text NULL`(운영 메모). 숨김 여부는 `hidden_at is not null` 하나로 판단한다.
- 행은 지우지 않는다. 판정 기록·신청 기록·북마크·좋아요 행도 그대로 두고 조회에서만 뺀다. 되돌리면 그대로 다시 보인다.
- 숨김은 운영자가 SQL로 한다. 관리자 API·화면은 만들지 않는다.
- AI 적재(`ai/src/oinkoink_ai/store/notice_store.py`)는 기존 공고를 `service_notice_id`로 찾아 `current_notice_version_id`만 바꾼다. 그래서 새 정정 공고가 들어와도 `hidden_at`은 유지된다(코드 확인, 변경 없음).

## 할 일 — 파일 단위

DB

- `backend/src/main/resources/db/migration/V20261113xxxx__add_notice_hidden.sql`: 두 칼럼과 `COMMENT ON COLUMN`을 추가한다. 보이는 공고만 고르는 부분 인덱스가 필요한지는 목록 쿼리 계획을 보고 정한다(기본은 추가하지 않음).

공고 조회(notice 모듈) — 숨긴 공고 제외

- `notice/search/infrastructure/JdbcNoticeListQueryRepository.java`: 홈·공고 탐색 목록
- `notice/search/infrastructure/JdbcApplicationNoticeSearchQueryRepository.java`: 신청 기록 등록 때 쓰는 공고 검색
- `notice/detail/infrastructure/JdbcNoticeQueryRepository.java`, `JdbcNoticeTrackQueryRepository.java`: 상세·트랙. 숨긴 공고는 지금 없는 공고와 같은 응답(기존 not found)을 낸다
- `notice/bookmark/infrastructure/NoticeBookmarkRepository.java`: 북마크 목록에서 빼고, 숨긴 공고는 새로 북마크하지 못하게 한다(없는 공고와 같은 처리)

회원 기록(housingapplication·notification 모듈) — 숨긴 공고에 연결된 기록 제외

- `applicationrecord/infrastructure/JdbcApplicationRecordQueryRepository.java`: 진행 중 요약·기록 목록·단건
- `applicationrecord/infrastructure/JdbcClosedApplicationQueryRepository.java`: 판정에 싣는 종료 목록
- `applicationrecord/infrastructure/JdbcRestrictionMatchQueryRepository.java`: 중복 신청 대조·입주 영향 신호
- `applicationrecord/infrastructure/JdbcActiveApplicationNoticeQueryRepository.java`, `JdbcAffectedApplicationCountQueryRepository.java`: 진행 중 공고 id·영향 공고 수. `JdbcNoticeRecordCountQueryRepository`(공고별 기록 수)는 이미 걸러진 공고 id만 받아 바꾸지 않는다(구현 중 변경)
- 기록을 바꾸는 API가 쓰는 `JdbcApplicationRecordWriter.findRecord`는 거르지 않는다. 숨긴 기록은 목록·상세에서 빠져 화면에서 닿지 않는다(구현 중 변경)
- `wishlist/infrastructure/JdbcHouseLikeQueryRepository.java`: 좋아요 목록
- `notification/deadline/infrastructure/JdbcDeadlineTargetQueryRepository.java`: 마감 알림 대상

모두 기존 쿼리에 이미 있는 `housing.notice` 조인이나 `exists` 조건으로 `n.hidden_at is null`을 더한다. 공고 없이 만든 직접 입력 기록(MANUAL, `notice_id` NULL)은 그대로 둔다. `left join`이 있는 곳은 조건을 `where`가 아니라 조인 대상 쪽에 두어 MANUAL 기록이 빠지지 않게 한다.

테스트

- 마이그레이션: 기존 `FlywayMigrationTest`가 적용을 검사한다. 칼럼 존재만 확인하는 별도 테스트는 두지 않는다.
- `notice/search/infrastructure/HiddenNoticeQueryTest.java`: 위 Repository를 한 테스트에서 숨기기 전·후·되돌린 뒤로 확인한다. 기존 테스트마다 흩어 넣는 대신 한 곳에 모았다(구현 중 변경).

문서

- `backend/README.md` 「DB 마이그레이션」 아래 「공고 숨김」 절: 숨기는 SQL·되돌리는 SQL·영향(무엇이 사라지고 무엇은 남는지)
- `docs/api/notice-analysis-api.md`: 숨긴 공고 상세는 없는 공고와 같은 응답이라는 한 줄(응답 형식 변경 없음)

## 검증 — 단계 → 확인 방법

- 마이그레이션 → `./gradlew test`의 `FlywayMigrationTest` 통과
- 공고·기록 제외 → 위에서 더한 Repository 테스트 통과
- 전체 → 커밋 전 `.\gradlew.bat build` 한 번(Docker Desktop 실행 필요)
- 실제 앱 → `bootTestRun`으로 띄워 테스트 DB의 공고 하나에 `hidden_at`을 넣고 목록·상세 API 응답에서 빠지는지 확인

## 하지 않을 것

- 공고·판정 기록 행의 실제 삭제, FK의 CASCADE 변경, 보존 트리거 변경
- 관리자 API·화면
- AI 배치가 숨긴 공고의 새 정정을 처리하지 않게 하는 것(크레딧 절약). 필요하면 별도 티켓
- 프런트 변경(숨긴 공고는 목록·응답에서 빠질 뿐 형식이 그대로라 FE 수정이 필요 없다)
- 이미 보낸 푸시 알림 취소

## 열린 질문

- 없음. 숨긴 공고의 기록을 판정 입력(종료 목록·중복 대조)에서도 빼는 것은 「기록도 함께 숨김」 결정을 따랐다. 판정 입력에는 남겨야 한다면 알려 주세요.
