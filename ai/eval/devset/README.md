# 추출 개발셋 (S15P31A303-499)

지난·최신 공고를 미리 받아 두고, 지시나 후처리를 바꿀 때 실제 배치보다 먼저 재는 표본이다. 평가셋(`ai/eval/cases/`)과 달리 정답 JSON이 없다. 대신 묶음표와 원문 문구 검사로 문제 모양을 찾는다. 이 폴더에는 표본 목록(`devset.json`)만 둔다. 공고 원본·파싱 응답·처리 기록은 Git 밖(`shim/devset/`)에 둔다.

## 파일

| 파일 | 내용 |
| --- | --- |
| `devset.json` | 표본 목록. 기관·게시글 id·상품 키·제목·게시일·고른 이유(`LATEST` 최신순, `PRODUCT` 상품 채우기). `listed_from`·`listed_to`는 목록을 받은 기간이다 |

## 절차 (GMS 0)

모든 명령은 `ai/`에서 `uv run --env-file .env …`로 돈다(앱은 `.env`를 직접 읽지 않는다). LH 목록에는 `DATA_GO_KR_KEY`, 파싱에는 `UPSTAGE_API_KEY`가 필요하다.

1. **매핑 내보내기**: `supply_type_mapping`을 DB에서 읽기만 해 JSON으로 둔다. 행마다 `supply_type_key`·`agency`·`legal_type`·`supply_type_name`·`supply_frame`·`source_codes`가 있다.
2. **표본 고르기**: 목록만 받는다. 상세·첨부는 받지 않는다.
   ```sh
   uv run --env-file .env python -m oinkoink_ai.evaluation.devset select --mappings <매핑.json> \
       --from 2024-11-01 --to 2026-11-07 --latest LH=70,SH=15,GH=15 --out eval/devset/devset.json
   ```
3. **수집**: 표본만 상세·첨부를 받는다. 공고마다 `run-local` 목록 파일을 만들고 PDF 쪽 수를 센다.
   ```sh
   uv run --env-file .env python -m oinkoink_ai.evaluation.devset collect --devset eval/devset/devset.json \
       --mappings <매핑.json> --store-dir <저장소> --out-dir <출력>
   ```
4. **파싱·묶음 나누기**: 공고마다 `run-local --dry-run`을 돌린다. Upstage만 부르고 GMS는 부르지 않는다.
   - 쪽당 0.01달러(standard)다. 실행 전에 3에서 센 쪽 수로 비용을 확인받는다.
   - 같은 파일은 저장소의 `parsed/`를 다시 써서 과금되지 않는다.
   ```sh
   uv run --env-file .env python -m oinkoink_ai.worker run-local <출력>/manifests/<NV>.json --dry-run \
       --store-dir <저장소> --out <runs>/<NV>
   ```
5. **요약**: 묶음표·문구 검사로 문제 신호표를 만든다.
   ```sh
   uv run --env-file .env python -m oinkoink_ai.evaluation.devset summarize --runs-dir <runs> --out <요약.json>
   ```
   - 큰 묶음: 글자 수가 `LARGE_BUNDLE_CHARS`를 넘는 묶음이다. 494 B14처럼 출력이 커서 형식을 못 맞출 수 있다.
   - 미해결 참조 수, 경로 수.
   - 문구 검사(`SCAN_PATTERNS`): 「순위에 해당되지 않는」, 사회초년생, 예비신혼 등 알려진 문제 문구가 나온 묶음이다.
   - 예상 크레딧: 쪽당 `CREDITS_PER_PAGE`를 묶음 글자 수 비율로 나눈 어림이다.

## 지시를 바꿀 때

1. 문구 검사·묶음표로 바뀐 지시가 영향을 주는 묶음을 고른다.
2. 기존 처리 기록이 있으면 `run-local --replay <기록> --live <묶음 id>`로 그 묶음만 GMS를 부른다. 실행 전에 대상과 예상 크레딧을 확인받는다.
3. 후처리·검증만 바뀌면 기록을 재생한다(0크레딧).
4. 평가셋(`python -m oinkoink_ai.evaluation`)으로 다른 상품이 나빠지지 않았는지 본다.
5. 배포한다.

## 배치 상한을 올리는 기준

개발셋에서 상품마다 빈 묶음(재추출까지 출력 없음)과 형식 실패가 0인 지시 버전부터, 배치 상한(`BATCH_MAX_NOTICES`)을 올리는 것을 권한다. 상한을 올리기 전에는 기관별 몫 문제(LH가 상한을 모두 씀)부터 고친다.

## 알아 둘 것

- 개발셋 파싱 응답은 로컬 저장소에 있다. 나중에 같은 공고를 배치가 처리하면 서버에서 한 번 더 파싱한다. 키 구조가 같아서, 배치가 처리할 공고의 `parsed/`만 S3에 올리면 다시 쓴다. 이 경우 배치 처리 기록에는 첫 처리인데도 `reused: true`로 남는다.
- dry-run은 처리 기록(`runs/…/llm/`)을 남기지 않는다. 그래서 개발셋 공고를 처음 추출할 때는 공고 전체를 GMS로 부른다. 그 기록을 남겨 두면 다음부터는 재생할 수 있다.
