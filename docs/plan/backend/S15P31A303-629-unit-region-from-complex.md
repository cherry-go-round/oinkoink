# S15P31A303-629 — 모집단위 지역이 비면 공고 단지 주소로 지역 잡기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-629
- 브랜치: `fix/S15P31A303-629-unit-region-from-complex` (기준 `origin/develop`)
- 완료 기준:
  - [ ] 보완 위치를 정한다(BE 지역 조회 vs DB 함수). DB 함수면 마이그레이션 담당자 승인
  - [ ] 모집단위 지역이 모두 UNKNOWN이고 단지 주소가 있으면 단지 주소의 시군구로 지역을 잡는다. 모집단위 지역이 있으면 그대로 둔다
  - [ ] 공고 4건(LH 정선 020995·광주선운 61188·인천논현2 021026·남동구 021031)이 지역 필터(강원·광주·인천)에 나오고 「지역 미확인」 수에서 빠진다
  - [ ] 테스트, 결과 문서, 리뷰와 develop Merge

## 왜 필요한가

`housing.link_recruitment_unit_regions`는 모집단위의 시도·시군구와 주택 주소만 본다. 모집단위가 주택형(31A)이나 단지 이름뿐이면 지역이 UNKNOWN이 되어 공고 탐색 지역 필터에서 빠지고 「지역 미확인」 수에 들어간다. LH·GH 공고는 단지 주소(`housing.notice_complex`)가 있어 이걸로 지역을 잡을 수 있다.

## 결정 — 보완 위치: DB 함수(추천)

| | DB 함수(추천) | BE 조회 쪽 |
| --- | --- | --- |
| 고칠 곳 | 마이그레이션 1개 | `recruitment_unit_region`을 읽는 5곳(`JdbcNoticeListQueryRepository`, `JdbcApplicationNoticeSearchQueryRepository`, `JdbcNoticeTrackQueryRepository`, `JdbcClosedApplicationQueryRepository`, `JdbcRestrictionMatchQueryRepository`)에 같은 대체 규칙 |
| 주소 → 지역 | 기존 `housing.find_region_code` 그대로 | backend에 `find_region_code` 실행 권한이 없다. 권한 마이그레이션 또는 Java로 다시 구현 |
| 일관성 | 모든 조회가 같은 연결 표를 읽는다 | 5곳 중 하나라도 빠지면 화면마다 지역이 달라진다 |
| 대가 | 담당자 승인, 개발 서버 Flyway 적용 | 조회마다 단지 표 조인 |

조회 5곳이 모두 「UNKNOWN 행이 하나라도 있으면 미확인」으로 읽으므로 REGIONAL 행을 더하기만 해서는 안 되고 UNKNOWN 행을 바꿔야 한다. 이것도 연결 표 한 곳에서 하는 게 단순하다.

### 저장 순서 문제와 대응

배치는 공고 차수를 저장·지역 연결한 **뒤에** 단지(`fill-complexes`, `worker/complexes.py`)를 따로 커밋한다. 그래서 연결 함수만 고치면 새 공고의 첫 저장 때는 단지가 아직 없어 UNKNOWN이 그대로 남는다. 두 곳에서 같은 보완을 부른다.

1. 연결 함수 끝: 재추출처럼 단지가 이미 있는 버전을 저장할 때.
2. `notice_complex` INSERT·UPDATE 트리거: 단지가 나중에 들어올 때.

ai_worker에는 `recruitment_unit_region` DELETE 권한이 없다. UNKNOWN 행을 바꾸는 보완 함수는 `activate_notice_revision`처럼 `SECURITY DEFINER`(소유자 `oinkoink`)로 둔다. 연결 함수가 ai_worker 권한으로 돌아 보완 함수를 부르려면 ai_worker에 실행 권한이 있어야 하므로 ai_worker에만 준다(backend·ai_api는 없음). ai 코드는 바꾸지 않는다.

단지 대체로 생긴 REGIONAL 행은 모집단위 자신의 결과와 구별되지 않으므로, 연결 함수는 루프에서 「모집단위가 스스로 지역·전국을 잡았는지」를 직접 세고 하나도 없을 때 보완 함수를 부른다. 그래서 다시 불러도 같은 결과다. 단지는 한 행씩 저장되므로 트리거와 기존 자료 재계산은 「모두 UNKNOWN인지」를 표에서 보지 않고 연결 함수를 다시 부른다(표로 보면 첫 단지만 반영되고 둘째 단지부터 빠진다).

서버 확인(11/11 읽기 전용): 현재 차수 중 모집단위가 모두 UNKNOWN이고 단지가 있는 공고는 위 4건과 GH 839 5건이다. 단지 28개 모두 도로명·지번·원문 주소가 `find_region_code`로 잡힌다(정선 51770, 광주선운 12330, 인천논현2·3 28200, GH 839는 경기 시·군·구 17곳).

## 할 일 — 파일 단위

- `backend/src/main/resources/db/migration/V202611111500__link_unit_regions_from_complexes.sql`(develop 최신 202611111354보다 늦게)
  - `housing.fill_unit_regions_from_complexes(p_version_id bigint, p_revision integer)` — `SECURITY DEFINER`, `SET search_path = pg_catalog, housing`
    - 버전의 단지마다 `find_region_code(road_address)` → `jibun_address` → `source_address` 순으로 처음 잡힌 코드. 잡힌 코드가 하나도 없으면 아무것도 하지 않는다(UNKNOWN 유지)
    - 그 차수 모집단위의 UNKNOWN 행을 지우고, 잡힌 코드(중복 제거)를 모든 모집단위에 REGIONAL로 넣는다
  - `CREATE OR REPLACE` `housing.link_recruitment_unit_regions` — 기존 본문에 「스스로 잡은 지역 수」를 세어 0이면 끝에서 위 함수 호출
  - 트리거 함수 + `AFTER INSERT OR UPDATE OF road_address, jibun_address, source_address ON housing.notice_complex FOR EACH ROW` — 그 버전의 모든 차수에 연결 함수 다시 호출
  - 기존 자료 다시 계산: 단지가 있는 버전의 모든 차수에 연결 함수 다시 호출(현재 차수 4건·GH 839 포함)
  - 권한: 두 함수 `REVOKE ALL FROM PUBLIC`, 보완 함수만 ai_worker EXECUTE
- `backend/src/test/java/.../JdbcNoticeListQueryRepositoryTest.java`(또는 같은 위치 새 테스트): 아래 검증 사례
- `backend/src/test/java/com/oinkoink/support/DbRolePermissionTest.java`: 보완 함수를 ai_worker만 실행할 수 있음을 확인
- `backend/src/main/resources/db/migration/README.md`「지역 사전·공고 지역 연결」: 단지 주소 대체 한 단락
- `ai/src/oinkoink_ai/store/README.md` 6행 근처: 단지 주소 대체는 DB가 한다는 한 줄(ai 코드 변경 없음)

## 검증 — 단계 → 확인 방법

- 모집단위 모두 UNKNOWN + 단지 1개(강원 정선군) → 연결이 REGIONAL 42770 하나, 지역 필터 「강원」에 나옴, `unknownRegion` false
- 차수 저장 후 단지 INSERT(배치 순서) → 트리거로 같은 결과
- 모집단위 일부가 REGIONAL → 그대로(단지 무시)
- 전국 모집단위가 있음 → 그대로
- 단지 주소로 코드를 못 잡음 → UNKNOWN 유지
- 단지 여러 개, 시군구 다름 → 모든 시군구가 연결됨(열린 질문 1 결정에 맞춤)
- 연결 함수를 두 번 불러도 같은 결과(멱등)
- `cd backend && ./gradlew build` → checkstyle·NullAway·테스트(`FlywayMigrationTest`, `DbRolePermissionTest` 포함) 통과
- 서버(읽기 전용, 재현님이 개발 서버에 적용한 뒤): 4건의 `recruitment_unit_region`이 REGIONAL이고, 공고 탐색 API `region=51000`(강원)·`12000`(광주, 전남광주통합특별시)·`28000`(인천)에 나오며 「지역 미확인」 수가 4(+GH 839면 5) 줄어드는지

## 하지 않을 것

- 모집단위와 단지를 이름으로 짝짓기(기관 API와 추출 이름이 달라 505에서도 연결하지 않음)
- 모집단위가 일부만 UNKNOWN인 공고의 보완(티켓 범위 밖)
- 단지 주소가 바뀌었을 때 이미 잡은 대체 지역을 다시 계산하기(REGIONAL이 생긴 뒤에는 보완 조건을 만족하지 않음). 위험으로 결과 문서에 남긴다
- 단지 주소가 없는 전북 282-LH02·창원 020944, 「전체」 단위 공고, QA 공고
- ai 추출(모집단위 시도·시군구 채우기, `unit_locations.py`) 변경
- BE 조회 코드 변경

## 열린 질문

결정됨(11/11): 1·2 모두 추천안.

1. **단지가 여럿일 때(GH 839: 모집단위 29·단지 24)**: 추천은 단지들의 지역을 모두 모든 모집단위에 잇기. 공고 단위 필터·「지역 미확인」은 정확해진다. 대신 신청 기록(`JdbcClosedApplicationQueryRepository`)의 신청 트랙별 지역에도 단지 지역이 모두 보이고, 제한 판정(`JdbcRestrictionMatchQueryRepository`)의 시도는 시도가 여럿이면 `min`으로 하나만 잡힌다(GH는 모두 경기라 실제로는 같음). 대안: 단지가 하나이거나 단지들이 한 시군구일 때만 잡고 나머지는 UNKNOWN 유지(GH 839는 범위 밖으로 남음)
2. **보완 위치**: 위 표대로 DB 함수(+트리거)로 갈지. DB 마이그레이션이라 MR에 마이그레이션 담당자 승인 필요를 적는다
