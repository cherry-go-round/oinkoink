# store

파일·조항·규칙을 저장하고 버전을 관리한다. 관련 기능: SYS-07, SYS-10 일부.

353부터 `save_notice_revision`은 모집단위 저장 후 같은 트랜잭션에서
`housing.link_recruitment_unit_regions(version_id, revision)`을 호출한다. 지역 사전·기존 자료 채우기와
권한은 backend의 `V202611021250__create_regions_and_notice_region_links.sql`이 담당한다.
배포 시 해당 마이그레이션을 먼저 적용한다. 추출 JSON과 판정 입력은 바꾸지 않으며, 주소 미확인을 전국으로 추정하지 않는다.
모집단위 지역이 모두 미확인이면 DB가 단지 주소(`notice_complex`)의 시·군·구로 바꾼다(629). 단지를 차수 뒤에
저장해도 DB 트리거가 처리하므로 ai 코드는 따로 부르지 않는다.

## 파일

| 파일 | 내용 |
| --- | --- |
| `object_store.py` | `ObjectStore` 프로토콜(`has_object`·`get_object`·`save_object`), boto3 `S3ObjectStore`, 메모리 `MemoryObjectStore`, S3 키 만들기(`build_parse_result_key`, 보기용 PDF `build_converted_key` 등). 키 규칙은 `infra/s3/README.md` "경로 규칙"(157). 지우기 동작은 없다(파일은 지우지 않는다) |
| `db.py` | PostgreSQL 연결(`open_connection`, psycopg). `POSTGRES_*` 설정을 읽고 연결 상한을 2초로 두며(`POSTGRES_CONNECT_TIMEOUT_SECONDS`, 450) `search_path`를 `housing`으로 둔다 |
| `rows.py` | `ExtractionResult` ↔ 테이블 행 변환. DB 없이 도는 순수 함수(`build_result_rows`, `build_extraction_result`). 객체 ↔ 테이블 칸 대응표(`OBJECT_SPECS`)가 여기 있다 |
| `notice_store.py` | 공고 버전 1개 × 차수 1개 저장(`save_notice_revision`)과 되읽기(`get_extraction_result`), 가장 큰 차수(`get_latest_rule_revision`, 615), 그 버전의 조항 해시(`list_clause_hashes`, 683) |
| `bundle_store.py` | 판정 API용 공고 한 버전 번들 읽기(`find_notice_bundle`, 276). 공개된 현재 차수 + 매핑표 `judgment_enabled`. 읽기만 한다. 판정용으로 조항·문서를 빼고 읽고, 옛 칸 이름을 한 번 바꿔 추출 결과 캐시(`ExtractionCache`)에 담는다(364). 캐시 키는 공고 버전 행 md5·공고의 현재 버전·차수 공개 시각이라 재저장·새 차수 공개 뒤에는 새로 읽는다. 판정 개방·공개 여부는 요청마다 읽는다 |
| `jobs.py` | 배치 작업 넣기·가져가기·끝내기(`create_batch_job`, `start_next_batch_job`, `finish_batch_job`), 배치 API 접수(`create_batch_job_if_idle`: 같은 slot_key는 기존 행, 진행 중 배치가 있으면 `BatchJobBusyError`). 실행 흐름은 `worker/batch.py`(294) |
| `collect_store.py` | 수집시도 한 건 더하기(`append_collect_attempt`), 공급 유형 매핑 읽기(`list_supply_type_mappings`), 이미 저장한 게시글 id(`list_saved_source_notice_ids`). 수집 흐름은 `collect/`(279), 배치 흐름은 `worker/batch.py`(294) |
| `clause_remap.py` | 재적재 때 조항 id 다시 매기기(`remap_clause_ids`, 525). DB 없이 도는 순수 함수다. 같은 id·같은 글은 그대로, 번호가 밀린 같은 글은 DB의 원래 id로, 바뀌었거나 새로 생긴 조항은 `<원래 id>-n<차수>`로 바꾸고 결과 전체의 참조를 같이 바꾼다. 파싱 후처리가 바뀐 뒤 다시 뽑은 공고를 같은 공고 버전에 새 차수로 넣을 때 쓴다(조항은 차수끼리 같이 쓰므로 같은 id의 글이 바뀌면 `save_notice_revision`이 막는다). 저장소 밖 적재 스크립트는 이 함수를 거치는 `shim/2026-11-08/load-525/load_525.py`를 본뜬다(이 함수가 없는 633 스크립트를 본뜬 640 평택·안성 적재가 막혔다). `reextract`는 결과 모델용 `remap_result_clause_ids`로 비교·저장 전에 거친다(683) |
| `converted_documents.py` | 일회성 `convert-pdf`(523)용. 보기용 PDF 키가 없는 HWP·HWPX 원본(`list_unconverted_files`), 같은 해시 문서 행의 `payload_json`에 `converted_s3_key` 더하기(`mark_converted`) |
| `floor_plan_store.py` | 평면도 찾기에 쓰는 공고 버전 정보 읽기(623)와 다시 채우기(628) 때 평면도 문서 행 고치기. 행 더하기는 `notice_store.add_notice_documents`. 평면도 행은 `notice_document`에 `payload_json.source_category_label = "평면도"` |
| `complex_store.py` | 공고 단지 위치 `notice_complex`(505). 저장(`save_notice_complexes`, 같은 버전·순서는 덮어씀), 같은 원문 주소로 찾은 위치 재사용(`find_complex_location`), 기관 게시글 id → 현재 버전(`list_current_notice_versions`) |

## DB 테이블

테이블은 backend Flyway 마이그레이션 `backend/src/main/resources/db/migration/V202610301025__create_housing_schema.sql`이 만든다. 이 파일은 ERD v0.1(석호)에 AI 적재·수집·배치 칸을 더한 것이고, 추가분은 `-- [AI]` 주석으로 표시돼 있다. 여기서는 DDL을 만들지 않는다.

| 계약 객체 | 테이블 | 비고 |
| --- | --- | --- |
| notice_version | `notice` + `notice_version` | 공고 식별값 `N-…`은 `notice.service_notice_id`, 게시글 키는 `notice_version.source_notice_id` |
| (차수) | `notice_revision` | 처리 결과·실패 단계·보조 객체 JSON |
| document | `notice_document` | 처리 상태는 파싱 결과 키가 있으면 `PARSED`, 없으면 `COLLECTED`. 받지 않은 첨부는 `s3_key`·`content_hash` NULL(294) |
| clause | `source_evidence` | 위치 칸은 `locator_json`. 처음 생긴 차수에만 넣는다 |
| apply_track · recruit_unit(+house) · supply_allocation · rule · doc_requirement · schedule_item · rent_condition · notice_action · duplicate_restriction | `rows.OBJECT_SPECS` 표 | 주택은 `recruitment_unit.houses_json`. 일정 시작·끝은 날짜·시각 컬럼(한국 시간) |
| recruit_group · selection_method · household_scope · lookup_table · conversion_rule | `notice_revision.supporting_objects_json` | 객체 그대로(근거 id 포함) |
| 근거(`evidence_clause_ids`) | `evidence_link` | 표 객체만. 역할은 `REFERENCE`. 순서는 넣은 순서 |
| change_summary | `change_summary` | 정정 요약 |

## 저장 규칙

- 공고 버전 1개 × 차수 1개 = 트랜잭션 1개. 중간에 실패하면 아무 행도 남지 않는다.
- 일반 컬럼으로 뺀 칸은 `payload_json`에 다시 넣지 않는다. DB의 `payload_remainder` CHECK가 같은 규칙으로 막는다.
- 공개(`activate_notice_revision`)한 차수의 행은 DB 트리거가 추가·수정·삭제를 막는다. 다시 추출하면 새 차수로 저장하고 이전 차수·이전 버전은 남는다.
- 같은 판본을 다시 저장하면 수집·게시 상태와 `payload_json`만 최신 값으로 바꾼다. 소속·순서가 다르거나, 같은 조항 id에 다른 원문, 같은 문서 id에 다른 파일 해시가 오면 `NoticeStoreError`다.
- FAILED 차수는 저장만 하고 공개하지 않는다.
- 공급 유형 매핑(`supply_type_mapping`)은 운영 설정이라 만들지 않는다. 같은 `product_key` 행이 있으면 공고에 연결만 한다. 매핑 행은 backend Flyway 마이그레이션이 넣고, 넣을 때 이미 저장된 공고도 연결한다(-297, `backend/src/main/resources/db/migration/README.md` "공급 유형 매핑"). 판정 개방(`judgment_enabled`)은 기본 false다.

## 여기에 두는 것

- 문서(파일 1개 = 1행)와 S3 저장: S3 키 · 파일 해시 · 파일 종류 · 원본 URL · 파싱 결과 S3 키.
- 조항·규칙·선정방식·세대범위정의·값참조표와 근거 연결(규칙 ↔ 조항) 저장.
- 버전: 공고 단위. 정정이면 새 버전에서 규칙을 전부 다시 만든다. 이전 버전은 지우지 않는다.
- 정정 요약 저장. 계산은 `extract/change_summary.py`(607)가 한다.

## 두지 않는 것

- 재판정 실행. 공고·사용자 정보·신청 상태가 바뀌었을 때 결과를 다시 계산하는 일은 Java가 재사용 조건을 보고 판정 API(`judgment/`, 결정 82)를 다시 부르는 것이다.
- DB 테이블 정의·마이그레이션 → backend `db/migration`(Flyway).
- 의존 역인덱스(`dependency_index`) 만들기 → 아직 없다. 판정 엔진 DB 로더(276)에는 필요 없었다.
- 접속 정보·키 하드코딩. 설정은 `core/`에서 환경 변수로 읽는다.

## 테스트

- `tests/store/test_rows.py`: DB 없이 샘플 4개를 행으로 바꿨다가 되돌려 원본과 같은지 본다. payload에 컬럼 칸이 섞이지 않는지도 본다.
- `tests/store/test_notice_store_db.py`(`-m db`): 실제 PostgreSQL에 마이그레이션을 올리고 저장·되읽기·재추출·정정·실패 롤백·배치·수집시도를 본다. `TEST_DATABASE_URL`이 없으면 건너뛴다. 실행 방법은 파일 머리말에 있다.
- `tests/store/test_bundle_store_db.py`(`-m db`): 판정 DB 로더. 없는 버전·매핑 없음·판정 미개방·미공개·현재 공개 차수·모르는 스키마 버전, 판정용 읽기와 캐시(364)를 본다. DB 픽스처(`database_url`·`conn`)는 `tests/conftest.py`에 있다.
