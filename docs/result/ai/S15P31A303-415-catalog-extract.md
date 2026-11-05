# S15P31A303-415 — 추출 지시와 컬럼 목록을 카탈로그로 교체

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-415
- 브랜치: `feat/S15P31A303-415-catalog-extract`
- 계획서: [S15P31A303-415-catalog-extract.md](../../plan/ai/S15P31A303-415-catalog-extract.md)
- 한 줄 요약: 추출 칼럼을 카탈로그에서 만들고 자가 확인을 없앴다. 칼럼 밖 조건은 질문 없이 미등록으로 남는다. 코드만 바꿨고 LLM을 부르지 않아, 새 지시로 나온 규칙은 아직 보지 못했다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `ai/src/oinkoink_ai/extract/columns.py` | 임시 사전 대신 카탈로그에서 `USER_COLUMNS`(136개)를 만든다. `DISQUALIFICATION_COLUMNS`, `COLUMN_OPTIONS`, `MEMBER_RELATIONS` 추가 |
| `ai/src/oinkoink_ai/extract/prompts.py` | 규칙·서류 지시 교체, `PROMPT_VERSION` 415-v2 |
| `ai/src/oinkoink_ai/extract/llm_models.py` | 지시에 나가는 method에서 `SELF_CHECK`, 관계에서 `STEP_PARENT` 등을 뺌 |
| `ai/src/oinkoink_ai/extract/convert.py` | 목록 밖 칸·선택지 밖 값 → 미등록, `parse_rule_condition`, `_list_option_problems`, `_mark_unknown_columns` |
| `ai/src/oinkoink_ai/extract/convert_docs.py` | 서류의 `SELF_CHECK` → 미등록, 질문을 저장하지 않음 |
| `ai/src/oinkoink_ai/validate/checks.py` | `validate_disqualification_mix` 추가, 서류 질문 검사 제거 |
| `ai/src/oinkoink_ai/validate/finalize.py`, `validate/track_conditions.py` | 옛 칸 이름을 새 이름으로 |
| `ai/tests/extract/test_columns.py`(새 파일) | 카탈로그 기준, 엔진 변환이 새 이름을 바꾸지 않는지 |
| `ai/tests/conftest.py` | 10/28 기록 재생용 옛 칼럼 목록(`recorded_columns`) |
| `ai/tests/extract/`, `ai/tests/validate/` | 새 이름·미등록 동작으로 고침 |
| `ai/src/oinkoink_ai/extract/README.md`, `validate/README.md`, `catalog/README.md` | 설명 |

스키마, DB, 판정 엔진, BE는 바꾸지 않았다. `self_check_question` 칸은 옛 처리 기록을 재생하려고 LLM 출력 모델에 남겼다.

## 3. 코드

- **칼럼 구성:** 온보딩 24, 필요 시 공통 72, 공고 전용 7, 결격 9, 계산·근무지 24다. 검토 후보·절차·기업은 뺐다. 값 하나끼리 비교하지 못하는 목록·맵·사람 행과 선택지가 비어 있는 코드 칸도 뺐다.
- **미등록:** 칼럼 밖 조건은 `method=UNSUPPORTED`, `NEEDS_REVIEW`다. LLM이 `SELF_CHECK`를 내거나, 목록 밖 칸·선택지 밖 값을 쓰면 변환이 같은 결과로 바꾼다. 재추출 지시에는 실패로 넣어 한 번 다시 쓰게 한다.
- **결격:** 칼럼 키로 가른다. 결격 칸과 다른 칸이 한 규칙에 섞이면 재추출하고, 남으면 `UNRESOLVED`다. 안내 문장은 만들지 않는다(S15P31A303-392).
- **세대 조건:** 세대의 무주택·소득·자산·자동차는 세대범위로만 쓰게 지시했다(11/05 지영 결정, S15P31A303-460). `household_member_owns_house`와 세대 합계 계산 칸은 뺐다. 표본 B08은 이 결정 전 지시(415-v1)로 불러 이 칸을 썼다.
- **소득근거지·태아:** 소득근거지는 근무지 칸(`workplace_*`), 태아는 `CHILD` 세대범위의 `is_fetus`로 쓴다(11/05 지영 결정). 태아 계산과 옛 칸 바꿔 읽기는 S15P31A303-416이다.
- **수급·장애:** 생계·의료·주거급여, 차상위, 지원대상 한부모, 세대 안 등록 장애인만 칸이 있다. 주거급여만·교육급여까지, 부모 수급, 본인 장애는 지금 미등록으로 나온다. S15P31A303-416의 목록 포함 비교가 오면 지시를 고친다.
- **기록 재생 테스트:** 제주 기록(10/28)은 옛 이름으로 답했으므로 그 테스트만 옛 칼럼 목록으로 돌린다. 샘플 추출은 S15P31A303-414 변환 시험에 쓰여 그대로 뒀다.

### 함수 네이밍

- `parse_rule_condition`, `validate_expr`, `validate_disqualification_mix`는 [함수 네이밍](../../conventions/ai/function-naming.md)의 동사를 따랐다.

## 4. 검증 결과

익산 묶음 3개만 GMS를 불렀다. 합계 1,367크레딧이다(재현님 승인). Upstage는 부르지 않았고 서버는 바꾸지 않았다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest`(`ai/`) | 1292 passed, 38 skipped(DB 테스트) |
| `uv run ruff check .`, `uv run ruff format --check .` | 통과 |
| 엔진 변환에 새 칸 이름 전부 통과(`test_columns.py`) | 사용자 136개·세대원 12개가 바뀌지 않음 |
| 지시에 옛 이름·`SELF_CHECK`가 없는지(`test_columns.py`) | 없음 |
| 지시 글자 수 | 규칙 12,076자 → 18,870자, 서류 5,278자 → 11,019자, 칼럼 부분 약 7,300자 |

표본 재호출(415-v1 지시, 묶음당 1회, 재추출 막음, 칸 이름·결격 분리는 근거 조항과 대조). 415-v2로는 아직 부르지 않았다:

| 묶음 | 크레딧(옛 기록 추정) | 입력 토큰(옛) | 결과 |
| --- | --- | --- | --- |
| B08 신청자격 | 459(399) | 17,465(13,563) | 규칙 2개. 무주택은 `owns_house`와 `household_member_owns_house`. 불법 전대는 옛 자가 확인 대신 결격 칸 `household_has_illegal_sublease_within4_years`, `CANNOT_APPLY` 단독 규칙 |
| B09 성년자 | 432(360) | 17,484(13,582) | 규칙 1개. 미성년 예외를 `is_household_head`·`has_children`으로 표현. 표현 못 한 예외는 `unextracted` |
| DOC-B17 현장방문 서류 | 476(467) | 9,375(5,847) | 서류 11개 모두 `UNSUPPORTED`. 옛 기록은 12개 모두 자가 확인 질문이었다 |

세 묶음 모두 변환·검증 실패 0이다. 호출당 입력이 약 3,500~3,900토큰(약 70~80크레딧) 늘었다. 익산처럼 규칙 호출 약 15회·서류 호출 4회면 공고당 약 1,450크레딧(약 14%)이 는다는 계산이다.

- 생략·실행 불가 항목과 이유:
  - **공고 전체 재호출:** 표본 3묶음만 불렀다. 나머지 묶음과 공주 공고, 세대범위를 쓰는 묶음(B10·B11)은 보지 못했다. 그래서 공고 단위 합치기와 소득 합산 규칙은 실제 출력으로 확인하지 못했다.
  - **판정:** S15P31A303-392·S15P31A303-416 전이라 새 규칙을 판정 응답까지 돌리지 않았다. 평가셋도 같다.
  - **DB 테스트:** 로컬 PostgreSQL이 없어 건너뛰었다.
- 최신 기준 브랜치 반영 여부: S15P31A303-414 머지 뒤 `origin/develop`(`2eddf49`) 위로 옮겼다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 공고 전체 재호출 대상과 크레딧 확인(표본 3묶음은 끝남)
  - 공주 판정과 평가 6개 상품 확인
  - 공고 전용 10개 중 3개(열린 질문 7번)
  - 지영님 크로스체크, 리뷰와 develop Merge
- 머지 전 필요: S15P31A303-392, S15P31A303-460, S15P31A303-416. 계산 칸을 읽는 규칙은 S15P31A303-416 전에는 값이 없어 답할 수 없는 입력 필요로 남는다. 머지·배포 뒤 다음 05:00 배치부터 새 지시로 돈다.
- 위험:
  - **크레딧:** 공고당 약 14% 늘어난다는 계산이다. 표본 3묶음에서 나온 값이라 공고마다 다를 수 있다.
  - **서류 화면:** 조건이 프로필 칸이 아닌 서류(대리 신청 방식 등)는 질문 없이 모두 확인 필요로 나온다. 표본 DOC-B17은 11개 전부다. 화면이 이것을 어떻게 보여 줄지 S15P31A303-392와 맞춰야 한다.
  - **계산 칸 뜻:** 19개는 이름도 계산식도 없어 키만 나간다. 이번 표본에서는 쓰이지 않아 보지 못했다.
  - **세대 전체 답:** 세대범위로 쓰면 S15P31A303-460 전까지 세대원 행이 없는 사람이 통과하거나, 행이 생긴 뒤 사람마다 주택을 묻는다. 이 티켓은 S15P31A303-460 뒤에 배포한다.
  - **`UNSUPPORTED|`:** S15P31A303-461이 엔진의 접두어 처리를 지우면 이 티켓의 칸 표시와 부딪힌다. S15P31A303-461에서 정한다.
- 다음 작업: 목록 포함 비교 지시(S15P31A303-416), S15P31A303-408 2단계 재호출, 그 뒤 `legacy_fields.py` 제거(S15P31A303-461).
