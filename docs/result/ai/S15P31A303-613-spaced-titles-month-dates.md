# S15P31A303-613 — 띄어 쓴 조건 장 제목과 달만 적힌 일정 추출 보완

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-613
- 브랜치: `fix/S15P31A303-613-spaced-titles-month-dates`
- 계획서: [S15P31A303-613-spaced-titles-month-dates.md](../../plan/ai/S15P31A303-613-spaced-titles-month-dates.md)
- 한 줄 요약
  - 제목 낱말을 빈칸 없이 본다.
  - 달까지만 적힌 일정은 TBD + 원문으로 뽑는다.
  - BE가 그 원문(`sourceText`)을 상세 일정에 내려 준다.
  - 23 강북구 신혼부부의 자격 규칙이 1개에서 25개가 됐고, 22·23의 입주·계약 일정이 나왔다(GMS 3,667크레딧).

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/parse/clause_kind.py` | 조건·데이터 낱말을 빈칸 없이 적고, 제목마다 빈칸을 지워 찾는다(제목끼리는 잇지 않음). 596의 「모집개요」 전용 목록은 데이터 낱말로 합쳤다 |
| `ai/src/oinkoink_ai/extract/bundles.py` | `_DATA_TARGET_TITLE`을 빈칸 없는 낱말로 바꾸고, `_mark_skips`에서 빈칸을 지운 제목으로 찾는다 |
| `ai/src/oinkoink_ai/extract/prompts.py` | 데이터 지시: 달까지만 있는 일정은 TBD + `source_text`, 한 칸의 두 일정은 한 줄씩. `PROMPT_VERSION` 613-v1 |
| `ai/src/oinkoink_ai/parse/README.md`, `ai/src/oinkoink_ai/extract/README.md` | 613 한 구절씩 |
| `ai/tests/parse/test_postprocess.py` | 띄운 자격·공급 개요 제목 분류, 제목끼리 잇지 않음 |
| `ai/tests/extract/test_bundles.py` | 띄운 자격 장은 금지 문장이 있어도 `TITLE_WORDS` 조건이고 발췌하지 않음, 「1 공 급 개 요」는 데이터 추출 대상 |
| `ai/tests/extract/test_rules.py` | 데이터 지시에 달 단위 일정 문구 |
| `ai/src/oinkoink_ai/validate/notice_data.py`, `ai/src/oinkoink_ai/validate/README.md` | 같은 주소로 합친 모집단위들의 이름 끝 호수가 서로 다르면 남긴 이름에서 호수를 뗀다(natural_key 함께, 순서 유지) |
| `ai/tests/validate/test_notice_data.py` | 202호·303호 단위 → 건물 이름 하나, 임대 참조가 옮겨짐, 호가 하나인 건물은 그대로 |
| `backend/.../notice/application/NoticeQueryRepository.java` | `ScheduleItem`에 `@Nullable sourceText`. 기존 10개 인자 생성자는 공개 보조 생성자로 남김 |
| `backend/.../notice/infrastructure/JdbcNoticeQueryRepository.java` | `payload_json.source_text`를 읽음. 빈 문자열은 null |
| `backend/.../notice/application/NoticeDetailService.java` | A16 `toEvent`: FIXED가 아닌 일정에만 `sourceText` |
| `backend/.../notice/application/dto/response/ScheduleResponse.java`, `.../presentation/api/NoticeDetailExamples.java` | `sourceText` 설명과 예시(「개별 안내」) |
| `backend/src/test/.../NoticeDetailServiceTest.java`, `backend/src/test/resources/notice/sample-notices.sql` | 제주 계약(개별 안내) 행에 `source_text`, 접수(FIXED) 행에 빈 문자열을 넣고 단언 |
| `docs/api/notice-analysis-api.md` | A16 `sourceText` 규칙(공통 결정·FE 문구·BE 구현) |

적재용 결과는 저장소 밖 `shim/2026-11-09/load-613/`(`load_613.py`, 공고별 `extraction-result.json`·`report.json`)과 `load-613.tar`에 두었다.

## 3. 코드

### 띄어 쓴 제목

- 원인: 23 「2 . 입 주 자 격 및 순 위」는 낱말 「자격」·「순위」를 못 찾아 안내로 나뉘었다. 그 뒤 금지 문형(외국인 신청 불가 등)으로만 조건 묶음이 되어, 걸린 문장만 발췌해 보냈다(703자, 규칙 1개).
- 고친 것
  - 낱말을 빈칸 없이 적고 제목도 빈칸을 지워 본다.
  - 제목끼리는 「|」로 이어 앞 제목 끝 글자와 뒤 제목 첫 글자가 낱말이 되지 않게 했다.
  - 데이터 추출 대상 제목도 같은 방식으로 본다(「1 공 급 개 요」).
- 결과(dry-run): 23 B04가 `TITLE_WORDS` 조건 묶음이 되어 본문 전체(5,328자)가 들어간다.

### 달만 적힌 일정

- 담을 칸은 이미 있었다. `date_status` TBD·INDIVIDUAL_NOTICE와 `source_text`이고, 524 제주의 「입주예정 ‘27.08 …」가 이미 이렇게 저장돼 있다.
- 지시에 「달까지만 있으면 TBD, 날짜 칸은 비우고 원문 날짜 문구를 `source_text`에, 없는 날을 1일·말일로 채우지 않음」, 「한 칸의 두 일정은 같은 원문으로 한 줄씩」을 더했다.

### BE `sourceText`

- FE(`getScheduleDateText`)는 TBD·개별 안내면 `sourceText`를 먼저 보여 준다. BE가 늘 null을 보내 「추후 공지」로만 보였다.
- 조회 계약 `ScheduleItem`에 칸을 더하고, A16 응답에는 FIXED가 아닌 일정에만 싣는다. FIXED 일정은 날짜가 있으므로 원문을 싣지 않는다.
- 가독성 검토(검사 결과와 별개)
  - 새 칸은 레코드 끝에 두고, 원문이 없는 일정용 10개 인자 생성자를 공개 보조 생성자로 남겼다. 신청 기록·서류 준비 모듈 테스트의 11곳 생성부가 그대로 읽힌다.
  - 긴 생성자와 `this(...)` 호출은 인자마다 한 줄로 썼다(`readability.md`).
  - 빈 문자열을 null로 바꾸는 판단은 조회 구현(`JdbcNoticeQueryRepository`) 한 곳에 두고 주석으로 이유를 적었다.
  - 남은 한계: 보조 생성자는 `sourceText` 없이 만든 일정이 원문이 없다는 뜻이다. 새 생성부가 원문을 빠뜨려도 컴파일에서 드러나지 않는다.

### 재추출 (GMS)

596 재추출 기록을 재생하고 아래만 GMS로 불렀다.

| 묶음 | 결과 | 크레딧 |
| --- | --- | --- |
| 22 B01(데이터) | 입주예정 MOVE_IN TBD 「2027. 2월 ~ 3월 예정」. 일정 4 → 5. 공고 행동 하나의 마감이 이 일정으로 이어짐 | 222 |
| 23 B04(조건) | 규칙 1 → 25. 신청 자격 10개와 순위·배점 15개(강북구민·거주기간·나이·수급자·자녀 수·장애인). 실패 0, 확인 필요 2(배우자 재외국민·외국인), 값참조표 2·세대범위 5 | 2,235 |
| 23 B01(데이터) 1차 | 계약·입주 TBD 「2027. 3. ~ 5. 예정」 2줄. 그러나 주택형이 「202호(42.24㎡)」 → 「42.24」, 「동·호 배정 2.17」·「소득 조사」 일정과 「최장 20년 거주」 메모가 빠짐 | 577 |
| 23 B01(데이터) 2차 | 계약·입주 TBD 2줄 유지, 「소득 조사」·임대기간 메모 회복. 주택형은 「42.24」(전용면적), 「동·호 배정 2.17」은 여전히 `unextracted` | 633 |

- 적재본에는 22는 1차, 23은 B04와 B01 2차를 썼다.
- 23 B01 2차는 호수를 주택형이 아닌 모집단위 이름에 붙였다(「… 해피하우스 202호」·「… 303호」). 596 같은 주소 합치기가 둘을 「… 202호」 하나로 합쳐, 303호 주택이 202호 이름 아래 보였다(1차 적재 뒤 확인).
- 그래서 같은 주소로 합친 이름들의 끝 호수가 서로 다르면 호수를 떼게 했다. 기록 재생으로 결과를 다시 만들었고(0크레딧), 23 모집단위는 「인수봉로 72길 15-18 해피하우스」·「삼양로 123길 40-8 해피하우스 402호」·「삼양로 123길 40-12 해피하우스 302호」다. 호가 하나뿐인 건물은 이름을 그대로 둔다.
- 23 B01이 흔들린 것은 같은 입력에 대한 LLM 답의 차이로 본다. 지시에서 바뀐 것은 일정 규칙뿐이다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest` (ai) | rebase 전 1803 passed, 49 skipped. `origin/develop`(2b638e93) rebase 뒤 1814 passed, 50 skipped. 호수 떼기를 더한 뒤 1815 passed, ruff 통과. 새 테스트는 고치기 전 동작에서 실패하도록 23·GH 꼴로 만들었다 |
| `uv run ruff check`, `uv run ruff format --check` (ai) | 통과(rebase 전·뒤) |
| `./gradlew build` (backend, Gradle은 JDK 21로 띄우고 컴파일·테스트는 툴체인 JDK 25) | BUILD SUCCESSFUL. checkstyle·NullAway 컴파일·테스트 rebase 전 1261개, 뒤 1265개 실패 0 |
| 실험 dry-run(분류만 바꿔 끼움) ↔ develop | 재생 9건 같음, 개발셋 GH 800·801·808, SH 23 B04만 바뀜 |
| 이 브랜치 dry-run ↔ develop(개발셋 100건·재생 9건·SH 2건) | 실험과 같은 공고·묶음만 바뀜. GH 「1 공 급 개 요」 묶음은 데이터 추출 대상이 됨(건너뜀 이유 없음). Upstage 호출 0 |
| GMS 재추출(위 표) | 22 규칙 9·일정 5, 23 규칙 25·일정 6·공급 4·임대 8·모집단위 3 |
| 호수 떼기 뒤 22·23 기록 재생(0크레딧) ↔ 1차 적재본 | 22 같음, 23은 모집단위 이름과 그 키(공급·임대 natural_key)만 바뀜 |
| 재생 9건 11/06 기록 재생 ↔ develop | 재생되는 전세·든든·전북 3건 `extraction-result.json` 같음. 나머지 6건은 develop에서도 같은 오류(11/06 기록에 지금 묶음 id 없음) |

- 평가셋 재평가: 재생 9건의 묶음이 develop과 같아 결과도 같으므로 생략했다.
- 이 PC의 기본 Java가 8이라 Gradle 실행에 JDK 21을 지정했다(`JAVA_HOME`). 처음 시도는 JVM 8로 실패했고, 두 번째는 보조 생성자가 패키지 밖에서 보이지 않아 테스트 컴파일에 실패했다. `public`을 붙여 고쳤다.
- 최신 기준 브랜치 반영 여부
  - `origin/develop`(2b638e93)으로 rebase했다.
  - 그 사이 들어온 `ai/` 변경(변경 요약 `change_summary`·`notice_prep`·배치)과 BE 변경(신청 기록·서류 준비)은 이 티켓의 파일과 겹치지 않는다.
  - pytest·ruff·`./gradlew build`는 다시 돌렸고, 묶음 dry-run 비교는 다시 하지 않았다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 적재: 1차 `load-613`(차수 2)은 넣었다. 호수를 뗀 `load-613`(23만 차수 3, 22는 같아 건너뜀)을 다시 넣는다.
  - 리뷰와 develop Merge. BE 변경이 있어 석호님을 리뷰어로 넣는다.
- 위험
  - GH 800·801·808은 다음 배치부터 자격 장 본문 전체와 공급 개요 표가 추출된다. 조건 묶음이 커져 공고당 크레딧이 늘 수 있다.
  - 23 「동·호 배정 2.17」은 일정으로 나오지 않았다. 주택형은 호수 없이 전용면적(42.24 등)이다.
  - FE는 이미 `sourceText`를 쓰므로 배포 뒤 22·23·제주의 달 단위·개별 안내 일정 문구가 상세 일정에 바로 보인다. 홈 일정·신청 기록은 FIXED 일정만 쓰므로 바뀌지 않는다.
- 후속 제안: 신청 방법·순위별 접수 일정 묶어 보이기. LH 평택송화(NV-LH-2015122300020973-1)는 접수가 인터넷·현장 × 1~3순위 6줄로 보인다. A16에 `applies_if_key` 구분을 내려 주고 FE가 묶어 그려야 한다.
