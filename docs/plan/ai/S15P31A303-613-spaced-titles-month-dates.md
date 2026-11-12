# S15P31A303-613 — 띄어 쓴 조건 장 제목과 달만 적힌 일정 추출 보완

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-613
- 브랜치: `fix/S15P31A303-613-spaced-titles-month-dates`
- 완료 기준:
  - [ ] 개발셋 100건·재생 9건·적재 공고에서 띄어 쓴 장 제목이 얼마나 있고, 빈칸 없이 볼 때 분류가 바뀌는 묶음을 크레딧 0으로 센다 → 아래 「조사 결과」
  - [ ] 띄어 쓴 조건 장 제목을 조건으로 분류한다. 23 「2 . 입 주 자 격 및 순 위」 묶음이 발췌 없이 조건 묶음이 되는지 테스트한다
  - [ ] 달만 적힌 일정(「2월 ~ 3월 예정」)을 담는 방법을 정하고(TBD + source_text, 또는 달 정밀도) 지시·검증·FE 표시 영향을 확인한다
  - [ ] 바뀐 묶음만 GMS로 다시 불러(대상·예상 크레딧 먼저 확인) 23 소득·자산·순위 규칙과 22·23 입주·계약 일정이 나오는지 확인한다. 적재는 재현님이 한다
  - [ ] 평가셋·재생 9건의 묶음·결과가 바뀌지 않는지(또는 바뀐 만큼만) 확인한다
  - [ ] pytest·ruff, 결과 문서 작성, 리뷰와 develop Merge

## 왜 필요한가

596에서 SH 수요자맞춤형 2건을 다시 뽑았는데 두 가지가 남았다.

- 23 강북구 신혼부부의 자격 장 「2 . 입 주 자 격 및 순 위」는 글자 사이가 떨어져 조건 낱말을 못 찾는다. 금지 문형으로만 조건 묶음이 되어 걸린 문장만 발췌해 보냈고, 자격 규칙이 1개만 나왔다.
- 달만 적힌 입주·계약 일정이 빠졌다.

## 조사 결과 (0크레딧)

### 띄어 쓴 제목

실험 방법: 분류 함수만 「조건·데이터 낱말을 빈칸 없이 본다」로 바꿔 끼운 dry-run을 돌렸다(소스는 고치지 않음). 기준선(develop 코드 dry-run)과 묶음표를 비교했다.

| 대상 | 바뀐 공고 | 바뀐 묶음 |
| --- | --- | --- |
| 재생 9건 | 0 | — |
| 개발셋 100건 | 3 (GH 800·801·808, GH 장기전세·국민임대) | 아래 |
| SH 22·23 | 1 (23) | B04 |

바뀐 묶음은 세 갈래다.

- 띄어 쓴 자격 장(「4 신 청 자 격」·「3 신 청 자 격」, 23 「2 . 입 주 자 격 및 순 위」)
  - 전: 금지 문형으로 올린 조건 묶음이라, 걸린 문장만 발췌했다.
  - 후: 제목 낱말로 조건 묶음이 되어 본문 전체가 들어간다.
  - 23 B04는 703자에서 5,328자가 된다. GH 800 B13, 808 B06·B07도 같다.
- 띄어 쓴 공급 개요 장(「1 공 급 개 요」, GH 800 B05, 801 B05·B07, 808 B03·B05)
  - 전: 안내 묶음이다.
  - 후: 데이터 묶음이 된다. 다만 추출 대상 제목(`_DATA_TARGET_TITLE`의 `공급\s*개요`)이 「공 급」 사이 빈칸을 못 받아 여전히 건너뛴다.
  - GH 808 B05(주택관리번호)는 예비입주자 안내 문장 속 「당첨 취소」로 조건이 됐던 묶음이다. 데이터로 바뀌는 것이 맞다.
- 공통 기준 절(배점표)의 참조 목록에 새 조건 묶음이 더해진다(GH 800 B17, 808 B17).

GH 3건은 개발 DB에 적재되지 않은 공고라 지금 적재본에는 영향이 없다. 다음 배치부터 적용된다.

### 달만 적힌 일정

- 두 공고 모두 LLM이 뽑지 않고 `unextracted`에 남겼다.
  - 22: 「입주예정 2027. 2월 ~ 3월 예정 — 일(日)이 원문에 없어 날짜로 표기할 수 없음」
  - 23: 「계약 및 입주 2027. 3. ~ 5. 예정 — 일 단위 날짜가 없어 구분 불가」
- 담을 칸은 이미 있다.
  - `date_status` TBD·INDIVIDUAL_NOTICE + `source_text`(원문)
  - 524 적재본(제주 M08)이 「입주예정 ‘27.08, 정확한 입주시기는 추후 개별 통보」를 MOVE_IN INDIVIDUAL_NOTICE + source_text로 담고 있다.
  - 그래서 스키마·DB는 바꾸지 않는다.
- 지시문(`prompts.py` 데이터 지시)에는 날짜가 정해지면 FIXED, 미정이면 TBD라고만 있다. 「달까지만 있으면」 어떻게 할지가 없다.
- 화면
  - FE(`announcementDetail/labels.ts` `getScheduleDateText`)는 TBD면 `sourceText ?? '추후 공지'`를 보여 준다.
  - BE(`NoticeDetailService.toEvent`)는 `sourceText`를 늘 null로 보낸다(DB `notice_schedule.payload_json`에는 있다).
  - 지금은 「추후 공지」로 보이고, BE가 칸을 채우면 원문이 보인다.

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/parse/clause_kind.py`
  - 조건·데이터 낱말을 모두 빈칸을 지운 제목 경로로 찾는다. 596의 「모집개요」 전용 목록은 데이터 낱말로 합친다.
  - 조건이 먼저인 순서는 그대로다.
- `ai/src/oinkoink_ai/extract/bundles.py`
  - `_DATA_TARGET_TITLE`의 낱말 사이에 빈칸을 허용한다(「공 급 개 요」·「임 대 조 건」·「일 정」).
  - 「1 공 급 개 요」가 데이터 추출 대상이 되면 GH 3건은 공급 개요 표에서 모집단위·공급이 더 뽑힌다. 이 바뀜은 구현 뒤 dry-run으로 다시 센다.
  - 다른 제목 정규식(일정 묶음·선정·서류 제목)은 이번에 바꾸지 않는다.
- `ai/src/oinkoink_ai/extract/prompts.py` 데이터 지시
  - 「날짜가 달까지만 있으면(예: "2027. 2월 ~ 3월 예정") date_status="TBD", starts_at·ends_at은 비우고 source_text에 원문 날짜 문구를 적는다」를 더한다.
  - 「한 칸에 두 일정(「계약 및 입주」)이 함께 적혔으면 일정마다 같은 원문으로 한 줄씩 낸다」를 더한다.
  - `PROMPT_VERSION`을 올린다(`613-v1`).
- 테스트
  - `tests/parse/test_postprocess.py`: 「4 신 청 자 격」·「2 . 입 주 자 격 및 순 위」 → CONDITION, 「1 공 급 개 요」 → DATA
  - `tests/extract/test_bundles.py`: 23 꼴 띄어 쓴 자격 장에 금지 문장이 있어도 `TITLE_WORDS` 조건 묶음이고 발췌하지 않는다. 「1 공 급 개 요」 묶음이 추출 대상이다.
  - 지시 문구 테스트가 있으면 새 규칙 문장을 확인한다.
- README(`parse/`·`extract/`) 한 구절

### BE: 일정 원문(`sourceText`) 내려 주기 (11/09 범위 추가)

달만 적힌 일정이 화면에 「추후 공지」로만 보이지 않게 한다. FE는 이미 `sourceText`를 보여 준다.

- `backend/.../notice/application/NoticeQueryRepository.java` `ScheduleItem`
  - `@Nullable String sourceText` 칸을 더한다.
  - 기존 10개 인자 생성자를 보조 생성자로 남긴다(테스트 11곳은 그대로).
- `backend/.../notice/infrastructure/JdbcNoticeQueryRepository.java`: `payload_json.source_text`를 읽는다. 빈 문자열이면 null이다.
- `backend/.../notice/application/NoticeDetailService.java` `toEvent`
  - FIXED가 아닌 일정에 `sourceText`를 넘긴다. FIXED면 지금처럼 null이다.
  - `timeQualifier`·`condition`은 그대로 null이다.
- `backend/.../notice/application/dto/response/ScheduleResponse.java`: `sourceText` 설명을 「TBD·INDIVIDUAL_NOTICE 일정의 원문」으로 고친다.
- `docs/api/notice-analysis-api.md`: A16 「`sourceText` 늘 null」 문장을 고친다.
- 테스트: `NoticeDetailService` 상세 일정 응답에서 TBD 일정의 `sourceText`가 실리고 FIXED는 null인지 확인한다(기존 테스트 파일에 더함).
- 검증: `./gradlew checkstyleMain checkstyleTest test`
- MR 리뷰어로 석호님(BE)을 넣는다. DB·공용 코드·CI 변경은 아니다.

### 같은 주소로 합친 모집단위 이름의 호수 떼기 (11/09 적재 뒤 범위 추가)

23 B01 2차 재추출에서 LLM이 호수를 주택형이 아닌 모집단위 이름에 붙였다. 「인수봉로 72길 15-18 해피하우스 202호」·「… 303호」가 그렇게 나왔다. 596 같은 주소 합치기가 둘을 「… 202호」 하나로 합쳐, 303호 주택이 202호 이름 아래 보인다.

- `ai/src/oinkoink_ai/validate/notice_data.py` `_merge_same_address_units`
  - 합친 단위들의 이름 끝 「N호」가 둘 이상 서로 다르면, 남긴 단위 이름에서 「N호」를 뗀다(「인수봉로 72길 15-18 해피하우스」).
  - natural_key의 이름 부분도 같이 바꾼다. 단위 순서는 그대로 둔다.
  - 호수가 하나뿐이거나 없으면 지금과 같다.
- `ai/tests/validate/test_notice_data.py`: 202호·303호 단위 → 건물 이름 하나, 공급·임대 참조가 옮겨짐
- 확인(0크레딧)
  - 22·23을 613 재추출 기록으로 재생해 23 모집단위 이름만 바뀌는지 본다.
  - 재생 9건 중 재생되는 3건의 결과가 develop과 같은지 본다.
- `load-613`을 다시 만들어 23만 차수 3으로 넣는다. 22는 파일이 같아 적재 스크립트가 건너뛴다.

## 검증 — 단계 → 확인 방법

- 단위 테스트 → `uv run pytest`, `uv run ruff check`, `uv run ruff format --check`
- 묶음(0크레딧) → 개발셋 100건·재생 9건·SH 2건 dry-run을 develop과 비교한다. 위 실험 결과와 같은 공고·묶음만 바뀌어야 한다(데이터 대상 정규식 변경분은 GH 공급 개요 묶음이 추출 대상이 되는 것까지).
- 재생 9건 결과 → 묶음이 같으므로 결과도 같다. 재생이 되는 3건(전세·든든·전북)은 `extraction-result.json`을 비교한다.
- 재추출(GMS, **부르기 전에 확인받음**) → 596 재추출 기록을 재생하고 아래만 다시 부른다.
  - 23 B04(조건, 5,328자): 소득·자산·순위 규칙이 나오는지
  - 22 B01·23 B01(데이터, 새 지시): 입주·계약 일정이 TBD + source_text로 나오는지
  - 예상: 약 3천~5천 크레딧. 조건 지시가 커서 B04가 회당 약 1.5천~2.5천, 데이터 2개가 596 실측 약 1.1천이다.
  - 적재용 결과는 `shim/2026-11-09/load-613`으로 넘기고, 적재는 재현님이 한다.

## 하지 않을 것

- 판정 개방(`judgment_enabled`), 한도로 미룬 다른 공고의 일괄 재추출
- GH 800·801·808 재추출. 적재되지 않은 개발셋 공고다.
- 스키마·DB에 달 정밀도 칸 추가
- 일정·선정·서류 제목 정규식의 빈칸 처리
- BE `timeQualifier`·`condition` 채우기, 홈 일정·신청 기록의 TBD 일정 표시

## 열린 질문

- 없음. BE `sourceText`는 이 티켓에서 한다(11/09 결정).
