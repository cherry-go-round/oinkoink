# S15P31A303-671 — [AI] 신청자격 장의 번호 계층 제목을 사전 밖 이름도 경로로 인식

## 1. 머리말

- 티켓: [S15P31A303-671](https://ssafy.atlassian.net/browse/S15P31A303-671)
- 브랜치: `fix/S15P31A303-671-numbered-tier-other`
- 계획서: [S15P31A303-671-numbered-tier-other.md](../../plan/ai/S15P31A303-671-numbered-tier-other.md)
- 한 줄 요약: 자격·선정 장 안의 짧은 번호 제목은 대상 낱말 사전에 없어도 `OTHER` 경로로 인식한다. 저장된 공고 37건 중 경로가 바뀌는 공고는 #32 하나다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `ai/src/oinkoink_ai/extract/notice_prep.py` | `_find_tier`에 `in_axis` 인자 추가. `_list_tier_tracks`가 조항 첫 제목으로 자격·선정 장인지 판정해 넘긴다 |
| `ai/tests/extract/test_notice_prep.py` | 테스트 2개 추가 |

## 3. 코드

- **원인**: `_find_tier`는 「n-n. 이름」 꼴 제목을 이름이 `_APPLICANT_WORDS`에 있거나 「수급자」가 들어 있을 때만 계층으로 인정했다. #32(화성 동탄 행복주택 [입주자격완화])의 `4-6. 산업단지 근로자`는 둘 다 아니라 경로가 만들어지지 않았다. 그 아래 규칙은 `validate/notice_finish.py` `_match_rule_track`에서 경로를 못 맞춰 `SCHEMA_INVALID`·미해결이 됐다.
- **바꾼 것**: 조항의 첫 제목이 `_AXIS_CHAPTER`(`자격|선정`)에 맞으면(`in_axis`), 번호 제목의 이름이 사전에 없어도 `_SHORT_TIER_TITLE`(12자) 이하면 계층으로 인정한다. 이름이 사전에 없으니 `OTHER` 경로가 되고 원문 이름이 키에 붙는다(`OTHER|GENERAL|DEFAULT|산업단지근로자`).
- **그대로 둔 것**: 자격·선정 장 밖은 지금 규칙(사전 또는 「수급자」)을 쓴다. 「자격」·「공급」이 든 이름, 서류·가점·배점·신청 방법 제목, 괄호 안 낱말은 계속 계층이 아니다.
- **길이 제한을 둔 이유**: 장 안의 긴 번호 제목(설명 문장 꼴)까지 계층으로 잡지 않게 했다. 장 판정과 12자 기준은 이미 `list_missing_tiers`가 쓰는 것과 같다.
- **테스트**
  - `test_numbered_tier_outside_dictionary_in_axis_chapter`: 「4. 신청자격 및 입주자 선정방법」 아래 `4-6. 산업단지 근로자`는 `OTHER` 경로가 되고, `4-1. 공통 신청자격`·`4-7. 서류제출 안내`는 계층이 아니다.
  - `test_numbered_title_outside_dictionary_outside_axis_chapter`: 「2. 모집대상 주택 > 2-1. 화성동탄 단지」는 계층이 아니다(바뀌기 전과 같다).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest tests/extract/test_notice_prep.py -q` | 20 passed |
| `uv run pytest -q` | 2415 passed, 56 skipped |
| `uv run ruff check .` | All checks passed |
| `uv run ruff format --check .` | 284 files already formatted |
| `uv run python -m compileall -q src` | 성공 |
| 저장된 공고 37건 경로 목록 전후 비교 (일회성 스크립트, 커밋하지 않음) | **바뀐 공고 1건(#32): 경로 5 → 6, `OTHER\|GENERAL\|DEFAULT\|산업단지근로자` 추가, 빠진 경로 없음.** 나머지 36건은 경로 목록이 같다. `list_missing_tiers` 결과도 36건 모두 같다 |

전후 비교 방법:
- 개발 서버 S3의 공고문 파싱 결과(`parsed/…json`, 고유 33개)를 읽어 로컬에서 `parse/document.py` `build_clauses`로 조항을 만들었다. 읽기만 했고 LLM·Upstage 호출은 없다.
- `build_notice_prep`의 경로 목록을 「사전 밖 허용 끔」(`_SHORT_TIER_TITLE`을 -1로 바꿔 지금 규칙과 같게)과 브랜치 코드 그대로로 각각 뽑아 비교했다.
- PDF 바이트 없이 조항을 만들었다. PDF는 표 행 경계에만 쓰여 제목(`section_path`)에는 영향이 없다.

평가셋: `ai/eval/cases`의 공고 버전 id 19개(`NV-M08-1`, `NV-SH428-1`, `NV-GH-839-1` 등)를 서버 `notice_version.source_notice_version_id`와 대조했다. **19개 모두 위 37건에 들어 있고, 모두 경로 목록이 바뀌지 않았다.** #32(`NV-LH-2015122300020958-1`)는 평가셋 공고가 아니다.

- 생략·실행 불가 항목과 이유: 평가 실행기(`python -m oinkoink_ai.evaluation`)는 추출 결과가 필요해 LLM 호출 없이 돌릴 수 없어 실행하지 않았다. 이번 변경은 경로 인식만 바꾸므로 위 경로 전후 비교로 대신했다.
- 최신 기준 브랜치 반영 여부: 브랜치를 만들 때 `git pull --ff-only origin develop`으로 최신을 반영했다. MR 직전에 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 남은 작업·위험
  - 서버에 저장된 #32는 그대로다. 머지·배포 뒤 재추출해야 반영된다(`reextract-plan`, LLM 크레딧이 든다). 기대 효과는 `ENGINE` 규칙 6개 해소이고, `UNSUPPORTED` 2개(`OTHER_EMPLOYMENT`·`OTHER_RESIDUAL`)는 미해결로 남는다.
  - 처음 보는 공고에서 장 안의 12자 이하 번호 제목이 계층이 아닌데 계층으로 잡힐 수 있다. 37건에서는 없었다.

### 같이 조사한 나머지 SCHEMA_INVALID 10개 (코드 변경 없음)

11/11 현재 SCHEMA_INVALID 미해결 18개 중 #32의 8개를 뺀 10개는 S3 처리 기록(`runs/{공고 버전}/{차수}/report.json`)의 실패 문구로 원인을 확인했다. 모두 판정 방식이 `UNSUPPORTED`인 규칙이고, 같은 검사에 걸렸다.

| 공고 | 개수 | 걸린 검사 |
| --- | --- | --- |
| #29 LH 도청이전신도시 국민임대 [자격완화] | 5 | `validate_unsupported_placeholder` |
| #18 LH 광주두암4 영구임대 | 2 | 같음 |
| #24 LH 광주두암2 영구임대 | 1 | 같음 |
| #36 GH 안성공도 국민임대 | 2 | 같음으로 추정(현재 차수 보고서가 없음. 규칙 모양이 검사 조건에 맞음) |

- 검사 내용(`validate/checks.py` 407행, `validate/shapes.py` `is_unsupported_without_placeholder`): 미등록 규칙은 원문 요건 모양을 그대로 쓰고 칸이 없는 요건 자리에 `NO_COLUMN|…` 자리표시를 둬야 한다. 표현되는 요건만 남기면 SCHEMA_INVALID로 표시하고 재추출 지시로 자리표시를 받는다.
- 예: #29 「영구임대 거주자 중 청약저축 가입자」를 청약저축 가입만으로 썼고, #36 「GH 국민임대 과거 계약 1년 이내 감점」은 칸 하나로만 썼다.
- 이 규칙들은 `UNSUPPORTED`라 자리표시를 받아도 확인 필요로 남는다. 자리표시가 생기면 엔진이 아는 조건으로 먼저 거를 수 있게 될 뿐이다. 추출 코드를 고칠 대상은 아니라 이 티켓에서 바꾸지 않았다.
- 개발 서버 처리 기록에는 공급 물량 칸(`units`) 형식 오류(`S1 SCHEMA_INVALID: units: …`)도 있다. 규칙 미해결과는 다른 객체라 이번 범위에 넣지 않았다.
