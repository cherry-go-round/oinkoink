# AI 파이프라인 한 장 요약

공고 한 건이 수집부터 판정 API까지 어떻게 지나가는지 적는다. 단계마다 자세한 규칙은 오른쪽 칸의 README에 있다. 운영 절차는 [서버 운영 절차](operations.md), 지난 작업은 [결과 문서 색인](result-index.md)에 있다.

```mermaid
flowchart LR
    T[BE 스케줄러<br>매일 05:00] -->|POST /internal/batches| A[ai-api<br>batch_job 행]
    A --> W[ai-worker serve<br>대기 배치 가져가기]
    W --> C[수집<br>LH·SH·GH 목록·상세·첨부]
    C --> R[원본 S3 raw/<br>HWP→PDF converted/]
    R --> P[파싱<br>Upstage → 조항]
    P --> N[공고 단위 준비<br>공고일·경로·모집단위]
    N --> B[묶기<br>조건·데이터·서류 …]
    B --> X[추출<br>Claude API Batch / GMS]
    X --> V[변환·검증<br>재추출 1회]
    V --> F[공고 단위 마무리<br>경로 맞추기·합치기]
    F --> S[저장<br>새 차수·공개]
    S --> J[판정 API<br>/internal/judgments]
```

## 단계

| 단계 | 하는 일 | 저장·결과 | 코드·README |
| --- | --- | --- | --- |
| 트리거 | BE 스케줄러(`NOTICE_BATCH_SCHEDULER_ENABLED`, 기본 꺼짐, cron 기본 05:00 KST)가 ai-api에 배치를 넣는다. ai-api는 행만 넣고 바로 답한다 | `housing.batch_job` | `api/batches.py`, `worker/README.md` 「실행 위치·시각」 |
| 배치 | ai-worker(1개만)가 대기 배치를 하나씩 가져가 기관 수집 → 공고별 처리 → 요약으로 닫는다. 기관마다 공고 상한(`BATCH_MAX_NOTICES`)·크레딧 몫(`BATCH_CREDIT_LIMIT`)을 나눈다 | `batch_job` 요약, 수집시도 | `worker/batch.py`, `worker/README.md` 「배치 흐름」 |
| 수집 | 기관 목록(최근 `BATCH_COLLECT_DAYS`일)에서 상품을 정하고, 이미 저장한 글을 거르고, 정정·취소 글을 원공고 새 버전으로 묶는다. GH는 같은 글 첨부가 바뀌면 새 버전 | 공고·공고 버전·문서 행 | `collect/`, `collect/README.md` |
| 원본·변환 | 첨부 원본을 해시로 한 번 둔다. HWP·HWPX는 soffice로 보기용 PDF를 만들어 그 PDF를 파싱한다(근거 좌표가 앱 뷰어 PDF와 맞다) | S3 `raw/{hash}`, `converted/{hash}.pdf` | `worker/convert_pdf.py`(523) |
| 파싱 | Upstage 응답 → 블록·제목 경로·항목·표 행 조항. 주택목록 xlsx·PDF는 LLM 없이 시트 행으로 | 조항(`source_evidence`), 파싱 결과 S3 | `parse/`, `parse/README.md` |
| 공고 단위 준비 | 공고일, 신청 경로(계층 × 일반·우선), 모집 구분·모집단위 | — | `extract/notice_prep.py` |
| 묶기 | 조항을 묶음으로 나누고 종류(조건·데이터·선정방식·서류·전환·중복·공고 행동·임대기간)를 정하고, 참조(공통 기준 절·정의·별표)를 붙인다 | — | `extract/bundles.py`, `extract/README.md` |
| 추출 | 묶음마다 구조화 출력으로 부른다. 서버 배치는 Claude API Message Batches(50% 할인)·1시간 프롬프트 캐시, 크레딧이 떨어지거나 일부 묶음 재추출은 GMS. 같은 요청은 기록(S3 `llm/`)을 재생해 다시 과금하지 않는다 | 처리 기록 | `extract/rules.py`·`prompts.py`, `worker/llm_batch.py`·`llm_cache.py`, `core/llm.py` |
| 변환·검증 | LLM 출력 → 규칙·기준표·세대범위 등. 카탈로그 밖 칸·선택지 밖 값은 미등록(확인 필요)으로. 숫자·날짜 원문 대조, 빠뜨림·다른 계층·문제 모양을 재추출 사유로 1회 다시 부른다 | `validation_status`·확정도 | `extract/convert.py`, `validate/`, `validate/README.md` |
| 공고 단위 마무리 | 경로 id 맞추기, 같은 규칙 합치기·충돌, 모집단위 합치기, 서류·전환·중복 제한 마무리, 지역·총 호수·전용면적 채우기 | — | `validate/notice_finish.py`·`notice_data.py`·`notice_docs.py`, `extract/unit_*.py` |
| 저장 | 공고 버전 1개 × 차수 1개 = 트랜잭션 1개. 공개한 차수는 트리거가 고치지 못하게 막는다. 정정 새 버전이면 정정 요약을 같이 저장한다. 저장 뒤 단지 위치·주변 시설·평면도를 채운다 | `housing.*`, S3 `runs/{공고 버전}/{차수}/report.json`·`llm/` | `store/`, `worker/complexes.py`·`floor_plans.py`, `geo/`, `floor_plan/` |
| 판정 | BE가 공고 버전·사람 스냅샷을 보내면 공개 차수를 읽어(워커마다 캐시) 경로별 판정·물을 칸·순위·가점·서류를 낸다. 판정을 연 상품(`supply_type_mapping.judgment_enabled`)만 판정한다 | 응답만(저장은 BE) | `judgment/`, `api/README.md`, `store/bundle_store.py` |

## 실패하면

- 공고 하나의 오류는 그 공고만 실패로 세고 배치는 계속한다. 일시 오류(Upstage·GMS·Claude API)는 저장하지 않고 미뤄, 다음 배치가 기록을 재생하며 이어 간다.
- 공고문 파싱 실패·경로 붕괴는 문서만 든 FAILED 차수로 남기고 공개하지 않는다. 이전 차수·버전은 그대로 판정에 쓴다.
- 자세한 표: `worker/README.md` 「실패 처리」.

## 품질은 어디서 보나

- 상품별 판정 개방: 평가셋 + 평가 실행기(`ai/eval/README.md`, `evaluation/`). 합격한 상품만 판정을 연다.
- 새 공고: 배치 뒤 품질 지표(544, [서버 운영 절차](operations.md) 「배치 뒤 품질 지표」).
