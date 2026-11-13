# S15P31A303-783 — LH 상세·공급정보 API 응답 저장과 단지별 일정·사진 연결

## 티켓·완료 기준

- 티켓: [S15P31A303-783](https://ssafy.atlassian.net/browse/S15P31A303-783)
- 브랜치: `feat/S15P31A303-783-lh-complex-api`
- 완료 기준
  - [ ] 수집기가 공급정보 API를 부르고, 상세·공급 응답 원본을 공고 버전마다 남긴다
  - [ ] 단지 사진·단지별 일정·공급 행이 공고 안 단지 키(단지명)로 단지에 이어져 저장된다
  - [ ] 유형별 응답 차이(dsList01/02, 060 칸 이름, 매입 주택 행)를 녹화 응답 시험으로 덮는다
  - [ ] pytest·ruff, 결과 문서, 리뷰와 develop Merge

## 왜 필요한가

- 단지(`notice_complex`)와 모집단위·주택형·사진·평면도를 이을 공통 키가 없어서, BE·FE가 이름을 휴리스틱으로 비교하고 자주 어긋난다.
- 11/13 서버에서 LH 공고 12건을 불러 보니, 단지가 있는 10건 모두 한 공고 안의 단지명이 네 블록에서 글자까지 같았다. 따라서 공고 안에서는 단지명을 단지 키로 쓸 수 있다.

  | 블록 | 단지명 칸 | 주는 것 |
  | --- | --- | --- |
  | 상세 `dsSbd` | `LCC_NT_NM`/`BZDT_NM` | 주소, 세대수, 전용면적 범위, 난방, 입주 연월 |
  | 상세 `dsSbdAhfl` | `LCC_NT_NM`/`BZDT_NM` | 단지 사진(전경사진·배치도 등) |
  | 상세 `dsSplScdl` | `SBD_LGO_NM` | 단지별 접수·서류·발표·계약 일정 |
  | 공급 `dsList01`/`dsList02` | `SBD_LGO_NM`/`BZDT_NM` | 주택형, 전용·공급면적, 총세대, 금회 공급 세대, 보증금·월임대료(060만 숫자) |

- 지금 수집기는 공급정보 API를 부르지 않는다. 사진 행의 단지명은 버리고, 일정과 전용면적 칸도 쓰지 않는다.
- 이 티켓은 연결 값을 **저장만** 한다. 추출 쪽 연결은 784, BE·FE 연결은 785, 대조 점검은 786에서 쓴다.

## 할 일 — 파일 단위

**수집 (AI)**

- `ai/src/oinkoink_ai/core/config.py`: `lh_supply_url` 설정을 추가한다. 값은 `…/lhLeaseNoticeSplInfo1/getLeaseNoticeSplInfo1`이다.
- `ai/src/oinkoink_ai/collect/lh_client.py`: `fetch_notice_supply(params)`를 추가한다. 상세 API와 같은 식별 코드와 재시도 규칙을 쓴다.
- `ai/src/oinkoink_ai/collect/models.py`
  - `ComplexInfo`에 칸 세 개를 더한다.
    - `source_row`: `dsSbd` 원값 전체
    - `supply_rows`: 그 단지의 공급 행
    - `schedule_rows`: 그 단지의 일정 행
  - `AttachmentRef`·`CollectedFile`에 `complex_name`을 더한다.
  - `NoticeDetail`·`CollectedNotice`에 `source_responses`를 더한다. 상세·공급 응답 원본을 블록 그대로 담는다.
- `ai/src/oinkoink_ai/collect/lh.py`
  - 공급정보도 부르고, 사진·일정·공급 행을 단지명으로 단지에 붙인다.
  - 사진 행의 단지명을 `complex_name`으로 남긴다.
  - 060 사진 라벨은 `SL_PAN_AHFL_DS_CD_NM`도 읽는다.
  - 060 일정처럼 단지명이 없는 행과 매입·전세의 주택 행은 단지에 붙이지 않고 원본에만 남긴다.
  - 공급정보 호출이 실패해도 공고 수집은 실패시키지 않는다(경고 기록, 공급 행은 빈 값).
- `ai/src/oinkoink_ai/collect/base.py`: 위 값을 `CollectedNotice`까지 넘긴다.

**저장 (AI·DB)** — 아래 「저장 방식 비교」의 안 2(권장)로 쓴다

- `backend/src/main/resources/db/migration/V2026111318xx__add_notice_complex_supply.sql` (새 마이그레이션, AI가 올림)
  - `notice_source_response` (새 테이블): 공고 버전마다 기관 API 응답 원본을 둔다.
    - 칸: `notice_version_id`, `source_kind`(`LH_DETAIL`/`LH_SUPPLY`), `response_json`, `fetched_at`
    - 같은 공고 버전·종류는 덮어쓴다.
  - `notice_complex_house_type` (새 테이블): 단지의 주택형 한 줄(공급 행). 784의 주택형 연결 대상이 된다.
    - 칸: `notice_complex_id`(FK), `row_order`, `house_type`(기관 원값), `exclusive_area`, `supply_area`, `total_household_count`, `supply_household_count`, `deposit_amount`, `monthly_rent`, `source_json`(행 원값)
    - 금액은 숫자일 때만 채운다(060). "공고문 참조"면 NULL이다.
    - 기관 중립 이름이라, 나중에 GH·SH 주택형도 같은 표에 넣을 수 있다.
  - `notice_complex`에 칸 두 개를 더한다.
    - `source_json`: `dsSbd` 원값 전체. 전용면적 범위, 난방, 편의시설 등이 들어 있다.
    - `schedule_json`: 단지별 일정. 정해 둔 키(접수 시작·마감, 서류 제출, 발표, 계약)와 원값을 함께 둔다.
  - 권한(README 표와 `DbRolePermissionTest` 분류에 추가)
    - ai_worker: SELECT·INSERT·UPDATE. 다시 구할 때 덮어쓴다.
    - backend: SELECT
- `ai/src/oinkoink_ai/store/complex_store.py`: `save_notice_complexes`가 새 칸과 주택형 행을 저장한다. 같은 단지·순서는 덮어쓴다.
- `ai/src/oinkoink_ai/store/source_response_store.py` (새 파일): 응답 원본을 저장한다.
- `backend/src/main/resources/db/migration/README.md`: 권한 절에 두 테이블을 적는다.
- `ai/src/oinkoink_ai/worker/batch.py`
  - 단지 사진 문서 행의 `complex_name`을 채운다. 이 칸은 `Document`에 이미 있다(628, payload_json).
  - 응답 원본을 저장한다.
- `ai/src/oinkoink_ai/worker/__main__.py`(`fill-complexes`): 이미 저장한 LH 공고도 상세를 다시 받을 때 공급정보를 함께 받는다. 새 칸, 원본, 사진 문서의 `complex_name`을 채운다(같은 `source_url` 문서 행의 payload만 갱신).

**시험·문서**

- `ai/tests/fixtures/lh/`: 서버에서 받은 실제 응답을 녹화 응답으로 넣는다. 공공데이터라 키는 들어 있지 않다.
  - 대상: 동탄 958(행복·다단지), 평택안성 61206(060), 대구신서 21018(국민), 부산 20972(매입 주택 행)
- `ai/tests/…`
  - 녹화 응답으로 단지명 연결, 060 칸 이름, 매입 주택 행, 공급 호출 실패 처리를 시험한다.
  - 저장소 시험을 더한다.
- `ai/README.md` 수집 절(있으면): 공급정보 API와 새 저장 칸을 적는다.

## 검증 — 단계 → 확인 방법

- 단위 → `pytest`(ai), `ruff check`·`ruff format --check`
- 마이그레이션 → 로컬 DB가 있으면 Flyway(BE 시험)에 적용되는지 본다. 없으면 SQL 검토만 하고 그렇게 적는다.
- 실제 응답 → 서버 워커 컨테이너에서 새 수집기로 위 4건을 dry-run해 단지마다 붙은 사진·일정·공급 행 수를 확인한다. 읽기만 하고 DB에는 쓰지 않는다.

## 하지 않을 것

- 모집단위·주택형을 단지에 연결하는 일(784), BE·FE 화면 연결(785), 서버 전체 대조(786)
- 서버 DB 적용과 `fill-complexes` 실행. 머지·배포 뒤 재현님이 한다.
- SH·GH 수집 변경

## 저장 방식 비교

| 안 | 원본 | 주택형(공급 행) | 단지 원값·일정 | 판단 |
| --- | --- | --- | --- | --- |
| 1. S3만 | S3 JSON | 없음(원본에서 매번 해석) | 없음 | 마이그레이션은 없다. 대신 784·785·786이 매번 LH 원본 구조(유형별 dsList01/02, 칸 이름 차이)를 다시 해석해야 해서, 지금 이름 비교 문제를 옮기는 것과 같다 |
| 2. 원본 테이블 + 주택형 표 + 단지 칸 2개 | DB jsonb | **행 표** | jsonb 칸 | 784가 주택형을 행 단위로 가리킬 수 있다. 786이 SQL로 바로 대조하고, BE가 칸 이름으로 읽는다. 원본이 있어 나중에 칸을 더 꺼낼 수 있다 |
| 3. 처음 안(단지 jsonb 칸 3개 + 원본) | DB jsonb | jsonb 배열 | jsonb 칸 | 주택형이 배열 안에 있어 784가 「몇 번째 원소」로 가리켜야 하고, 786·BE도 배열을 풀어야 한다 |

- 안 2를 권한다. 주택형은 784·785에서 연결의 기준이 되므로 행 표로 둔다. 일정과 단지 원값은 화면 표시와 대조에만 쓰므로 jsonb 칸으로 충분하다.
- 매입·든든전세의 주택 행과 060처럼 단지명이 없는 일정은 원본 테이블에만 둔다. 매입 주택은 이미 주택목록 추출이 있어서 786에서 원본과 대조한다.
- 상세 응답의 다른 블록(계약 장소 `dsCtrtPlc`, 정정 사유 `dsEtcInfo` 등)도 원본 테이블에 그대로 남는다.
- 위험: AI 계정에 DELETE가 없어서, 같은 공고 버전을 다시 받았을 때 주택형 행이 줄면 남는 행을 지울 수 없다. 같은 버전의 기관 값이 바뀌는 일은 드물다. 줄어드는 경우는 경고로 남기고, 결과 문서에 적는다.

## 열린 질문

- 저장 방식을 안 2로 해도 될까요? 마이그레이션은 AI 쪽에서 올린다(11/13 재현님).
