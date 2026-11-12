# worker

ai-worker 배치의 진입점과 공고 1건 처리 흐름을 둔다. 외부 LLM·Upstage 호출은 worker에서만 일어난다.

## 실행 위치·시각 (10/29 B안)

- backend(Spring) 스케줄러가 정한 시각에 ai-api 배치 트리거를 부른다. ai-api는 `batch_job` 행만 남기고 바로 답한다.
- 시각: 매일 05:00 KST(390). 기본은 꺼져 있다. `run_batch`가 `kind`를 쓰지 않아 접수 임박 호출(`NEAR_DEADLINE`)은 같은 수집을 한 번 더 할 뿐이므로 부르지 않는다.
- 계속 떠 있는 ai-worker 컨테이너가 대기 배치를 `FOR UPDATE SKIP LOCKED`로 하나씩 가져간다. 수집 전용 컨테이너는 없다.
- **ai-worker는 1개만 띄운다.** 시작할 때 실행 중으로 남은 배치를 끊긴 것으로 보고 닫는다(391). 같은 DB를 보는 `serve`를 하나 더 띄우면 돌고 있는 배치를 닫는다. 프로세스를 늘리려면 이 방식을 바꿔야 한다.

## 파일

| 파일 | 내용 |
| --- | --- |
| `__main__.py` | `python -m oinkoink_ai.worker <명령>`. 명령: `serve`(기본), `run-local`, `collect-lh`·`collect-sh`·`collect-gh`, `fill-complexes`, `fill-house-complexes`, `refresh-nearby`, `fill-floor-plans`, `convert-pdf`, `relocate-evidence`, `reextract-plan`·`reextract`·`reextract-backfill`·`reextract-docs`. 서버에서 언제 쓰는지는 [서버 운영 절차](../../../docs/operations.md) |
| `pipeline.py` | `run_notice(source, deps)`: 공고 버전 1개를 끝까지 처리한다. 입력은 수집 결과 모양 `NoticeSource`(배치 흐름이 수집 결과로 만든다). `extra_documents`(양식·단지 이미지·카탈로그)는 파싱하지 않고 문서 행으로만 저장한다 |
| `relocate_evidence.py` | 523 전에 원본 HWP·HWPX로 파싱한 근거 조항을 보기용 PDF 위치로 옮긴 다음 차수 만들기(615, 일회성 `relocate-evidence`). 같은 구조(블록·항목·표 행)의 새 조항 중 글자가 같은 것 → 같은 쪽 이어진 블록 → 길이 비 0.8 이상으로 품는 것 순서로 맞추고, 못 맞추면 옛 조항을 둔다 |
| `convert_pdf.py` | HWP·HWPX를 보기용 PDF로 바꾸기(523). `convert_to_pdf`는 `soffice`(LibreOffice + H2Orestart, ai 이미지에 있음)를 파일마다 새 임시 프로필로, 120초 제한으로 실행한다. 바꾼 PDF는 S3 `converted/{원본 content_hash}.pdf`에 한 번만 두고 문서 계약 칸 `converted_s3_key`에 남긴다(BE A9·A10이 읽는다). 바꾸지 못하면 칸을 비우고 처리를 계속한다. 파이프라인에는 진짜 저장소를 쥔 `build_pdf_converter(store)`를 넘긴다. 회차 모으기(쓰기를 버리는 저장소)에서도 PDF가 한 번 남아야 다시 바꾸지 않고, PDF 바이트가 매번 달라 파싱도 다시 부르지 않는다(531). `backfill_converted_pdfs`는 일회성 `convert-pdf` |
| `complexes.py` | 저장한 공고의 단지 위치·주변 시설 채우기(505·507·506). 배치가 공고를 저장한 뒤 부르고, `fill-complexes`·`fill-house-complexes`가 지난 공고에 쓴다. 위치·시설 계산은 `geo/` |
| `floor_plans.py` | 주택형별 평면도 채우기(623). 배치가 저장 뒤 부르고, `fill-floor-plans`가 지난 공고에 쓴다. 찾기는 `floor_plan/` |
| `reextract.py`·`reextract_commands.py` | 일부 묶음만 다시 부르기(500). 문제 모양(`validate/shapes.py`)에 맞는 묶음만 GMS로 부르고 나머지는 처리 기록을 재생한다 |
| `batch.py` | `run_batch(job, …)`: 배치 한 번(294). 기관 수집 → 상품 분류 → 공고별 `run_notice` → 수집시도·요약 → `finish_batch_job`. 아래 "배치 흐름" |
| `llm_cache.py` | GMS 응답 기록(230, 360). 같은 요청(모델·지시·입력·출력 형식)이면 GMS를 다시 부르지 않고 0크레딧으로 쓴다. serve는 S3 `llm/`, `run-local`은 `--store-dir/llm-cache/`. 기록 키는 지시문 글만 보고, 사용량에 캐시 토큰·배치 여부를 남긴다(515) |
| `llm_batch.py` | Claude API 직접 호출(515). `LLM_PROVIDER=anthropic`이고 `ANTHROPIC_API_KEY`가 있으면 공고마다 Message Batch 회차로 `llm_cache` 기록을 채운다: 저장 없이 파이프라인을 돌려 기록에 없는 요청을 모으고(재추출·서류처럼 앞 결과가 필요한 요청은 다음 회차), 배치(50% 할인)로 보내 결과를 기록한다. 지시문에는 1시간 프롬프트 캐시를 붙인다. 회차마다 최대 `ANTHROPIC_BATCH_WAIT_MINUTES`(30) 기다리고 넘으면 취소해 끝난 결과만 쓴다. 기록하지 못한 요청은 마지막 실행에서 바로 부른다. 크레딧이 떨어지면 그날 남은 처리를 GMS로 한다. 서버 배치는 그날 공고 전체를 회차마다 Batch 하나로 채운다(`fill_many`, 529) |

### `serve` (기본, 컨테이너 명령)

- 시작 검사:
  - `GMS_API_KEY`·`UPSTAGE_API_KEY`·`POSTGRES_PASSWORD`·`AWS_ACCESS_KEY_ID`·`AWS_SECRET_ACCESS_KEY`·`S3_BUCKET` 중 빈 것이 있으면 코드 2로 끝난다.
  - DB에 붙지 못하면 코드 1로 끝난다.
  - 배포는 이 종료를 실패로 보고 이전 버전으로 되돌린다.
- `WORKER_POLL_SECONDS`(기본 30)마다 대기 배치를 본다. 실행 중의 DB 오류는 기록만 하고 다음 차례에 다시 본다.
- SIGTERM·Ctrl+C를 받으면 지금 배치를 마치고 나간다.
- `DATA_GO_KR_KEY`(LH 목록·상세 API)도 시작 검사에 들어간다(294). 서버 `ai-worker.env`에 없으면 배포가 실패로 되돌아간다.
- 가져간 배치는 `batch.run_batch`가 돈다(아래 "배치 흐름"). 배치가 예상하지 못한 예외로 끝나면 FAILED(오류 칸은 예외 이름만)로 닫아 RUNNING으로 남기지 않는다.

### 배치 흐름 (`batch.py`, 294)

1. 기관 수집기 목록을 차례로 돈다. LH(`LHCollector`, 유형 06·13), SH(`SHCollector`, `SH_SUPPLY_TYPES`, 기본 주택임대 종류 전체, 295), GH(`GHCollector`, 전체 분류, 296).
2. 기관마다 목록을 `오늘(KST) - BATCH_COLLECT_DAYS`(기본 14일) ~ 오늘로 받는다. 목록 단계에서 이미 저장한 게시글(`notice.agency` + `original_source_notice_id`)과 상품을 못 정한 게시글(UNCLASSIFIED, `collect/products.py`가 목록 유형 코드·제목으로 판단)을 거른다. 남은 게시글을 접수가 끝난 글(목록 상태 「마감」·지난 마감일)은 맨 뒤, 정정 글은 앞, 정정 글끼리는 게시일 오래된 순, 나머지는 마감일 이른 순(같으면 게시일 최신순)으로 세운 뒤(518·549, `collect/ordering.py`) 기관마다 `BATCH_MAX_NOTICES`(기본 5)건만 상세·첨부를 받는다(기관당 상한, 503). 앞 기관 후보가 많아도 뒤 기관이 처리된다. 처리하지 않을 공고의 첨부를 매 배치 다시 받지 않게 하려는 것이다. 원공고의 새 버전으로 저장한 정정 게시글(버전 `source_notice_id`)도 저장한 게시글로 센다.
   - 정정·취소(367·368, `collect/corrections.py`): 강한 정정 글(LH `[정정공고]`, SH `[정정]`·`[수정]`·`(수정)` 등)은 정정 표시·날짜 괄호를 뗀 공고명과 상품이 같고, 두 제목에 공고일이 있으면 날짜도 같은 저장 공고가 하나뿐이면 그 공고의 다음 버전(`TITLE_KEYWORD`)으로 저장하고 이전 버전을 `SUPERSEDED`로 바꾼다. 못 찾은 정정 글과 약한 표시 글(`주택정보 추가` 등)은 새 공고(버전 1)지만 `is_revision`·`revision_reason`을 남긴다(`unlinked_corrections`). 같은 목록에 정정·취소 글이 있는 원공고는 처리하지 않는다(`skipped_superseded`). 취소 글(`[취소공고]`·`[취소]`)은 처리하지 않고(`skipped_cancelled`) 저장된 원공고의 현재 버전을 `CANCELLED`로 바꾼다(`cancelled`). 
   - GH 같은 글 정정(366): GH 차례 맨 앞에 저장한 GH 공고 중 현재 버전이 ACTIVE이고 접수 마감 전(일정이 없으면 공고일 60일 안)인 것을 `BATCH_RECHECK_LIMIT`(기본 20)건, 마지막 상세 시도가 오래된 것부터 상세만 다시 받는다(`rechecked`, 크레딧 없음). 첨부 주소(`v=` 갱신 시각 포함)가 저장 때와 다르면 첨부를 받아 같은 공고의 다음 버전(`SAME_POST`, 사유 「첨부 갱신: 새 파일」)으로 처리하고 이전 버전을 `SUPERSEDED`로 바꾼다(`recollected`). 기관 상한 안에서 새 글보다 먼저 처리하고, 몫이 없으면 `recollect_deferred`로 센다(다음 배치가 다시 찾는다).
   - 정정 요약(607, `extract/change_summary.py`): 원공고의 다음 버전으로 저장할 때(정정 묶기·같은 글 다시 받기) 직전 버전의 공개 차수를 읽어 일정·임대조건·공급 배정·전환 기준·신청자격(등급 필수 규칙·값참조표·세대범위)·서류를 `natural_key`로 비교하고 `change_summary`를 함께 저장한다(LLM 없음). 근거 조항 글(`text_hash`)이 그대로인 차이는 `excluded_noise`, 바뀐 것이 없으면 NO_DIFF, 한쪽이 FAILED 버전이면 NOT_COMPUTED, 비교가 실패하면 FAILED다(`change_summary_*`로 센다). 직전 버전을 읽지 못하면 요약 없이 저장한다(`change_summary_skipped`). 어느 경우도 공고 처리 결과는 그대로다.
3. 수집상태가 COMPLETE인 공고만 처리한다. 상세 실패·첨부 누락은 저장하지 않아 다음 배치가 다시 받는다.
4. 배치 크레딧 상한(`BATCH_CREDIT_LIMIT` 기본 100,000 추정 크레딧) 안에서 공고마다 `NoticeSource`를 만들어 `run_notice`를 돌고 저장한다(공고 1건 = 트랜잭션 1개). 크레딧은 기관마다 몫(남은 크레딧 ÷ 남은 기관 수)을 나누고, 앞 기관이 덜 쓴 몫은 뒤 기관으로 넘어간다(503). 몫을 다 쓴 기관의 남은 공고는 처리하지 않는다(다음 배치가 다시 만난다). 몫이 이미 없는 기관은 상세·첨부를 받지 않는다. 크레딧은 공고를 시작하기 전에만 보므로 공고 한 건만큼 넘을 수 있다.
   - 식별값: `N-{기관}-{게시글 id}`, `NV-{기관}-{게시글 id}-1`, `source_post_key = {기관}:{게시글 id}`.
   - 파싱 입력: 받은 `ANALYZE`·`NOTICE_FALLBACK` 첨부 중 양식(FORM)이 아닌 것. 바이트는 저장소 `raw/`에서 읽는다.
   - 문서 행만: 양식·단지 이미지·카탈로그(받지 않았으면 `s3_key` NULL, 형식은 파일명으로 짐작).
5. 공고 하나의 처리 오류는 그 공고만 `failed`로 세고 계속한다. 다시 보내도 같은 외부 오류(GMS·Upstage 400·401 등)와 목록 실패는 배치를 FAILED로 끝낸다.
6. 수집시도를 `batch_job_id`(저장한 공고면 `notice_version_id`도)와 함께 넣고, 요약(`listed`·`skipped_saved`·`unclassified`·`candidates`·`collect_*`·`processed`·`saved_*`·`deferred`·`deferred_by_limit`·`failed`·`est_credits`)으로 배치를 끝낸다.
- 공고는 한 번에 하나씩 처리한다.
- Claude API 직접 호출(529): 4단계에서 공고를 바로 처리하지 않고 처리 목록에 모은다. 세 기관을 다 돈 뒤 목록 전체의 Message Batch 회차를 한꺼번에 채우고(회차마다 Batch 하나, 서류 순서·공고 크레딧 상한은 공고별), 목록 순서대로 공고마다 처리·저장한다. 회차를 기다리는 시간이 공고 수와 상관없이 회차 수만큼만 든다(515 공고별 회차: 공고당 10~17분).
  - 실제 크레딧은 회차가 끝나야 알 수 있어, 모을 때는 공고마다 `BATCH_NOTICE_CREDIT_ESTIMATE`(기본 2,500)로 기관 몫을 센다. 요약 `est_credits`는 실제 추정 크레딧이다.
  - 수집시도는 처리 뒤에 남긴다(저장한 버전 id를 붙이려고).
  - 회차 중 크레딧이 떨어지면 남은 목록을 GMS로 처리하고, 이때는 실제 크레딧으로 배치 상한을 본다(GMS 단가로 몇 건만, 나머지는 `deferred_by_limit`). 회차 일시 오류면 모은 공고를 모두 미루고(`deferred`), 401 같은 오류면 배치를 FAILED로 끝낸다.
  - 같은 원공고의 정정 글 두 개가 한 배치에 있으면 두 번째 글의 버전 id가 모을 때와 달라 기록 키가 어긋날 수 있다. 그 요청은 처리 때 바로 부른다(할인만 놓친다).

### `run-local` (개발·제주 실행)

```bash
uv run --env-file .env python -m oinkoink_ai.worker run-local manifest.json --store-dir .local-store --out .local-runs [--save-db] [--s3] [--credit-limit 25000]
```

- 목록 파일(JSON)에 공고 메타(`NoticeSource` 칸)와 파일 목록(`path`·`document_kind`·`file_format`·`source_label`·`source_url`)을 적는다. 형식은 `load_manifest`와 `tests/worker/test_main.py`에 있다.
- **실제 Upstage·GMS를 부른다(크레딧).** 파싱 응답·원본·처리 기록은 `--store-dir` 폴더에 둔다. 같은 파일을 다시 돌리면 Upstage를 다시 부르지 않는다.
- GMS 응답은 `--store-dir/llm-cache/`에 남는다(230). 지시나 묶음 본문을 고치고 다시 돌리면 바뀐 묶음만 과금된다.
- `--s3`: 원본·파싱 응답·처리 기록을 실제 S3(`S3_BUCKET`)에 쓴다. 개발 서버 DB에 넣을 때 BE가 원문 파일(A9)을 열 수 있게 하려는 것이다. 실제 버킷에 쓰므로 실행 전에 확인을 받는다.
- `--replay DIR`: GMS 대신 앞 실행의 처리 기록(`runs/…/llm/`)을 묶음 id로 재생한다(0크레딧). P2c·검증·P6b를 고친 뒤 결과만 다시 만들 때 쓴다. `--live SELECTION`처럼 지정한 묶음만 실제 GMS를 부른다(230: SH 선정방식만 새로). 기록이 없는 다른 묶음은 멈춘다.
- `--provider anthropic`: Claude API 직접 호출과 Message Batch 회차로 처리한다(515, `ANTHROPIC_API_KEY` 필요, 실제 과금). 처리 기록 `report.json`의 `batch`에 회차·배치 id·토큰(캐시 쓰기·읽기 포함)·추정 크레딧이 남는다. GMS 키가 없으면 직접 호출만 쓴다. 목록 파일을 여럿 주면 서버 배치처럼 회차를 합쳐 채우고(529), 결과는 공고마다 `--out/{공고 버전 id}/`에 쓴다.
- `--dry-run`: 파싱 → 묶음 나누기까지만 하고 GMS를 부르지 않는다(499 개발셋). 묶음표(제목 경로·글자 수·본문)와 경로 목록을 `report.json`에 쓴다. `--save-db`·`--live`와 함께 쓰지 않는다.
- `--credit-limit`: 이번 실행의 공고당 크레딧 상한. 주지 않으면 `GMS_NOTICE_CREDIT_BASE + GMS_NOTICE_CREDIT_PER_PAGE × 쪽수`(기본 2,000 + 500 × 쪽수)다. 주택목록 문서 쪽은 세지 않는다(512, PDF 주택목록은 주택을 읽지 못한다. 514).
- `--out`에 `extraction-result.json`·`report.json`을 쓴다. `--save-db`면 `POSTGRES_*` DB에 저장한다.
- 두 폴더는 Git에 올라가지 않는다(루트 `.gitignore`).

### `collect-lh`·`collect-sh`·`collect-gh` (기관 수집 확인용, 279·295·296)

```bash
uv run --env-file .env python -m oinkoink_ai.worker collect-lh --from 2026-10-01 --to 2026-10-31 --types 06 --limit 5 --store-dir .local-store --out .local-runs/collect-lh.json [--s3]
uv run --env-file .env python -m oinkoink_ai.worker collect-sh --from 2026-08-01 --to 2026-11-01 --types 07 --limit 3 --store-dir .local-store --out .local-runs/collect-sh.json [--s3]
uv run --env-file .env python -m oinkoink_ai.worker collect-gh --from 2026-08-01 --to 2026-11-01 --types 01 --limit 3 --store-dir .local-store --out .local-runs/collect-gh.json [--s3]
```

- 공공데이터포털 LH 목록·상세 API와 LH 첨부 서버만 부른다(크레딧 없음). `DATA_GO_KR_KEY`가 필요하다.
- 원본은 `--store-dir`(또는 `--s3`면 실제 S3)의 `raw/`에, 수집 결과(공고·첨부·수집시도)는 `--out` JSON에 쓴다. DB에는 쓰지 않는다(DB 저장은 배치 흐름 `serve`).
- `--types`는 LH면 상위 유형 코드(기본 `06,13`), SH면 주택임대 종류 코드(기본 전체), GH면 분류 코드(`searchCate`, 기본 전체), `--limit`은 앞에서부터 상세·첨부를 받을 공고 수다. 목록이 실패하면 코드 3으로 끝난다.
- `--ids`(쉼표)를 주면 목록은 기간으로 받고 그 게시글만 상세·첨부를 받는다(499 개발셋 표본). 나머지는 `skipped_notice_ids`에 남는다.
- `collect-sh`는 SH 청약 게시판만 부르고 키가 필요 없다. 처음 요청 전에 `robots.txt`를 확인한다.
- `collect-gh`는 GH 청약센터와 CDN만 부르고 키가 필요 없다. 처음 요청 전에 두 호스트의 `robots.txt`를 확인한다.

### `fill-complexes` (저장한 공고의 단지 위치 채우기, LH 505·GH·SH 507)

```bash
uv run --env-file .env python -m oinkoink_ai.worker fill-complexes --from 2026-09-01 --to 2026-11-07
uv run --env-file .env python -m oinkoink_ai.worker fill-complexes --agency GH --ids NV-GH-845-1
```

- `--agency`(기본 LH). LH는 `--from`·`--to` 기간, GH·SH는 `--ids`로 고른다. GH는 공고 상세의 지구 묶음, SH는 SH주택정보 단지 검색 주소를 단지로 쓴다(`geo/README.md`).
- LH는 DB에 저장된 LH 공고(현재 버전)만 고른다. 그 기간의 LH 목록을 받아 같은 게시글의 상세를 다시 받고, 단지 목록(`dsSbd`)으로 위치·주변 시설을 찾아 `notice_complex`에 저장한다. 첨부는 받지 않는다.
- 배치(`serve`)는 공고를 저장한 뒤 같은 일을 한다(`worker/complexes.py`). 배치는 저장한 공고를 다시 받지 않아서, 505 전에 저장한 공고는 이 명령으로 채운다.
- `DATA_GO_KR_KEY`·`POSTGRES_*`가 필요하다. `JUSO_API_KEY`·`VWORLD_API_KEY`가 비면 단지는 위치 없이(`SKIPPED`) 저장하고, `KAKAO_REST_API_KEY`가 비면 주변 시설만 뺀다.
- 같은 원문 주소의 좌표가 이미 DB에 있으면 외부 API를 다시 부르지 않는다. 다시 돌려도 행은 덮어쓴다.

### `fill-house-complexes`·`refresh-nearby`·`fill-floor-plans`

```bash
python -m oinkoink_ai.worker fill-house-complexes [--ids NV-M08-1]   # 기관 단지가 없는 매입임대에 주택목록 건물 위치(506)
python -m oinkoink_ai.worker refresh-nearby                        # 주변 시설이 옛 종류인 단지 행만 다시(520)
python -m oinkoink_ai.worker fill-floor-plans [--agency LH,SH,GH] [--ids NV-…] [--refresh]  # 평면도(623·628)
```

- 셋 다 배치가 새 공고에서 같은 일을 하고, 이 명령은 지난 공고나 종류가 바뀐 행에 쓴다. 자세한 것은 `geo/README.md`·`floor_plan/README.md`.
- `refresh-nearby`는 카카오 로컬만 부르고, 지금 종류인 행은 건너뛰어 다시 돌려도 된다.

### `convert-pdf` (저장한 HWP·HWPX 첨부를 보기용 PDF로 바꾸기, 523)

```bash
python -m oinkoink_ai.worker convert-pdf          # 대상 파일·문서 행 수만 센다
python -m oinkoink_ai.worker convert-pdf --apply  # 바꿔서 S3에 두고 문서 행에 남긴다
```

- `soffice`가 있는 ai 이미지 안에서 돌린다(로컬 macOS의 LibreOffice에는 HWP 확장이 없다). `POSTGRES_*`·S3 설정이 필요하다.
- 받아 둔 HWP·HWPX(`s3_key` 있음) 중 `payload_json.converted_s3_key`가 없는 문서를 원본 해시별로 한 번 바꾸고, 같은 해시의 문서 행에 키를 더한다. 원본 칸(`s3_key`·`content_hash`)은 건드리지 않는다.
- 파일마다 커밋한다. 이미 남긴 문서는 건너뛰므로 다시 돌려도 된다. 바꾸지 못한 파일이 있으면 종료 코드 1이다.
- 배치(`serve`)는 새로 처리하는 공고에서 같은 일을 한다. 이 명령은 523 전에 저장한 공고용이다. 이미 적재한 결과를 다시 적재하면(`payload_json`을 다시 씀) 키가 빠질 수 있어 이 명령을 다시 돌린다.

### `relocate-evidence` (원본 HWP로 파싱한 근거 조항을 보기용 PDF 위치로 옮기기, 615)

```bash
python -m oinkoink_ai.worker relocate-evidence NV-M08-1 NV-YJ26-1          # 맞추기 결과만 로그에
python -m oinkoink_ai.worker relocate-evidence NV-M08-1 NV-YJ26-1 --apply  # 새 차수를 저장·공개
```

- 523 전에 원본 HWP·HWPX로 파싱한 문서(파싱 결과 키가 원본 해시 기준, 보기용 PDF 있음) 중 근거 연결이 있는 조항만 대상이다. 그 문서의 보기용 PDF를 Upstage로 파싱해 글자로 맞춘다(`relocate_evidence.py`).
- 맞춘 조항은 원문 그대로 위치만 바꾼 새 조항(`<원래 id>-n<차수>`)이 되고, 근거 연결이 새 id를 가리키는 다음 차수가 된다. 객체(규칙 등)는 그대로이고 LLM은 부르지 않는다. 조항 행은 트리거가 UPDATE를 막아 고치지 않는다.
- 기본은 DB·S3를 읽기만 한다(Upstage는 부르고 파싱 캐시는 남기지 않음). `--apply`면 파싱 캐시를 남기고 공고 버전마다 커밋하며, 보고를 `runs/{공고 버전}/{차수}/report.json`에 둔다. 다시 돌리면 이미 PDF로 파싱한 문서라 건너뛴다.
- 판정 재사용 키에 차수가 들어 있어, 공개 뒤 판정은 조회할 때 다시 계산된다.

### `reextract-plan`·`reextract`·`reextract-backfill` (일부 묶음만 다시 부르기, 500)

절차와 크레딧 확인 순서는 [서버 운영 절차](../../../docs/operations.md) 「일부 묶음만 다시 부르기」에 있다. `reextract`의 기본은 GMS 없이 전부 재생하는 점검이고(0크레딧), `--apply`일 때만 계획한 묶음을 부른다(공고당 `--credit-limit` 기본 20000). 둘 다 공개 차수와 비교하기 전에 조항 id를 DB 조항 글에 맞춰 다시 매긴다(683, `store/clause_remap.py`).

### `reextract-docs` (서류 묶음만 다시 부르기, 652)

`reextract-docs --ids NV,… [--apply]`. 처리 기록이 없는 공개 차수(손으로 적재한 차수)에도 쓴다. 공개 차수의 문서 행·S3 원본·파싱으로 묶음까지 다시 만들고(`pipeline.prepare_notice`) 서류 묶음(`DOC-`)만 GMS로 부른다. 규칙·일정·모집단위·전환 기준·중복 제한은 공개 차수 그대로이고, 서류와 공고 행동의 서류 잇기, 절차 유형만 바뀐다. 다시 만든 신청 경로 id가 공개 차수와 다르면 그 공고는 멈춘다. `--apply`가 없으면 공고마다 서류 묶음 수·글자 수·어림 크레딧(서류 묶음 글자당 0.36, 652 실측)만 낸다(0크레딧).

## 공고 1건 순서 (`run_notice`)

1. 원본 파일 → S3 `raw/{content_hash}.{확장자}`, 문서 행
2. 파싱(`parse/`): PDF는 쪽 상한으로 나눈다. HWP·HWPX는 서버 배치에서 보기용 PDF로 바꿔(523) 그 PDF를 보낸다. 근거 좌표가 앱 뷰어의 PDF와 맞는다. 바꾸지 못했거나 `run-local`이면 원본을 그대로 보낸다. 같은 파일·옵션의 응답이 S3에 있으면 다시 부르지 않는다.
3. P2c 공고 단위 준비(`extract/notice_prep.py`): 공고일, 신청 경로·모집 구분·모집단위
4. 묶기(`extract/bundles.py`), 추출 대상 묶음마다 추출(경로 목록을 입력에 붙임). 서류 묶음은 맨 뒤에 돌려 이 공고의 배점 항목·순위 항목을 입력에 붙인다(398·652)
   - 조건 묶음: `extract_rules` → 묶음 검증(`validate_bundle_extraction`)
   - 데이터 묶음(일정·임대조건·공급): `extract_data_objects`(공고일을 입력에 붙임, 230)
   - 선정방식 묶음(공고당 1개): `extract_selection_methods`(230)
   - 서류 절(`DOC-B10`): `extract_documents`(286)
   - 전환 기준(`CONVERSION`)·중복 제한(`DUPLICATE`)·공고 행동(`ACTIONS`) 묶음(공고당 1개씩): `extract_conversion_rules`·`extract_duplicate_restrictions`·`extract_notice_actions`(286)
5. P6b 공고 단위 마무리: 규칙·세대범위·값참조표(`validate/notice_finish.py`), 데이터 객체·선정방식(`validate/notice_data.py`), 서류·전환 기준·중복 제한·공고 행동(`validate/notice_docs.py`)
6. `ExtractionResult` 조립 → 저장(`store/notice_store.save_notice_revision`) → 처리 기록 S3 `runs/{notice_version_id}/{rule_revision}/report.json`

## 실패 처리

| 경우 | 처리 |
| --- | --- |
| 공고문 파싱 실패(열람 암호·후처리 오류·형식) | 문서만 든 FAILED 차수를 저장한다(`processing_failure_detail`). 공개하지 않아 이전 차수·버전은 그대로다 |
| 경로 붕괴(510): 원문 계층(「n-n 대상」 줄, 자격·선정 장의 짧은 대상 제목)에 있는데 경로에 없는 신청자 유형이 2종 이상 | GMS를 부르기 전에 멈추고 문서만 든 FAILED 차수(`EXTRACT_FAILED`)를 저장한다. 처리 기록 `missing_tiers`에 빠진 유형이 남는다. 공개하지 않으므로 계층별 요건이 한 경로에 묶인 잘못된 판정이 나가지 않는다. 제목 판정(511) 뒤 재처리한다 |
| 공고문이 아닌 문서 파싱 실패 | 그 문서만 빼고 계속한다. 그 문서를 가리키는 참조는 REF_UNRESOLVED |
| 주택목록을 못 받거나 못 읽음, 주택을 모집단위에 못 이음(285) | 공고는 저장한다. 주택만 빠지고 `report.json`의 `house_list`·`documents`와 수집시도에 남는다 |
| Upstage·GMS 일시 오류(재시도 뒤에도) | 저장하지 않고 DEFERRED. 다음 배치가 처음부터 다시 하되, 끝난 묶음은 S3 기록을 써서 다시 과금하지 않는다(360) |
| Claude API 직접 호출(515): 배치가 대기 상한을 넘김·결과 실패 | 대기 상한이면 배치를 취소하고 끝난 결과만 기록한다. 실패한 요청은 다시 보내지 않고 마지막 실행에서 바로 부른다(할인 없음). 회차 크레딧이 공고 상한을 넘으면 DEFERRED |
| Claude API 크레딧 부족(잔액 부족 400) | 경고를 남기고 그 공고부터 그날 남은 처리를 GMS로 한다. GMS가 없으면(run-local) DEFERRED |
| GMS 응답 기록을 못 읽거나 못 씀 | 경고만 남긴다. 읽기 실패는 GMS를 부르고, 쓰기 실패는 응답을 그대로 쓴다. 공고는 실패하지 않는다 |
| 공고당 크레딧 상한(기본 2,000 + 500 × 쪽수, `GMS_NOTICE_CREDIT_BASE`·`GMS_NOTICE_CREDIT_PER_PAGE`) 초과 | 다음 묶음을 부르기 전에 멈추고 DEFERRED. 이미 쓴 추정 크레딧은 결과에 남는다. 기록을 쓴 묶음은 세지 않아 상한은 실행 한 번에 새로 쓴 크레딧이다. 큰 공고는 배치마다 이어서 끝까지 가므로 합계는 상한을 넘을 수 있다 |
| 다시 보내도 같은 외부 오류(400·401 등) | 그대로 올린다. 배치를 멈출지는 배치 흐름이 정한다 |
| DB 오류 | 저장 트랜잭션 전체가 되돌아간다(228) |
| 워커가 배치 중 끊김(배포·메모리 초과·서버 재시작) | 다음 시작 때 그 배치를 FAILED로 닫는다(391). 저장 전 공고는 다음 배치가 다시 만나고, 끝난 묶음은 기록을 다시 쓴다. 끊긴 기관의 수집시도는 남지 않는다. 같은 `slot_key`는 다시 돌지 않아 다음 호출을 기다린다 |

- GMS 재시도: 429·5xx·연결 오류만 `GMS_RETRY_ATTEMPTS`(기본 3)번까지 다시 보낸다. 타임아웃은 GMS가 처리 중일 수 있어 다시 보내지 않는다(중복 과금, PoC 154).
- 재추출 호출이 오류로 끝나면 이미 과금된 1차 결과를 쓴다(`BundleExtraction.retry_error`).

## 두지 않는 것

- 단계별 실제 처리 코드 → 각 단계 폴더. worker는 순서와 실패 처리만 맡는다.
- HTTP 라우터 → `api/`(배치 트리거 `POST /internal/batches`는 `api/batches.py`).
- 수집(목록·상세·첨부 받기, 정정 감지) → `collect/`(279).
