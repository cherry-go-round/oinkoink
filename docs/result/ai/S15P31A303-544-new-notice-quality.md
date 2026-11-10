# S15P31A303-544 — 새 공고 자동 품질 지표 (정답 없이 처리 기록·DB로 보기)

## 1. 머리말

- 티켓: [S15P31A303-544](https://ssafy.atlassian.net/browse/S15P31A303-544)
- 브랜치: `feat/S15P31A303-544-new-notice-quality`
- 계획서: [S15P31A303-544-new-notice-quality.md](../../plan/ai/S15P31A303-544-new-notice-quality.md)
- 한 줄 요약: 공개 차수마다 처리 상태·첫 시도 통과율·직접 확인 비율·빈 칸·같은 상품 이상치·근거 연결률을 DB와 처리 기록만으로 계산하는 `oinkoink_ai.evaluation.notice_quality`를 만들었다. 서버 공개 차수 37건의 첫 보고에서 17건을 「사람이 볼 공고」로 표시했고, 11/10 배치(job 8) 14건 중에서는 8건이다.

## 2. 구조

| 파일 | 내용 |
| --- | --- |
| `ai/src/oinkoink_ai/evaluation/notice_quality.py` | 새 모듈. 지표 계산(순수 함수), DB·S3 읽기, Markdown·JSON 보고, CLI |
| `ai/tests/evaluation/test_notice_quality.py` | 지표 6가지, 분모 0, 기준선·표시 규칙, 처리 기록 없는 차수, 같은 상품 3건 미만, 배치 대상 |
| `ai/README.md` | 「운영 점검 — 배치 뒤 새 공고 품질 지표」: 배치 뒤 돌리는 명령과 읽는 법 |
| `docs/plan/ai/S15P31A303-544-new-notice-quality.md` | 계획서 |
| `docs/result/ai/S15P31A303-544-new-notice-quality.md` | 이 문서 |

## 3. 코드

### 3.1 흐름

1. `list_notice_rows(conn, store)`가 공개 중(`post_status = 'ACTIVE'`)인 공고 버전의 현재 차수(`rule_revision`)만 읽는다.
   - DB: 규칙·일정·임대조건·서류·모집단위·근거 연결을 공고 버전별로 모은다.
   - S3: `runs/{공고 버전}/{차수}/report.json`의 `bundles`를 읽는다. 없으면 `None`이다.
2. `build_notice_metrics(rows)`가 공고 하나의 지표를 낸다. DB·S3 없이 행만 받아 테스트한다.
3. `build_quality_report(metrics, target_ids, batch_job_id)`가 전체 중앙값으로 기준선을 잡고, 대상(`--batch-job`이면 그 배치가 저장한 버전)만 표시 규칙에 건다.
4. `build_markdown(report)` 또는 `--json`으로 낸다.

`main`은 DB를 `conn.read_only = True`로 연다. LLM은 부르지 않는다.

### 3.2 지표 정의(계획서와 달라진 점 포함)

| 지표 | 계산 | 계획서와 다른 점 |
| --- | --- | --- |
| 처리 상태 | `notice_revision.processing_status` | — |
| 첫 시도 통과율 | LLM을 부른 묶음(`calls`가 있는 것) 중 `attempts == 1`이고 `failures`가 빈 비율 | — |
| 실패 이유 | `failures` 각 줄 앞머리에서 이유 코드(`NO_EVIDENCE`·`NOT_COVERED`·`SCHEMA_INVALID` 등)만 센다 | 앞머리에 묶음 번호·조항 id가 섞여(`S1 SCHEMA_INVALID`, `C-…-0128 NOT_COVERED`) 대문자 코드만 뽑게 했다 |
| 직접 확인 비율 | `assessment_rule.payload_json.method = 'UNSUPPORTED'` 비율 | — |
| 빈 칸: 일정 | `date_status ≠ FIXED` 비율 | — |
| 빈 칸: 임대조건 | 보증금·월임대료가 모두 없는 행 비율. `value_status`가 `NOT_STATED`(원문에 없음)·`INDIVIDUAL_NOTICE`(개별 통지)인 행은 세지 않는다 | 첫 실행에서 매입임대·든든전세가 100%로 잡혔다. 그 행은 모두 `NOT_STATED`·`INDIVIDUAL_NOTICE`라 추출이 그렇게 읽은 것이다 |
| 빈 칸: 면적 | 임대조건 `payload_json.exclusive_area_m2`가 없는 비율(BE가 임대조건 표에서 읽는 칸) | — |
| 빈 칸: 지역 | `recruitment_unit_region`이 없는 모집단위 비율 | — |
| 같은 상품 이상치 | 같은 `supply_type_key`가 3건 이상일 때, 규칙·일정·서류 수가 상품 중앙값의 0.5배 미만·2배 초과 | — |
| 근거 연결률 | 규칙·일정·임대조건·서류 중 `evidence_link`(같은 `owner_kind`·`source_owner_id`)가 있는 비율 | — |

- **처리 기록(report.json)이 없는 차수는 표시 이유로 삼지 않는다.** 계획서에는 「report 없음」도 표시 이유였다. 그런데 첫 실행에서 14건이 이 이유로 걸렸고, 모두 로컬 재추출로 적재한 차수다(예: NV-YJ26-1은 차수 6인데 report는 차수 5에만 있다). 결함이 아니라서 건수만 머리에 적는다. 이 공고들은 첫 시도 통과율·실패 이유가 「-」다.
- 표시 기준 값은 계획서의 추천값(20·15·30·10%p, 0.5·2배)을 그대로 두었다. 모듈 맨 위 상수다.

## 4. 첫 보고 — 서버 공개 차수 전체(11/10)

모듈을 서버 `oinkoink-ai-worker`에 stdin으로 넘겨 읽기 전용으로 돌렸다(이미지에는 아직 없음).

### 4.1 요약

- 대상 37건: COMPLETE 10, PARTIALLY_UNRESOLVED 26, 처리 상태 없음 1(NV-QA06-1)
- 처리 기록이 없는 차수 14건(로컬 재추출 적재)
- 실패 이유: `SCHEMA_INVALID` 14, `NOT_COVERED` 7, `NO_EVIDENCE` 5

| 지표 | 중앙값(기준선) |
| --- | --- |
| 첫 시도 통과율 | 88% |
| 직접 확인 비율 | 17% |
| 빈 칸: 일정 | 12% |
| 빈 칸: 임대조건 | 0% |
| 빈 칸: 면적 | 100% |
| 빈 칸: 지역 | 0% |
| 근거 연결률 | 100% |

- 면적은 중앙값이 100%다. LH 공고는 임대조건 행에 면적을 거의 쓰지 않고, 매입임대는 주택 목록(`recruitment_unit.houses_json`)에 면적이 있다. 기준선이 100%라 이 지표로는 아무 공고도 걸리지 않는다.
- 근거 연결률은 37건 모두 100%다. 검증(S6 근거 확인)을 통과한 객체만 저장되기 때문이다. 지금은 변별력이 없고, 근거 없이 저장되는 경로가 생기면 잡는다.

### 4.2 사람이 볼 공고(17건)

| 공고 버전 | 이유 | 확인 |
| --- | --- | --- |
| NV-LH-2015122300020944-1 (창원 일반매입) | 직접 확인 50%, 규칙 34개(상품 중앙값 8), 일정 0개(중앙값 10) | **DB 확인.** 직접 확인 17개는 모두 가점(부양가족·미성년 자녀·소득 대비 임차료 비율)과 소득 구간이다. 일정 행이 하나도 없다 |
| NV-LH-2015122300020977-1 (광주두암2 영구임대 정정) | 직접 확인 53% | **DB 확인.** 국가유공자·북한이탈주민·아동복지시설 퇴소자 등 영구임대 우선 대상 10개가 직접 확인이다 |
| NV-LH-2015122300020933-1 (거창 다자녀매입) | 빈 칸 일정 100% | **DB 확인.** 일정이 입주(개별 통보) 1줄뿐이고 접수기간이 없다 |
| NV-SH-311962-1 | 직접 확인 67% | |
| NV-LH-2015122300020980-1 | 직접 확인 34% | |
| NV-GH-843-1 | 직접 확인 33% | |
| NV-LH-2015122300020965-1 | 빈 칸 일정 43% | |
| NV-LH-0000061206-1 | 빈 칸 일정 50% | |
| NV-282-LH03-1 | 빈 칸 일정 50%, 일정 2개(중앙값 5) | |
| NV-LH-2015122300021017-1 | 일정 2개(중앙값 5) | |
| NV-LH-2015122300021031-1 | 규칙 42개(중앙값 18), 일정 12개(중앙값 5) | |
| NV-LH-2015122300020932-1 | 규칙 46개(중앙값 18) | |
| NV-LH-2015122300020973-1 | 규칙 42개(중앙값 18) | |
| NV-LH-2015122300020960-1 | 규칙 96개(중앙값 35.5) | |
| NV-QA06-1 | 처리 상태 없음, 규칙·일정·서류 0개 | QA용 공고 |
| NV-QA07-1 | 서류 0개(중앙값 41) | QA용 공고 |
| NV-QA13-1 | 서류 0개(중앙값 51.5) | QA용 공고 |

- 국민임대 「규칙 수 많음」 3건(932·973·1031)은 국민임대 9건의 중앙값(18)이 작은 공고 쪽에 몰려 있어 걸린 것이다. 여러 단지·여러 신청 구분을 한 공고에 담은 경우라 결함이 아닐 수 있다.
- QA06·07·13은 QA용으로 넣은 공고다. 서류를 뽑지 않았거나 규칙이 없다.

### 4.3 11/10 배치(job 8) 14건

`--batch-job 8`로 돌렸다. 처리 상태는 COMPLETE 2·PARTIALLY_UNRESOLVED 12로 `batch_job.summary_json`(`saved_complete` 2, `saved_partially_unresolved` 12)과 같다. 실패 이유는 `SCHEMA_INVALID` 8, `NOT_COVERED` 7, `NO_EVIDENCE` 4다.

표시된 8건은 4.2와 같은 이유다: 843, 932, 933, 944, 960, 965, 977, 1031.

## 5. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest tests/evaluation/test_notice_quality.py` | 7 passed |
| `uv run pytest` | 1914 passed, 54 skipped |
| `uv run ruff check .` | All checks passed |
| `uv run ruff format --check .` | 257 files already formatted |
| `uv run python -m compileall -q src` | 성공 |
| 서버에서 모듈을 stdin으로 실행(전체, `--batch-job 8`) | 4장 보고. job 8 처리 상태 수가 batch_job 기록과 같음 |
| 표시 공고 3건(944·977·933)을 DB에서 직접 조회 | 4.2 「확인」 칸대로 이유가 맞음 |

- 생략·실행 불가 항목: 없음
- 최신 기준 브랜치 반영: `origin/develop`(243a79b0)까지 fast-forward한 뒤 위 검사를 다시 돌렸다.

## 6. 남은 것·위험

- 미충족 완료 기준: 리뷰와 develop Merge
- 남은 작업·위험
  - 서버 이미지에 들어가기 전에는 README 명령을 쓸 수 없다. 그때까지는 이번처럼 stdin으로 넘겨 돌린다.
  - 표시된 공고의 원인(944 가점·일정 없음, 977 영구임대 우선 대상, 933 접수기간 없음)은 이 티켓에서 고치지 않았다. 따로 티켓으로 본다.
  - 면적·근거 연결률은 지금 기준선으로는 아무것도 잡지 못한다. 면적을 주택 목록까지 보게 하려면 BE가 어느 칸을 보이는지에 맞춰 정의를 넓혀야 한다.
  - 같은 상품 이상치는 상품 안 공고 수가 적어(국민임대 9건이 가장 많음) 흔들린다. 공고가 쌓이면 나아진다.
