# S15P31A303-615 — 원본 HWP로 파싱한 Q&A 근거 좌표를 보기용 PDF 기준으로 다시 저장

## 1. 머리말

- 티켓: [S15P31A303-615](https://ssafy.atlassian.net/browse/S15P31A303-615)
- 브랜치: `fix/S15P31A303-615-qna-evidence-relocate`
- 계획서: [S15P31A303-615-qna-evidence-relocate.md](../../plan/ai/S15P31A303-615-qna-evidence-relocate.md)
- 한 줄 요약: 523 전에 원본 HWP·HWPX로 파싱한 Q&A 근거 조항을, 보기용 PDF 위치로 옮긴 다음 차수로 만드는 일회성 명령 `relocate-evidence`를 더했다.
  - 규칙 등 객체와 조항 원문은 그대로이고 LLM은 부르지 않는다.
  - 서버 dry-run에서 대상 3건의 근거 조항 21개를 모두 맞췄다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/worker/relocate_evidence.py`(새) | `relocate_evidence`(공개 차수 → 위치를 옮긴 다음 차수), `is_parsed_from_original`, 맞추기 결과 `Relocation`·`DocumentRelocation` |
| `ai/src/oinkoink_ai/worker/__main__.py` | 하위 명령 `relocate-evidence NV… [--apply]`(`run_relocate_evidence`) |
| `ai/src/oinkoink_ai/store/notice_store.py` | `get_latest_rule_revision`(그 버전에 저장한 가장 큰 차수, 실패 차수 포함) |
| `ai/src/oinkoink_ai/store/clause_remap.py` | `_replace_ids` → `replace_clause_ids`(공개로 바꿔 다시 씀) |
| `ai/src/oinkoink_ai/worker/pipeline.py` | `_ReadOnlyStore` → `ReadOnlyStore`(공개로 바꿔 다시 씀) |
| 테스트 | `tests/worker/test_relocate_evidence.py`(새, 5개), `test_relocate_evidence_db.py`(새, DB 2개), `test_main.py`(2개 더함), `test_pipeline.py`(이름만) |
| 문서 | `worker/README.md`(명령 절·모듈 표), `store/README.md` |
| `shim/2026-11-09/615/`(저장소 밖) | dry-run 스크립트·출력, 옛/새 위치를 그린 쪽 이미지 3장 |

## 3. 코드

- **대상 고르기**
  - 보기용 PDF(`converted_s3_key`)가 있다.
  - 파싱 결과 키가 원본 해시 기준이다(`parsed/{원본 content_hash}/…`).
  - 근거 연결이 있는 조항만 옮긴다. 객체 안에 값으로 들어 있는 조항 id로 찾는다.
  - 바꾼 PDF로 이미 파싱한 문서는 건너뛰어서, 다시 돌려도 아무 일이 없다.
- **파싱**
  - 파이프라인과 같은 사본(`file_format: PDF`, `content_hash: PDF 해시`)으로 `build_upstage_parse`를 부른다.
  - 같은 PDF를 쓰는 버전(M08·QA17)은 S3 캐시를 다시 쓴다. 기본 모드는 `ReadOnlyStore`라 캐시를 남기지 않는다.
- **맞추기**
  - 공백·기호를 뺀 글자로 비교하고, 같은 구조(블록 / 항목 `-iNN` / 표 행 `-rNNN`)끼리만 맞춘다. 구조는 id 끝으로 안다.
  - 순서: 글자가 같은 것 → 같은 쪽에서 이어진 블록 여러 개(상자는 합집합) → 한쪽이 다른 쪽을 품고 길이 비가 0.8 이상인 것.
  - 원문 순서를 따라가며 앞에서 맞춘 자리 뒤를 먼저 본다. 같은 글이 여러 번 나와도 앞쪽 것을 잘못 잡지 않게 하기 위해서다.
  - 못 맞추면 옛 조항을 그대로 둔다.
- **새 차수**
  - 맞춘 조항은 옛 조항에서 위치 칸만 바꾼 새 조항 `<원래 id>-n<차수>`가 된다. 525와 같은 새 id 규칙이다. 원문·`text_hash`는 그대로다.
  - 객체 안의 옛 id를 모두 새 id로 바꾸고, 객체와 공고 버전의 차수를 올린다.
  - 문서 행에는 새 파싱 결과 키와 쪽 수를 넣는다.
  - 차수는 그 버전에서 가장 큰 차수 + 1이다. 실패 차수와도 겹치지 않게 하기 위해서다.
- **계획과 달라진 것**
  - 새 id를 `C-{PDF 해시}-번호`에서 `<원래 id>-n<차수>`로 바꿨다. 나중에 파이프라인이 같은 PDF를 파싱해 같은 id를 다른 글에 붙이면 `_save_clauses`가 막기 때문이다(계획서에 반영).
  - 정정 요약이 있는 버전은 `ValueError`로 거절한다. 대상이 모두 최초 버전이라 정정 요약 차수 칸까지 옮기는 일은 하지 않았다.
- **`--apply`**
  - 공고 버전마다 `save_notice_revision(publish=True)`로 저장하고, 보고를 `runs/{NV}/{차수}/report.json`에 둔다(계획서 열린 질문 2의 추천안).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `ai/`에서 `uv run pytest`(rebase 뒤) | 1822 passed, 52 skipped |
| `TEST_DATABASE_URL=…(로컬 pg-test) uv run pytest -m db`(rebase 뒤) | 52 passed. 제주 표본 0차 저장 → 옮긴 1차 저장·되읽기에서 다음을 확인했다: 근거 연결이 새 id를 가리킨다, 조항이 3개 늘었다, 규칙 수가 같다, 0차 근거가 그대로다, 다시 돌리면 건너뛴다 |
| `uv run ruff check .`, `uv run ruff format --check .`(rebase 뒤) | 통과 |
| 서버 dry-run(새 모듈을 stdin으로 `oinkoink-ai-worker`에서 실행, DB 읽기 전용·S3 쓰기 없음, Upstage 2문서) | 아래 표 |
| 쪽이 바뀐 조항·처음 캡처의 조항을 보기용 PDF에 그려 대조(`shim/2026-11-09/615/*.png`) | 3개 모두 새 위치가 실제 문단과 맞고, 지금 위치는 어긋난다 |

| 공고 버전 | 새 차수 | 근거 조항 | 같은 글 | 이은 블록 | 품는 글 | 못 맞춤 | 쪽 바뀜 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| NV-M08-1 | 6 | 13 | 12 | 1 | 0 | 0 | 1 |
| NV-QA17-1 | 1 | 3 | 3 | 0 | 0 | 0 | 0 |
| NV-YJ26-1 | 5 | 5 | 4 | 0 | 1 | 0 | 1 |

- 그려서 본 조항
  - M08 `C-52279bd5-0004`: 1쪽, 처음 캡처의 「수급자 등 여부」 근거. 지금은 반 줄 아래에 있다.
  - M08 `-0097`: 8쪽 → 9쪽, 전환한도.
  - YJ26 `-0046`: 4쪽 → 3쪽, 전세임대포털 안내.
- 쪽 수: 보기용 PDF는 제주 Q&A가 10쪽(원본 파싱 9쪽), 청년전세 Q&A가 7쪽이다.
- 생략·실행 불가 항목과 이유
  - `--apply`(DB·S3 쓰기)는 재현님이 한다. 그래서 앱 근거 시트 확인도 아직이다.
  - 서버에는 새 명령이 배포되지 않아, dry-run은 같은 모듈 코드를 stdin으로 보내 돌렸다. 배포 이름과 다른 두 함수는 옛 이름으로 바꿔 넣었다(`_replace_ids`·`_ReadOnlyStore`).
- 최신 기준 브랜치 반영 여부: `origin/develop`(`c5f1b1ca`, 604·609·613 머지 포함)으로 rebase했고 충돌은 없었다. 위 검사는 rebase 뒤에 다시 돌린 결과다.

## 5. 남은 것·위험

- **미충족 완료 기준**
  - 개발 서버 적재: 머지·배포 뒤 재현님이 `relocate-evidence NV-M08-1 NV-QA17-1 NV-YJ26-1 --apply`를 실행한다.
  - 앱 근거 시트에서 강조 위치 확인
  - 리뷰와 develop Merge
- **판정 다시 계산**: 판정 재사용 키에 차수가 있어, 공개 뒤 세 공고의 판정은 조회할 때 다시 계산된다. 규칙이 같아 결과도 같아야 한다. M08·YJ26은 평가셋 공고이므로 적재 뒤 평가 실행기를 한 번 돌려 본다.
- **이전 차수의 문서 행**: 문서 행은 차수와 상관없이 버전에 하나다. 그래서 적재 뒤 옛 차수를 되읽어도 파싱 결과 키는 PDF 기준으로 보인다. 옛 차수의 조항·근거는 그대로다.
- **옛 Q&A 조항 행**: 옛 차수 근거로 남는다(트리거가 지우지 못하게 막는다). 근거 시트는 연결만 따라가므로 보이지 않는다.
- **NV-QA06-1**: Q&A 근거 연결이 없어 대상이 아니다.
