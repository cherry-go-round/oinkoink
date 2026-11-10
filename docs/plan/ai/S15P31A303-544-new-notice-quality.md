# S15P31A303-544 — 새 공고 자동 품질 지표 (정답 없이 처리 기록·DB로 보기)

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-544
- 브랜치: `feat/S15P31A303-544-new-notice-quality`
- 완료 기준:
  - [ ] 지표 정의와 계산 코드(크레딧 0, DB 읽기만)
  - [ ] 서버 공개 차수 전체로 첫 보고를 내고, 기준선보다 나쁜 공고 목록과 이유를 적는다
  - [ ] 배치마다 돌리는 방법(명령 또는 배치 요약)을 정해 문서에 적는다
  - [ ] pytest·ruff, 결과 문서, 리뷰와 develop Merge

## 왜 필요한가

배치가 하루 12건 남짓 새 공고를 저장한다(11/10 job 8은 14건). 평가셋에 없는 공고라 잘 뽑혔는지 볼 방법이 없다. 처리 기록(S3 `report.json`)과 DB만으로 공고마다 지표를 내고, 기준선보다 많이 나쁜 공고만 사람이 원문과 대조한다.

## 데이터 출처(11/10 서버 읽기 전용 확인)

- 대상: `notice_version.post_status = 'ACTIVE'`인 공고 버전의 현재 차수(`rule_revision`). 지금 37건이다.
- DB
  - `notice_revision.processing_status`
  - `assessment_rule.payload_json.method`(ENGINE·SELF_CHECK·UNSUPPORTED)
  - `notice_schedule.date_status`(FIXED·TBD·INDIVIDUAL_NOTICE)
  - `rental_terms.payload_json`, `recruitment_unit`·`recruitment_unit_region`
  - `document_requirement`, `evidence_link.owner_kind`
  - `notice.supply_type_mapping_id` → `supply_type_key`
- S3 `runs/{notice_version_id}/{rule_revision}/report.json`
  - `bundles[].attempts`·`failures`·`calls`
  - `processing_status`, `object_counts`

## 지표 정의

공고 버전마다 아래 값을 계산한다. 비율의 분모가 0이면 「해당 없음」으로 두고 표시를 띄우지 않는다.

| # | 지표 | 계산 | 출처 |
| --- | --- | --- | --- |
| 1 | 처리 상태 | COMPLETE / PARTIALLY_UNRESOLVED / 그 밖. 전체 비율도 낸다 | `notice_revision` |
| 2 | 첫 시도 통과율 | LLM을 부른 묶음 중 `attempts == 1`이고 `failures`가 빈 묶음의 비율 | report |
| 2b | 실패 이유 분포 | `failures` 각 줄의 앞머리 코드(예: `S6 NO_EVIDENCE`) 개수. 공고별·전체 | report |
| 3 | 직접 확인 비율 | 규칙 중 `method = UNSUPPORTED`의 비율 | `assessment_rule` |
| 4 | 빈 칸 비율 | 일정: `date_status ≠ FIXED` 비율. 임대조건: 보증금·월임대료가 모두 없는 행 비율(`value_status`가 NOT_STATED·INDIVIDUAL_NOTICE인 행은 빼고, 첫 보고 뒤 변경). 면적: 전용면적이 없는 임대조건 비율. 지역: 지역 연결이 없는 모집단위 비율 | DB |
| 5 | 같은 상품 이상치 | 같은 `supply_type_key` 공고가 3건 이상일 때만 센다. 규칙·일정·서류 수가 상품 중앙값의 0.5배 미만이거나 2배 초과 | DB |
| 6 | 근거 연결률 | 규칙·일정·임대조건·서류 중 `evidence_link`가 하나 이상 있는 비율 | DB |

- 「면적」 칸의 정확한 위치(`rental_terms.payload_json` 또는 `recruitment_unit.houses_json`)는 구현 때 BE가 읽는 칸에 맞춘다. 493 `READ_FIELDS`의 `rent_condition.exclusive_area_m2`를 따른다.

## 기준선과 표시 규칙

- 기준선은 대상 전체(공개 차수 전체)의 지표 중앙값이다. 배치 하나만 볼 때도 기준선은 전체로 잡는다.
- 아래 중 하나라도 걸리면 「사람이 볼 공고」로 표시하고 이유를 적는다.
  - 처리 상태가 COMPLETE·PARTIALLY_UNRESOLVED가 아님
  - report가 없는 차수(로컬 재추출 적재)는 표시하지 않고 건수만 적는다(첫 보고 뒤 변경)
  - 첫 시도 통과율이 중앙값보다 20%p 넘게 낮음
  - 직접 확인 비율이 중앙값보다 15%p 넘게 높음
  - 빈 칸 비율(일정·임대조건·면적·지역)이 중앙값보다 30%p 넘게 높음
  - 근거 연결률이 중앙값보다 10%p 넘게 낮음
  - 같은 상품 이상치(5번)
- 기준 값(20·15·30·10%p, 0.5·2배)은 코드 맨 위 상수로 둔다. 첫 보고를 본 뒤 너무 많이 걸리면 결과 문서에 근거를 적고 조정한다.

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/evaluation/notice_quality.py`(새 파일)
  - 지표 계산: 행 묶음(dict)을 받아 공고별 지표를 돌려주는 순수 함수. DB·S3 없이 테스트한다.
  - 읽기: DB(`conn.read_only = True`)와 S3 report를 읽어 위 행 묶음을 만든다.
  - 보고: 전체 요약(처리 상태 비율·실패 이유 상위·기준선), 공고별 표, 사람이 볼 공고 목록과 이유를 Markdown으로 낸다. `--json`이면 JSON으로 낸다.
  - CLI: `python -m oinkoink_ai.evaluation.notice_quality [--batch-job N] [--json] [--out 파일]`
    - `--batch-job`이 있으면 그 배치가 저장한 공고 버전만 표에 싣는다. 기준선은 전체로 잡는다.
- `ai/tests/evaluation/test_notice_quality.py`(새 파일)
  - 지표 6가지, 분모 0, 기준선·표시 규칙, 같은 상품 3건 미만이면 이상치를 세지 않는 경우
- `ai/README.md`: 「운영 점검」에 배치 뒤 돌리는 명령 한 줄과 읽는 법
- 결과 문서 `docs/result/ai/S15P31A303-544-new-notice-quality.md`: 첫 보고(공개 차수 37건)와 사람이 볼 공고 목록·이유

## 배치마다 돌리는 방법(완료 기준 3)

- 이번 티켓은 **명령**으로 정한다. 배치가 끝난 뒤 서버에서 아래처럼 돌린다. 크레딧은 0이다.

  ```sh
  sudo docker exec oinkoink-ai-worker python -m oinkoink_ai.evaluation.notice_quality --batch-job <id>
  ```

- 배치 끝 요약(`batch_job.summary_json`)에 지표를 넣는 방법은 워커 코드를 바꿔야 한다. 이 티켓에서는 하지 않는다.
- 머지·배포 전 첫 보고는 같은 모듈을 서버에 stdin으로 넘겨 돌린다(이미지에 아직 없음).

## 검증 — 단계 → 확인 방법

- 지표 계산 → `cd ai && uv run pytest tests/evaluation/test_notice_quality.py`
- 검사 묶음 → `uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`(ai/README 「검사 명령」 기준)
- 첫 보고 → 서버에서 읽기 전용으로 공개 차수 37건을 돌린다.
  - 11/10 job 8의 14건 합계·처리 상태가 batch_job 기록(COMPLETE 2·PARTIALLY_UNRESOLVED 12)과 맞는지 본다.
  - 표시된 공고 2~3건은 report의 `failures`·DB 행으로 이유가 맞는지 직접 본다.

## 하지 않을 것

- 추출·프롬프트·검증 규칙 고치기(표시된 공고의 원인 수정은 따로 티켓을 만든다)
- 배치 요약에 지표 넣기, 알림·대시보드
- 평가셋 정답과 비교(그건 `evaluation` 실행기 몫)
- LLM 재호출

## 열린 질문

- 표시 기준 값(20·15·30·10%p, 0.5·2배)은 추천값이다. 첫 보고를 보고 조정할지 정한다.
- 배치마다 돌리는 방법은 명령으로 추천한다. 배치 요약에 자동으로 넣는 쪽을 원하면 범위가 커진다(워커 코드 변경).
