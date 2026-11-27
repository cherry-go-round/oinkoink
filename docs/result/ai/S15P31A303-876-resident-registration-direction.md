# S15P31A303-876 — 든든전세 「주민등록 말소 시 신청 불가」 조건 방향 확인

## 1. 머리말

- 티켓: [S15P31A303-876](https://ssafy.atlassian.net/browse/S15P31A303-876)
- 브랜치: `fix/S15P31A303-876-resident-registration-direction` (develop 14fb9628 기준)
- 계획서: [S15P31A303-876-resident-registration-direction.md](../../plan/ai/S15P31A303-876-resident-registration-direction.md)
- 한 줄 요약:
  - 「주민등록 말소·거주불명이면 신청 불가」를 `is_resident_registration_active == true`로 뒤집어 뽑은 결격 규칙을 `== false`로 바꿨다. 후처리이고 LLM은 쓰지 않는다.
  - 지시의 칸 뜻도 「주민등록 유지」로 고쳤다.
  - 서버 공개 차수 8건을 새 차수로 적재했다. 판정 결과는 그대로다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/extract/columns.py` | 지시에 넣는 이 칸의 뜻을 「주민등록 유지(예·아니오). 말소·거주불명이 아니면 예」로 덮어씀(`_MEANING_OVERRIDES`). 카탈로그는 그대로 |
| `ai/src/oinkoink_ai/extract/prompts.py` | 버전 `876-v1`, 이력 줄 |
| `ai/src/oinkoink_ai/validate/eligibility_rules.py` | `_align_resident_registration`: 신청 불가 규칙의 조건이 `== true` 하나뿐이면 `== false`로 뒤집는다 |
| `ai/tests/validate/test_eligibility_rules.py` | 테스트 1개(뒤집기, 맞는 규칙은 그대로 둠, 다시 돌려도 같음) |
| `ai/tests/extract/test_rules.py` | 지시에 바뀐 뜻이 들어가는지 확인하는 테스트 1개. 지시 버전 확인을 874 테스트에서 옮김 |
| `ai/eval/README.md` | 「판정 개방 기록」 적재 줄 |

- 저장소 밖: 조사·회귀·적재·판정 비교 스크립트와 기록은 `shim/2026-11-27/876/`에 있다.

## 3. 확인한 것과 원인

- 817 기록: 든든전세 918(`batch5.jsonl`)·922(`batchE.jsonl`)가 `is_resident_registration_active == true → CANNOT_APPLY`로 되어 있다.
- 공개 공고 160건에서 이 칸을 읽는 규칙은 10개였고, 8개가 거꾸로였다.
  - 거꾸로: 든든전세 918·922·923·929·934, LH 21072-2·21074, 청년매입 M08
  - 맞음: 든든전세 927·21077
- 원인: 지시에 넣는 칸 뜻이 카탈로그 이름 「주민등록 말소·거주불명 여부(예·아니오)」였다. 「예 = 말소」로 읽혀 키(`…_active`)와 반대가 된다.
- 사용자에게 보이는 영향은 없었다.
  - 결격 칸이라 엔진은 「직접 확인할 사항」으로만 내고 경로 결과에 넣지 않는다.
  - 화면은 규칙의 원문 이름과 「비해당」 체크만 보여 준다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run ruff check .`, `uv run ruff format --check .`(`ai/`) | 통과 |
| `uv run pytest`(`ai/`) | 2786 passed, 66 skipped |
| 회귀: 서버 공개 공고 160건에 후처리 적용(브랜치 코드, 읽기만) | 바뀐 공고 8건, 위 8개 규칙뿐 |
| 적재 check·apply(11/27 14:24, 배포 이미지 14fb9628) | 8건 실패 0. 바뀐 칸은 그 규칙의 `condition`뿐이고 행 수는 같다 |
| 적재 뒤 다시 조사 | 이 칸을 읽는 공개 규칙 10개가 모두 `== false → CANNOT_APPLY` |
| 배포 판정 API: 평가셋 사람 322명 × 8건, 적재 전·후 | 판정이 열린 6건은 모두 `JUDGED`이고, 2576줄 전·후 결과가 모두 같다. 21072-2·21074는 판정이 닫혀 있어 전·후 모두 `NOT_SUPPORTED` |

- 계획서와 달라진 것: 없음.
- 생략·실행 불가 항목과 이유:
  - 지시 변경은 LLM으로 다시 뽑아 보지 않았다. 지시 텍스트 테스트로만 확인했다.
  - 이미 뽑힌 공고는 후처리가 맞춘다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 develop Merge.
- 남은 작업·위험:
  - 원문에 말소 금지 문장이 있는데 규칙이 없는 공고가 있다. SH 428(「주민등록말소자 등 신청이 불가」)과 QA17이다. 조사에서 말소 문구가 있고 규칙이 없는 공고는 50건이었지만, 대부분은 금지가 아니다(「말소자는 소득 산정에서 제외」 등).
  - 카탈로그 이름 「주민등록 말소·거주불명 여부」는 그대로다. 직접 확인 안내의 칸 이름에 쓰인다.
  - 서버 `~/876/`(스크립트·브랜치 src 복사)는 커밋 뒤 지운다.
