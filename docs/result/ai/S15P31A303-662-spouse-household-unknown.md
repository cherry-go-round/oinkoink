# S15P31A303-662 — 예비신혼부부의 예비배우자 등본 사람을 「모름」으로 두지 않기

## 1. 머리말

- 티켓: [S15P31A303-662](https://ssafy.atlassian.net/browse/S15P31A303-662)
- 브랜치: `fix/S15P31A303-662-spouse-household-unknown`(develop `cd560ae7` 위)
- 계획서: [S15P31A303-662-spouse-household-unknown.md](../../plan/ai/S15P31A303-662-spouse-household-unknown.md)
- 한 줄 요약: 예비신혼부부면 예비배우자 등본의 다른 사람을 세대에 넣지 않는다. 엔진이 앱에 없는 사람을 자리로 둘 때는 새 사유 `MEMBER_UNLISTED`로 낸다. 칸 이름 없는 「모름」이 합계·인원 계산에서 빠지던 버그도 함께 고쳤다(엔진 0.8.2). SDP-18이 정답(신혼부부 1순위 지원 가능)과 같아졌고, 14개 상품 평가에서 잘못된 「지원 가능」은 0 그대로다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/judgment/household.py` | 예비신혼부부(`is_engaged` 「예」)는 배우자 등본 자리를 만들지 않음. 엔진이 만드는 「모름」 자리 네 곳을 `Unjudgeable("MEMBER_UNLISTED")`로. 사용자 「모름」 자리 두 곳에 모름 칸 이름을 붙임 |
| `ai/src/oinkoink_ai/judgment/contract.py` | `ReasonCode`·`REASON_SIDE`에 `MEMBER_UNLISTED`(시스템 쪽 2) |
| `ai/src/oinkoink_ai/judgment/documents.py` | 서류 조건이 `MEMBER_UNLISTED`로 확인 필요면 `USER_UNKNOWN`처럼 「정보 부족」(`INFO_MISSING`) |
| `ai/src/oinkoink_ai/judgment/engine.py` | `ENGINE_VERSION` 0.8.1 → 0.8.2 |
| `backend/src/main/resources/application.yml` | `engine-version` 기본값 0.8.2(-658, 두 값이 다르면 BE가 판정 기록을 찾지 못함) |
| `ai/tests/judgment/test_household_scope.py` | 예비신혼부부·기혼 분리 배우자·부모 행 없는 합계·사용자 모름 칸 이름 시험 4개. 사례 A의 사유를 `MEMBER_UNLISTED`로 |
| `ai/tests/judgment/test_documents.py` | 부모 행 없는 수급자 증명서가 「정보 부족」인지 시험 1개 |
| `ai/tests/fixtures/judgment_cases/MT-01.json` | 대학생 경로 `R-SH428-04`(본인 및 부모 소득 합계) 정답을 충족 → 확인 필요(`MEMBER_UNLISTED`)로 |
| `frontend/src/features/announcementDetail/labels.ts`(+`labels.test.ts`) | `MEMBER_UNLISTED` 문구 「판정에 들어가는 가족 중 앱에 정보가 없는 사람이 있어요」 |
| `docs/api/notice-analysis-api.md` | 사유 코드 표에 `MEMBER_UNLISTED`, 변경 이력 「11/11 앱에 없는 세대원 사유 (-662)」 |

## 3. 코드

**원인.** SDP-18(강북 예비신혼부부)의 1순위 「무주택세대구성원」(`R-39b86c2e-B04-02`)이 「확인 필요」였다.
- `_list_spouse_household`(-408)는 배우자가 따로 등본에 있으면 그 등본의 사람 자리를 「포함 여부 모름」으로 넣는다. 예비신혼부부는 혼인신고 전이라 예비배우자 등본이 늘 따로라 항상 걸렸다.
- 그 자리는 칸 이름 없는 `Unknown(())`이라 사유가 `USER_UNKNOWN`이었다. 사용자는 「모름」을 고른 적이 없고 다시 물을 칸도 없었다.

**D1 예비신혼부부(결정 A).** 온보딩 3-1-1 「아직 혼인신고 전이에요」(`is_engaged`)가 「예」면 모든 세대범위에서 이 자리를 만들지 않는다.
- 근거 원문: 「예비신혼부부의 경우 현재 주민등록표 등본 구성에도 불구하고 예비신혼부부 세대구성원을 대상으로 소득 등을 산정」(`C-39b86c2e-0086`), 세대구성확인서 「혼인으로 구성될 세대구성원」(`C-39b86c2e-0102-r010`).
- 예비배우자 본인은 배우자 행으로 그대로 본다(주택·소득 시험으로 확인).
- `is_engaged`가 빠짐·모름이면 기혼일 수도 있어 전처럼 둔다.

**D2·D3 새 사유(결정 A·A).** 엔진이 앱에 없는 사람을 자리로 두는 네 곳의 값을 판정 불가 `MEMBER_UNLISTED`로 바꿨다.
- 네 곳: ① 따로 등재된 배우자의 등본 사람, ② 답한 인원보다 모자란 세대원 행, ③ 「본인과 부모」 범위의 따로 사는 부모, ④ 계부모일 수 있는 「기타」 행.
- 같은 값 객체를 모듈 상수 `_MEMBER_UNLISTED`로 둔다. 대표 사유 순서는 시스템 쪽(`UNSUPPORTED`와 같음)이라 빠진 칸(`FIELD_MISSING`)이 함께 있으면 그쪽이 대표다.
- BE `ConditionAssembler`는 `USER_UNKNOWN`일 때만 입력 연결을 열어, 이 줄은 근거 보기(`VIEW_EVIDENCE`)다. BE 코드는 바꾸지 않았다.

**찾은 버그와 D4(결정 A).** `values.merge_values`는 모름 칸 이름을 모아 판단해서, 칸 이름 없는 `Unknown(())`은 그냥 지나쳤다.
- 그래서 「전원·하나라도」 조건에서는 확인 필요가 됐지만, 합계·인원(소득 합계·가구원 수)에서는 그 사람이 없는 것처럼 계산했다. 예: 부모 행 없는 대학생의 「본인과 부모 소득 합계」를 본인 소득만으로 「충족」.
- 엔진 자리는 판정 불가 값이 돼서 빠지지 않는다. 사용자 「모름」 자리 두 곳(세대원의 「같은 등본」 모름, 「같은 등본 가족 있음」 모름)은 `Unknown(outcome.unknown_fields)`·`Unknown(("has_co_registered_members",))`로 칸 이름을 붙였다. 이제 칸 이름 없는 모름 자리는 엔진에 남지 않는다(`merge_values` 자체는 그대로, D4 B는 하지 않음).

**D5 화면 문구(결정 1).** 「판정에 들어가는 가족 중 앱에 정보가 없는 사람이 있어요」. 이 코드를 모르는 화면은 기본 문구 「공고문 또는 기관 확인이 필요해요」라 배포 순서는 상관없다.

**정답 고침(MT-01).** 혼자 사는 사람이 대학생 경로를 볼 때, 정답이 「본인 및 부모 소득 합계」를 부모 없이 「충족」으로 적고 있었다(위 버그). 확인 필요(`MEMBER_UNLISTED`)로 고쳤다. 경로 결과(지원 불가)는 그대로다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `cd ai; uv run ruff check .` | 통과 |
| `uv run ruff format --check .` | 통과(286개) |
| `uv run python -m compileall -q src` | 통과 |
| `uv run pytest` | 2438 통과, 57 건너뜀(develop `cd560ae7` 위). `test_engine_version_sync.py`로 BE 기본값 0.8.2 일치 확인 |
| `cd frontend; npm test` | 70개 묶음 865개 통과 |
| `npm run typecheck`, `npm run lint` | 통과 |
| 평가 기준: develop 엔진 0.8.1 `eval-20261111T081153Z` | 수요자맞춤형 경로 14/20, 나머지 13개 상품 합격 |
| 평가: 이 브랜치 엔진 0.8.2 `eval-20261111T081418Z` | 수요자맞춤형 경로 15/20, 공고 대표 15/20, 예상 순위 5/10, 물을 칸 19/19, 잘못된 「지원 가능」(공고·경로·순위) 0·0·0, 처리 실패 0. 바뀐 케이스는 SDP-18 하나(확인 필요 → 지원 가능, 정답과 같음). 다른 13개 상품은 모든 지표가 기준과 같다 |
| 조건 단위 비교(기준 ↔ 이 브랜치, 사례 226건) | 32개만 바뀜: 충족 27·충족 안 됨 4 → 확인 필요(`MEMBER_UNLISTED`), SDP-18 「무주택세대구성원」 확인 필요 → 충족. 31개는 LH 행복 대학생 「본인과 부모 소득 합계」(LHH 6건), SH 행복 대학생 같은 규칙 2경로(SHH 11건), LH 다자녀 기혼 분리 배우자 「세대 소득·총자산·자동차」(LMC-10). 이 조건이 든 경로는 다른 조건으로 결과가 이미 정해져 경로 결과는 그대로다 |
| 사용자 「모름」 자리(평가셋에 케이스 없음) | 시험 표본으로 확인: 「같은 등본 가족 있음」 모름·부모의 「같은 등본」 모름이면 소득 합계가 충족 → 확인 필요(`USER_UNKNOWN`, 모름 칸 `has_co_registered_members`·`1.is_resident_together`). `test_user_unknown_keeps_field_names` |

- 평가 입력: 개발 DB 공개 차수 19개 공고(평가셋 전부)를 `oinkoink-ai-worker` 컨테이너 안에서 `get_extraction_result(with_sources=False)`로 읽어 내보냈다(읽기 전용 연결). 내보낸 파일·실험 스크립트는 저장소 밖(로컬 임시 폴더)에 있다.
- 설계 실험(저장소 파일은 그대로, 스크래치에서 함수만 바꿔 평가): D1만 `eval-20261111T073435Z`, D1+네 자리 `eval-20261111T074646Z`, +사용자 모름 칸 이름 `eval-20261111T075112Z`. 위 최종 결과와 같다.
- 생략·실행 불가 항목과 이유:
  - BE 시험(Gradle)은 돌리지 않았다. BE는 설정 기본값 한 줄만 바뀌었고, 그 값은 ai 동기화 시험이 본다. BE 시험 코드·자료에서 이 기본값(`0.8.x`)을 쓰는 곳은 없다(검색으로 확인).
  - 개발 서버 판정 API로는 부르지 않았다(배포 전). 머지·배포 뒤 SDP-18을 판정 API로 확인한다.
  - 실제 앱 화면에서 새 문구는 보지 않았다(FE 단위 시험만).
- 최신 기준 브랜치 반영 여부: 반영. 구현 중 develop에 -687(엔진 0.8.1)·-560·-591·-680·-683·-688이 머지돼, 커밋 전 작업을 패치로 두고 브랜치를 develop `cd560ae7`로 빨리 감기한 뒤 다시 얹었다. 충돌은 `engine.py` 버전 줄과 명세 변경 이력 위치 두 곳이었다. 그 위에서 위 검사·평가를 다시 돌렸다.

## 5. 남은 것·위험

- 미충족 완료 기준: 「리뷰와 develop Merge」(사람이 한다). 나머지 완료 기준은 채웠다.
- 남은 작업·위험:
  - 본인 소득만으로 이미 기준을 넘는 사람도 부모·배우자 등본 사람 정보가 없으면 「충족 안 됨」 대신 「확인 필요」로 보인다(평가셋 4개 조건). 잘못된 「지원 가능」은 아니다. 「아는 사람 합만으로 넘으면 충족 안 됨」(D3 C)은 필요하면 따로 티켓으로 한다.
  - 부모 행 없는 대학생, 배우자가 따로 등본에 있는 기혼자처럼 합계 조건을 보던 사람은 그 조건이 「충족」에서 「확인 필요」로 바뀐다. 전에는 그 사람을 빼고 계산한 결과였다.
  - 엔진 버전이 바뀌어 배포 뒤 저장된 판정 기록은 재사용되지 않고 다시 판정된다(의도한 동작). 서버 env에 `JUDGMENT_ENGINE_VERSION`을 따로 두었다면 0.8.2로 맞춰야 한다(-667 결과 문서 기준 지금은 없음).
  - 노션 FE-BE 명세에 `MEMBER_UNLISTED` 줄을 더하는 일은 지영님이 한다.
  - 배포 뒤: 판정 API로 SDP-18 확인, 필요하면 `ai/eval/README.md` 판정 개방 기록에 평가 줄을 더한다.
- 전달 상태: 커밋 전. 커밋·push·MR은 각각 허락을 받는다.
