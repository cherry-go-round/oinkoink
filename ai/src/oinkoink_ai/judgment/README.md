# judgment

판정 엔진과 판정 API 계약을 둔다(결정 82). 공고 한 버전의 추출 결과와 사람 스냅샷을 받아 경로별 판정·물을 칸·예상 순위·가점·서류를 계산한다. DB·네트워크·시계에 닿지 않는다. 오늘 날짜는 요청의 `judge_date`만 쓴다.

- 설계: [판정 엔진 내부 설계(270)](../../../../docs/result/ai/S15P31A303-270-judgment-engine-design.md). 코드 주석의 D 번호는 이 문서의 결정 번호다.
- 엔진 버전: `engine.py`의 `ENGINE_VERSION`. 판정 결과가 바뀌는 변경이면 올리고, BE 설정 `oinkoink.judgment.engine-version`(`backend/src/main/resources/application.yml`, 환경 변수 `JUDGMENT_ENGINE_VERSION`)도 같이 맞춘다. BE 판정 기록 재사용 키에 들어가서, 다르면 BE가 저장한 기록을 찾지 못해 매번 다시 판정하고 추가 질문 조회(A22)가 404로 실패한다(-658). 두 값이 다르면 `tests/judgment/test_engine_version_sync.py`가 실패한다.
- API 라우트·실패 처리·번들 읽기는 `api/README.md`, DB 번들 로더는 `store/bundle_store.py`(276)다.

## 판정 순서 (`engine.judge`)

0. 걸러내기(`gate.py`): 판정을 연 상품이 아니면 NOT_SUPPORTED, 공개 규칙이 없으면 NOT_READY, 모르는 스키마 버전이면 경로마다 확인 필요.
1. 경로 식별(`identify.py`): 유형 구분 조건으로 해당 경로를 고른다. 판정 범위는 줄이지 않는다(D22·D30).
2. 조건 계산(`evaluate.py`·`operands.py`·`household.py`·`derived.py`·`classify.py`): 규칙 조건식 → 조건 결과 5종.
3·4. 결합·예상 순위(`combine.py`·`rank.py`): 조건 → 순위 묶음 → 경로 → 공고 대표.
5. 가점(`points.py`)·서류 선별(`documents.py`).
6. 물을 칸(`ask.py`): 결과를 바꿀 수 있는 칸만.
7. 공고 대표와 적용 대상 조건(`applies.py`).

모집단위 칸을 읽는 규칙이 있는 경로는 모집단위마다 다시 계산한다(D20).

## 파일

| 파일 | 내용 |
| --- | --- |
| `engine.py` | 진입점 `judge(NoticeBundle, DetailRequest) -> DetailResponse`, `ENGINE_VERSION` |
| `contract.py` | 판정 API 요청·응답 계약(Pydantic, 183에서 들임). 182 정답 JSON(`tests/fixtures/judgment_cases`)이 이 모델로 검사한다 |
| `bundle.py` | 판정에 쓰는 공고 한 버전 `NoticeBundle`, 버전과 상관없이 읽는 머리 정보 `NoticeHead` |
| `context.py` | 판정 맥락(추출 결과 + 요청). 판정 불가 칸 접두어 `UNSUPPORTED|`·`NO_COLUMN|`(639) |
| `values.py` | 값 5종(있음·빠짐·모름·해당 없음·판정 불가)과 조건 결과 타입 |
| `gate.py` | 0단계 걸러내기 |
| `identify.py` | 1단계 경로 식별 |
| `evaluate.py` | 2단계 조건식 해석, 규칙 1개 → 규칙 평가 |
| `operands.py` | 피연산자 13종 → 값(스키마 4.4) |
| `household.py` | 세대범위 → 세대원 목록 |
| `derived.py` | 계산 칼럼(카탈로그 5-1·5-2)을 재료 칼럼으로 계산(416) |
| `fact_history.py` | 프로필 시점별 값에서 규칙 기준일의 스냅샷 고르기(624) |
| `classify.py` | 규칙이 읽는 칸의 카탈로그 분류로 판정할지 가르기(392: 결격 = 직접 확인, 절차·기업 = 제외) |
| `combine.py` | 3·4·7단계 결합 |
| `rank.py` | 4단계 예상 순위 |
| `points.py` | 5단계 예상 가점(275) |
| `documents.py` | 서류 선별(385) |
| `applies.py` | 임대조건·일정 행의 적용 대상 조건(386) |
| `ask.py` | 6단계 물을 칸 |
| `display.py` | 규칙 평가 → 계약 `Condition`과 사유 문구 재료. 문장은 FE가 만든다 |
| `legacy_fields.py` | 옛 칸 이름 → 카탈로그 식별자(414 D1, 임시). 옛 이름 공개 차수가 0건이 되면 지운다(461) |

## 시험

- `tests/judgment/`: 단계별 시험과 정답 케이스(`test_cases.py`, 182·238). CI `ai-check`의 `uv run pytest`가 돈다.
- 상품별 판정 개방 평가는 `evaluation/`(평가 실행기)와 `ai/eval/README.md`.

## 두지 않는 것

- DB·S3 읽기 → `store/bundle_store.py`. HTTP 라우트 → `api/`.
- 외부 호출(LLM·Upstage). 판정은 외부 호출을 하지 않는다.
- 사용자 스냅샷을 로그에 남기는 코드(`core/README.md` 「로그에 남기지 않는 것」).
- 판정 결과 문장. 엔진은 재료만 내고 FE가 문장을 만든다(명세 3장).
