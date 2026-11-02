# S15P31A303-359 — 전체 재추출 전 추출 오류 보완: 숫자 괄호·전북 소득표·암호 PDF

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-359
- 브랜치: `fix/S15P31A303-359-extract-followups`
- 계획서: [S15P31A303-359-extract-followups.md](../../plan/ai/S15P31A303-359-extract-followups.md)
- 한 줄 요약: 김제 금액 NO_EVIDENCE, 전북 빈 소득표·가짜 충돌, 암호 PDF로 처리가 죽는 문제를 고쳤다. 전북 B04 실호출에서 표 연결을 확인했고 경로 일치는 4/12에서 5/12가 됐다. 나머지는 옛 LLM 출력의 확정도가 남아 있어 337에서 본다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `ai/src/oinkoink_ai/validate/numbers.py` | 괄호로 감싼 숫자 뒤 단위, `find_unit_note`, `list_source_numbers`에 표 단위 인자 |
| `ai/src/oinkoink_ai/validate/checks.py` | `ClauseIndex.table_units`, 숫자 대조에서 넘김 |
| `ai/src/oinkoink_ai/extract/bundles.py` | 소득 공통 기준 제목에 "소득보유기준" 추가 |
| `ai/src/oinkoink_ai/parse/pdf.py` | `DependencyError`를 `PdfOpenError`로 |
| `ai/pyproject.toml`, `ai/uv.lock` | `cryptography`(함께 `cffi`, `pycparser`) |
| `ai/tests/validate/test_numbers.py`, `test_checks.py`, `ai/tests/extract/test_bundles.py`, `ai/tests/parse/test_pdf.py` | 아래 동작 |
| `ai/src/oinkoink_ai/validate/README.md`, `extract/README.md`, `parse/README.md` | 설명 |

## 3. 코드

- **괄호 단위:** `( 345 )백만원` → 345,000,000. 단위 없는 `(1) 345`는 그대로 1과 345다.
- **표 앞 단위 조항:** 티켓에 표 이름의 단위라고 적었는데, 실제로는 표 바로 앞 조항 `(단위 : 만원)`에 있었다. 조항 전체가 이 꼴이고 같은 절의 바로 다음 조항이 표일 때만 그 표와 행에 환산값을 더 허용한다. 표 이름은 읽지 않는다.
- **소득보유기준:** 제목 문형만 넓혔다. 6개 공고 중 전북만 바뀐다. B05는 "공통 기준 절"로 건너뛰고 B03·B04·B06·B07·B18에 표 조항 4개가 붙는다. 70%·100%는 B05가 규칙으로 뽑히면서 생긴 충돌이라 함께 사라진다.
- **암호 PDF:** `cryptography`로 빈 암호 AES PDF를 연다. 그래도 복호화 라이브러리 오류가 나면 `PdfOpenError`가 되어 처리가 죽지 않고 FAILED 차수로 남는다.

## 4. 검증 결과

### 전북 B04 실호출

B04 1개만 불렀다(`304-v3`, `--replay rec2/lh-jb-purchase --live B04`). 입력 15,207토큰, 출력 4,345토큰, **추정 739크레딧**, 재추출 없음. 실제 차감액은 아직 대조하지 않았다. 로컬 실행이고 S3·DB에 쓰지 않았다.

- 빈 외부 표가 사라지고 `IN_NOTICE` 표 2개(70%, 100%, 각 7칸)가 나왔다.
- 1순위 장애인 규칙은 70% 표, 2순위 규칙은 100% 표를 가리킨다. 둘 다 UNSUPPORTED에서 ENGINE·PASSED가 됐다.
- 세대범위는 `SELF, SPOUSE, PARENT, CHILD`로 나왔고 재추출 지시는 없었다.
- B04 입력만 새 지시로 불렀다. B03 등 다른 묶음은 옛 기록 재생이다.

### 평가 실행기(임시 자가 확인 답)

| 공고 | 경로 일치: 전 → 후 | 공고 대표 | 잘못된 "지원 가능" | 비고 |
| --- | --- | --- | --- | --- |
| 전북 | 4/12 → **5/12** | 5/12 | 0 | B04 실호출 |
| 든든 | 2/12 → 2/12 | 2/12 | 0 | 재생 |
| 김제 | 4/11 → 2/11 | 2/11 | 0 | 재생. 아래 |
| SH | 14/24 → 14/24 | 0/12 | 0 | 재생(`sh-happy-v3/rec`) |

- **전북이 더 오르지 않은 이유:** 지원 가능 기대 7건이 확인 필요다. B03-01·B03-02는 옛 기록의 확정도 NEEDS_REVIEW이고, B04-01·B04-04도 이번 호출에서 NEEDS_REVIEW로 나왔다. 어느 규칙이 몇 건을 막는지는 나누지 않았다.
- **김제 하락:** 숫자 대조 탓이 아니다. 전에는 숫자 실패로 B20이 재추출되어 2차 출력을 썼는데, 이제 1차에 통과해 1차 출력을 쓴다. 1차 출력은 참조를 못 찾은 조항을 근거로 쓰고, 그 규칙이 B01-02 무주택 규칙에 합쳐져 `REF_UNRESOLVED`가 옮겨 간다. B20을 2차 출력으로 고정해 재생하면 규칙 11개가 모두 PASSED이고 4/11로 돌아온다. B07-03·04는 어느 쪽이든 PASSED다.

### 암호 PDF

받아 둔 `304925_2.pdf`를 35쪽으로 읽는다(전에는 `DependencyError`). Upstage는 부르지 않았다. 빈 암호 AES, 비밀번호 PDF, `DependencyError` 처리는 테스트로 확인했다.

### 코드 검사

| 명령 | 결과 |
| --- | --- |
| `uv run pytest` | 764 passed, 33 skipped(DB 테스트) |
| `uv run ruff check .`, `uv run ruff format --check .` | 통과 |

- 생략·실행 불가 항목과 이유: DB 테스트(`-m db`)는 돌리지 않았다. 저장 코드를 바꾸지 않았다. 제주·청년 전세는 재생하지 않았다. 제목 문형 시험에서 묶음이 바뀌지 않았고, 숫자 대조는 허용 값을 넓히기만 한다.
- 최신 기준 브랜치 반영 여부: 브랜치를 만들 때의 `origin/develop` 위. MR 전에 다시 rebase한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 대상 브랜치 Merge.
- 남은 작업·위험:
  - **필수 규칙으로 옮겨 가는 `REF_UNRESOLVED`:** 김제처럼 묶음 하나의 규칙이 합쳐지면서 필수 규칙 전체가 확인 필요가 될 수 있다. 잘못된 "지원 가능" 쪽은 아니다. 337에서 나타나면 고친다.
  - **337 입력 변화:** 전북 B03·B06·B07·B18은 표가 붙은 입력을 337에서 처음 부른다.
  - **이미지:** 머지 뒤 이미지를 다시 만들어야 개발 서버에 `cryptography`가 들어간다.
- 전달 상태: 미push. 재추출 결과는 `shim/2026-11-02/359-run/`(Git 밖)에 있다.
