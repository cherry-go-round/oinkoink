# S15P31A303-629 — 모집단위 지역이 비면 공고 단지 주소로 지역 잡기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-629
- 브랜치: `fix/S15P31A303-629-unit-region-from-complex`
- 계획서: [S15P31A303-629-unit-region-from-complex.md](../../plan/backend/S15P31A303-629-unit-region-from-complex.md)
- 한 줄 요약: 한 차수의 모집단위가 스스로 지역을 하나도 못 잡으면 DB 지역 연결이 공고 단지 주소(`notice_complex`)의 시·군·구로 UNKNOWN을 바꾼다. 단지가 차수 뒤에 저장돼도 트리거가 다시 연결하고, 이미 저장된 차수는 마이그레이션이 다시 계산한다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `backend/src/main/resources/db/migration/V202611111500__link_unit_regions_from_complexes.sql` | 새 마이그레이션. 보완 함수·연결 함수 교체·`notice_complex` 트리거·기존 자료 재계산·권한 |
| `backend/src/test/java/com/oinkoink/domain/notice/infrastructure/JdbcNoticeListQueryRepositoryTest.java` | 단지 대체 사례 6개와 도움 메서드 2개 |
| `backend/src/test/java/com/oinkoink/support/DbRolePermissionTest.java` | 보완 함수는 ai_worker만 실행 |
| `backend/src/main/resources/db/migration/README.md` | 「지역 사전·공고 지역 연결」에 단지 주소 대체 단락 |
| `ai/src/oinkoink_ai/store/README.md` | 단지 대체는 DB가 하고 ai 코드는 부르지 않는다는 두 줄 |

BE 조회 코드·ai 코드는 바꾸지 않았다.

## 3. 코드

### 보완 위치를 DB로 둔 이유

`recruitment_unit_region`을 읽는 BE 조회 5곳은 모두 「UNKNOWN 행이 하나라도 있으면 미확인」으로 읽는다. 조회에서 고치면 5곳에 같은 대체 규칙과 주소→지역 변환(backend에는 `find_region_code` 실행 권한이 없음)을 넣어야 한다. 연결 표 한 곳에서 UNKNOWN 행을 바꾸면 모든 화면이 같은 지역을 본다.

### 함수와 트리거

- `housing.link_unit_regions_from_complexes(version, revision)`
  - 단지마다 도로명 → 지번 → 원문 주소 순으로 `find_region_code`에서 처음 잡힌 코드를 모은다.
  - 잡힌 코드가 없으면 아무것도 하지 않는다(UNKNOWN 유지).
  - 잡힌 코드가 있으면 그 차수 모집단위의 UNKNOWN 행을 지우고, 코드마다 모든 모집단위에 REGIONAL을 넣는다.
  - ai_worker에는 이 표의 DELETE가 없어 `activate_notice_revision`처럼 `SECURITY DEFINER`로 둔다. 연결 함수가 ai_worker 권한으로 돌며 이 함수를 부르므로 실행 권한은 ai_worker에만 준다.
- `housing.link_recruitment_unit_regions` (`CREATE OR REPLACE`)
  - V202611021250 본문은 그대로 두고, 루프에서 모집단위가 스스로 지역·전국을 잡았는지(`known`)만 센다.
  - 하나도 없으면 끝에서 보완 함수를 부른다.
  - 단지 대체로 생긴 REGIONAL 행은 모집단위 자신의 결과와 표에서 구별되지 않는다. 그래서 표를 보지 않고 루프에서 센다. 같은 차수에 다시 불러도 결과가 같다.
- 트리거 `tg_notice_complex__link_unit_regions`
  - `notice_complex`의 INSERT, 그리고 주소 칸의 UPDATE마다 그 버전의 모든 차수에 연결 함수를 다시 부른다.
  - 배치는 차수를 저장·연결한 뒤 단지를 따로 커밋한다(`ai/src/oinkoink_ai/worker/complexes.py`). 그래서 새 공고는 이 트리거로 지역이 잡힌다.
- 기존 자료: 단지가 있는 버전의 모든 차수에 연결 함수를 다시 부른다. 연결 함수는 추가만 하고(단지 대체 제외) 멱등이라, 모집단위가 스스로 지역을 잡은 차수는 바뀌지 않는다.

### 구현 중 바꾼 것

처음에는 트리거가 「그 차수가 모두 UNKNOWN인지」를 표에서 보고 보완 함수를 불렀다. 그런데 `save_notice_complexes`는 단지를 한 행씩 넣는다. 그래서 첫 단지가 UNKNOWN을 바꾸고 나면, 둘째 단지부터는 조건이 거짓이 되어 빠졌다. 테스트 `complexesInSeveralDistrictsLinkEveryDistrictToEveryUnit`이 이를 잡았다(41173만 연결). 트리거와 재계산이 연결 함수를 다시 부르도록 바꿨고, 판별 함수는 없앴다. 계획서도 맞춰 고쳤다.

### 가독성 검토

Java 변경은 테스트뿐이다. 반복되는 단지 넣기와 「지역은 이것뿐이고 UNKNOWN 행 없음」 확인은 `addComplex`·`assertOnlyRegions`로 묶었다. 테스트 이름에는 사례(단지 먼저·나중, 여러 시군구, 스스로 잡은 지역, 못 잡는 주소, 전국)를 그대로 썼다. 한계: 기존 테스트 파일이 이미 길다(600줄대). 이 티켓 범위에서 파일을 나누지는 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 서버 읽기 전용 조회(11/11, `default_transaction_read_only=on`) | 현재 차수 중 모집단위가 모두 UNKNOWN이고 단지가 있는 공고는 5건이다(정선 020995·광주선운 61188·인천논현2 021026·남동구 021031·GH 839). 단지 28개 모두 도로명·지번·원문 주소가 `find_region_code`로 잡힌다(51770, 12330, 28200, 28200, GH 839는 경기 시·군·구 17곳). 단지가 있는 차수는 모두 114개 |
| `./gradlew checkstyleTest test --tests '*JdbcNoticeListQueryRepositoryTest' --tests '*DbRolePermissionTest' --tests '*FlywayMigrationTest'` | 성공 |
| `./gradlew build` (JAVA_HOME = JDK 21, toolchain 25) | BUILD SUCCESSFUL. checkstyle·NullAway 컴파일·테스트 1632개 실패 0 |

- 첫 `./gradlew build`의 실패 두 가지는 고쳤다.
  - 테스트 파일 줄 끝이 CRLF여서 checkstyle이 실패했다.
  - 위 여러 단지 테스트가 실패했다.
- 생략·실행 불가 항목과 이유
  - 개발 서버 적용 후 확인은 아직 하지 않았다. 마이그레이션 적용(재현님) 뒤에 읽기 전용으로 확인한다. 확인할 것은 공고 탐색 `region=51000`·`12000`·`28000`에 4건이 나오는지, 「지역 미확인」 수가 줄었는지다.
  - ai 테스트는 돌리지 않았다. ai 코드 변경이 없다(README 두 줄만 바꿈).
- 최신 기준 브랜치 반영 여부: 구현 전 `git fetch origin` 뒤 `git rebase origin/develop` 했다. develop 마지막 마이그레이션은 `V202611111354`이고, 이 파일 버전이 그보다 늦다. 검사 뒤 develop에 594·672가 더 머지됐다. 마이그레이션이나 이 티켓의 파일은 건드리지 않았다. 커밋 뒤 push 전에 rebase한다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 개발 서버에서 4건이 지역 필터에 나오고 「지역 미확인」 수에서 빠지는지 확인하는 것. 로컬 테스트로는 같은 사례를 확인했다.
  - 리뷰와 develop Merge
- 남은 작업·위험
  - DB 마이그레이션이다. MR에 마이그레이션 담당자 승인이 필요하다.
  - 단지가 여럿이면 단지들의 지역을 모든 모집단위에 잇는다(GH 839는 경기 17곳). 그래서 신청 기록의 신청 트랙별 지역에도 단지 지역이 모두 보인다. 제한 판정의 시·도는 단지가 여러 시·도에 걸치면 하나만 잡힌다(GH 839는 모두 경기라 해당 없음).
  - 단지 주소가 바뀌면 새 지역은 더해지지만 옛 지역은 지우지 않는다.
  - 마이그레이션이 단지가 있는 옛 차수까지 연결 함수를 다시 부른다. 그래서 V202611021250 이후 지역 별칭이 바뀌었다면 옛 차수에 행이 더해질 수 있다. 더하기만 하고 지우지는 않는다.
