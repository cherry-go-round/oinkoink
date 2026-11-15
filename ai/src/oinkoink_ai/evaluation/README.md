# evaluation

추출·판정 품질을 재는 명령을 둔다. `direct_judge.py`·`extract_compare.py`(546)만 GMS를 부르고, 나머지는 LLM을 부르지 않는다(크레딧 0).

| 파일 | 명령 | 내용 |
| --- | --- | --- |
| `runner.py`·`__main__.py` | `uv run python -m oinkoink_ai.evaluation --extraction-dir <폴더> --out <보고서.json> [--product KEY]` | 평가 실행기(171). 평가셋(`ai/eval/cases/`)을 추출 결과 + 판정 엔진으로 채점하고 상품별 판정 개방 합격 여부를 낸다. 불합격도 정상 결과라 종료 코드 0 |
| `devset.py` | `uv run python -m oinkoink_ai.evaluation.devset select·collect·…` | 추출 개발셋(499): 지난 공고 표본 고르기 → 수집·`run-local` 목록 → 묶음표·문구 검사 요약. 절차는 `ai/eval/devset/README.md` |
| `empty_fields.py` | `uv run python -m oinkoink_ai.evaluation.empty_fields <extraction-result.json>…` | 화면·판정이 읽는 추출 칸의 빈 칸 보고(493). 원문 신호가 있는데 칸이 비면 「확인」 |
| `notice_quality.py` | 서버: `python -m oinkoink_ai.evaluation.notice_quality --batch-job <id>` | 새 공고 자동 품질 지표(544). 처리 기록(S3 `report.json`)과 DB만 읽는다. 기준선(공개 차수 중앙값)보다 많이 나쁜 공고만 「사람이 볼 공고」로 표시 |
| `metrics.py` | `uv run python -m oinkoink_ai.evaluation.metrics --label <이름> --eval <평가 보고서.json> --reports <report.json 폴더>` | 지표 집계(543). 평가 보고서와 처리 기록 파일만 읽어 판정·비용·시간 표를 낸다. 기준값과 읽는 법은 [`ai/eval/metrics.md`](../../../eval/metrics.md) |
| `extraction_check.py` | `uv run python -m oinkoink_ai.evaluation.extraction_check --extraction-dir <폴더> [--out 표.md]` | 추출 정확도 체크리스트 채점(545). 원문 정답(`ai/eval/extraction/`)의 일정·금액·서류를 추출 결과와 맞춰 날짜·숫자 일치율, 서류 recall·과잉을 낸다. 정답 형식·채점 방법·첫 결과는 [`ai/eval/extraction/README.md`](../../../eval/extraction/README.md) |
| `parser_compare.py` | `uv run python -m oinkoink_ai.evaluation.parser_compare --manifest <대상.json> [--out 표.md]` | 파싱 비교(519). LH 「공고문(hwp)」의 HWPX를 정답으로, 저장된 Upstage 응답과 pdfplumber 결과의 표 칸 일치·병합·글자 오류율·비용·시간을 낸다. Upstage를 부르지 않는다. 결과는 [519 결과 문서](../../../../docs/result/ai/S15P31A303-519-parser-compare.md) |
| `direct_judge.py` | `uv run --env-file .env python -m oinkoink_ai.evaluation.direct_judge --texts-dir <글 폴더> --out-dir <기록 폴더> --model <모델> [--dry-run] [--ours <평가 보고서.json>]` | 범용 LLM 모델별 판정 비교(546). **GMS를 부른다(크레딧 듦)**. 공고 글 + 사람 정보를 LLM에 주고 받은 판정을 평가 실행기와 같은 칸으로 채점한다. 표본(상품당 2건)·호출·크레딧 상한, 응답 기록 재사용, `--dry-run`(0크레딧). 지시문은 `direct_judge_system.md`. 결과는 [546 결과 문서](../../../../docs/result/ai/S15P31A303-546-direct-llm-compare.md) |
| `extract_compare.py` | 서버: `python -m oinkoink_ai.evaluation.extract_compare --model <모델> --out <폴더> --ids <공고 버전>…` | 추출 모델 비교(546 2부). **GMS를 부른다(크레딧 듦)**. 같은 지시문·파싱 기록으로 추출 모델만 GPT·Gemini로 바꿔 공개 차수를 다시 추출하고 파일로만 남긴다(DB·S3 쓰기 없음). 채점은 평가 실행기로 한다 |

- 합격 기준·판정 개방 절차·개방 기록: [`ai/eval/README.md`](../../../eval/README.md)
- 서버에서 언제 돌리는지: [서버 운영 절차](../../../docs/operations.md)

## 두지 않는 것

- 평가셋 정답 파일 → `ai/eval/cases/`. 판정 엔진 → `judgment/`(import만 한다).
- 판정 개방 값 바꾸기(DB 쓰기). 실행기는 추천만 내고, 여는 것은 사람이 확인한 뒤 `ai/eval/README.md` 「여는 방법」대로 한다.
