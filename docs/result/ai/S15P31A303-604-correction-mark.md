# S15P31A303-604 — 정정공고 후속: 지난 정정 글 정정 표시 채우기와 배치 묶음 결과 점검

## 1. 머리말

- 티켓: [S15P31A303-604](https://ssafy.atlassian.net/browse/S15P31A303-604)
- 브랜치: `fix/S15P31A303-604-correction-mark`
- 계획서: [S15P31A303-604-correction-mark.md](../../plan/ai/S15P31A303-604-correction-mark.md)
- 한 줄 요약: 정정 표시가 빠진 저장 공고는 10·15 두 건이다. 표시를 채우는 적재 스크립트(Git 밖)를 만들어 로컬 DB에서 시험했다. 원공고가 DB에 있는데 못 묶은 정정은 0건이라 후속 티켓은 없다.

## 2. 구조

| 위치 | 내용 |
| --- | --- |
| `shim/2026-11-09/load-604/load_604.py`(Git 밖) | 적재 스크립트. `check`(시험 후 되돌림)·`load`·`verify`(읽기만) |
| `docs/plan/ai/S15P31A303-604-correction-mark.md`, `docs/result/ai/S15P31A303-604-correction-mark.md` | 계획서·결과 문서 |

저장소 코드는 바꾸지 않았다. 새로 저장되는 정정 글은 368부터 배치가 이미 표시를 남긴다(`build_notice_source`).

## 3. 점검 결과와 적재 방식

### 3.1 정정 표시가 빠진 저장 공고

저장된 23개 공고 버전의 현재 제목을 `read_post_kind`로 다시 읽었다(11/09, 읽기 전용).

| 공고 | 버전 | 제목 | `is_revision` |
| --- | --- | --- | --- |
| 10 | `NV-LH-2015122300021026-1` | [정정공고]인천논현2단지 국임임대주택 예비입주자 모집 공고 | false |
| 15 | `NV-LH-0000061206-1` | [정정공고]평택시.안성시 지역 10년 공공임대주택[리츠] 예비입주자 모집공고(2026.11.05) | false |
| 18~21 | 광주 영구임대 정정 4건(11/09 배치) | — | true(정상) |

나머지 17건은 원공고 제목이다(QA 공고 4건 포함).

### 3.2 묶여야 했는데 못 묶은 정정

서버에서 LH·SH·GH 목록을 30일 창(10/10~11/09)으로 받아(목록만) 정정·취소 글마다 아래를 봤다.

- `CorrectionLinks.find_saved_original`로 저장된 원공고를 찾는지
- 같은 목록에 원공고 글이 있는지
- 제목 앞부분이 같은 저장 공고가 있는지

| 구분 | 건수 | 결과 |
| --- | --- | --- |
| LH 정정 글 | 23 | 모두 원공고가 DB에 없다 |
| └ 같은 목록에 원공고 있음 | 11 | 정정 글 때문에 원공고를 처리하지 않았다(`skipped_superseded`). 예: 인천논현2단지 21024, 평택·안성 리츠 61201, 광주 영구임대 20966~20969, 인천 남동구 20987 |
| └ 원공고가 목록에 없음 | 12 | 원공고가 수집 창 밖이다(광주 쌍촌·각화·우산3 등 「모집공고일 2026.02.19」, 창녕영산 1차 정정 등) |
| SH·GH 정정 글 | 0 | — |
| **원공고가 DB에 있는데 제목이 달라 놓친 것** | **0** | 후속 티켓 없음 |

- 11/09 `unlinked_corrections` 4건(공고 18~21)은 원공고(20967~20968 등)를 같은 목록 때문에 처리하지 않아 새 공고가 된 경우다. 설계대로다.
- `linked_corrections` 0은 저장된 원공고에 정정이 아직 없었다는 뜻이고, 맞는 값이다.
- 11/07·11/08 배치 로그는 ai-worker를 다시 만들면서 지워졌다. 그 배치의 `skipped_superseded`·`unlinked_corrections`는 같은 30일 목록 대조로 대신했다.

### 3.3 적재 방식(`load_604.py`)

- 대상은 고정 목록이 아니라 실행할 때 다시 찾는다. 현재 제목이 정정 글(CORRECTION·MARKED)인데 `payload_json.is_revision`이 true가 아닌 공고 버전이다. 11/09 기준으로는 10·15 두 건이다.
- `payload_json`에 `is_revision: true`, `revision_reason: 제목`을 더한다. 배치가 묶지 못한 정정 글에 넣는 값과 같다.
- 새 차수를 만들지 않는다. 정정 여부는 공고 버전 칸이라 추출 차수와 상관없다. GMS·Upstage·S3도 부르지 않는다.
- UPDATE에 「아직 false인 것만」 조건을 걸어 다시 돌려도 같다.
- 바꾼 뒤 BE 목록 쿼리와 같은 식(`coalesce(v.version_no > 1 or (v.payload_json->>'is_revision')::boolean, false)`)으로 `corrected`를 출력한다.

### 3.4 적재 방법(재현님)

```bash
scp -i "<키>" shim/2026-11-09/load-604/load_604.py ubuntu@k15a303.p.ssafy.io:/tmp/load_604.py
ssh -i "<키>" ubuntu@k15a303.p.ssafy.io 'sudo docker cp /tmp/load_604.py oinkoink-ai-worker:/tmp/load_604.py'
ssh -i "<키>" ubuntu@k15a303.p.ssafy.io 'sudo docker exec -e PYTHONIOENCODING=utf-8 oinkoink-ai-worker python -I /tmp/load_604.py check'
ssh -i "<키>" ubuntu@k15a303.p.ssafy.io 'sudo docker exec -e PYTHONIOENCODING=utf-8 oinkoink-ai-worker python -I /tmp/load_604.py load'
ssh -i "<키>" ubuntu@k15a303.p.ssafy.io 'sudo docker exec -e PYTHONIOENCODING=utf-8 oinkoink-ai-worker python -I /tmp/load_604.py verify'
```

- `check`에서 대상 2건(공고 10·15)과 `corrected=True`가 보이면 `load`한다.
- `verify`가 「0건」, 종료 코드 0이면 끝이다.
- 그다음 앱 공고 목록·홈에서 두 공고에 「정정」 배지가 붙는지 본다.
- ai-worker를 다시 만들면 컨테이너 안의 `/tmp/load_604.py`는 사라진다. 그 경우 `docker cp`부터 다시 한다.

## 4. 검증 결과

| 확인 방법 | 결과 |
| --- | --- |
| 서버 저장 공고 23개 버전 제목·`is_revision` 조회(읽기 전용) | 3.1 표 |
| 서버 LH·SH·GH 30일 목록 대조(목록만, 읽기 전용) | 3.2 표 |
| 로컬 `pg-test`에 원공고 1건과 정정 표시 없는 정정 글 1건(제주 샘플)을 넣고 `verify → check → verify → load → load → verify` | 아래 결과 |
| └ `verify` | 1건, 종료 코드 1 |
| └ `check` | 1건을 바꾸고 `corrected=True`를 출력한 뒤 되돌림. 다음 `verify`도 1건 |
| └ 첫 `load` | 1건 바꿈 |
| └ 두 번째 `load` | 0건(다시 돌려도 같음) |
| └ 마지막 `verify` | 0건, 종료 코드 0 |
| └ 원공고 | `is_revision` false 그대로 |
| 로컬 DB에서 `SET ROLE ai_worker` 뒤 같은 UPDATE | 1행 바뀜(권한·트리거 문제 없음), 되돌림 |

- 저장소 코드는 바뀌지 않아 pytest·ruff는 다시 돌리지 않았다. 문서만 커밋한다.
- 최신 기준 브랜치 반영 여부: 607 머지 뒤 `origin/develop`에서 브랜치를 땄다. 커밋 전에 다시 fetch해 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 서버 적재와 앱 「정정」 배지 확인(재현님)
  - 리뷰와 develop Merge(문서만)
- 남은 작업·위험: 없음. 제목 규칙으로 정정 글이 아닌데 정정으로 읽히는 공고가 있으면 함께 채워진다. `check` 출력의 대상 목록을 보고 `load`한다.
