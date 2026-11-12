# S15P31A303-368 — SH 정정 감지 (제목 키워드로 버전 묶기)

## 1. 머리말

- 티켓: [S15P31A303-368](https://ssafy.atlassian.net/browse/S15P31A303-368)
- 브랜치: `feat/S15P31A303-368-sh-correction-link`
- 계획서: [S15P31A303-368-sh-correction-link.md](../../plan/ai/S15P31A303-368-sh-correction-link.md)
- 한 줄 요약: -367의 정정 묶기 규칙에 SH 제목 표시(`[정정]`·`[수정]`·`(수정)`·`[재정정_…]`·끝 `(수정)`·`: 신청기간 연장`, 약한 표시 `주택정보 추가`·`[변경]`, 취소 `[취소]`)와 제목 공고일 비교를 더했다. 원공고를 못 찾은 정정 글과 약한 표시 글은 새 공고로 저장하되 정정 여부를 남기고, BE가 그 표시를 읽어 목록·홈·내 신청 카드에 「정정」을 붙인다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/collect/corrections.py` | 표시 규칙을 맨 앞 괄호·끝 표시로 넓힘, `PostKind.MARKED`(약한 표시), 공고일 읽기(`read_notice_date`)·같은 공고 판정(`is_same_notice`), 공고명 정규화(끝 표시·괄호 속 날짜·`정정공고`→`공고`). `find_original`은 정규화한 이름 대신 제목을 받는다 |
| `ai/src/oinkoink_ai/worker/batch.py` | 같은 목록 대체 판정에 날짜 비교, 묶지 못한 정정·약한 표시 글에 `is_revision`·`revision_reason`, 집계 `unlinked_corrections` |
| `ai/src/oinkoink_ai/worker/pipeline.py` | `NoticeSource.is_revision`(없으면 지금처럼 `version_no > 1`) |
| `ai/tests/collect/test_corrections.py` | SH 실제 제목 14건 종류, 원공고 쌍 5건, 묶으면 안 되는 쌍 3건, 공고일 읽기 |
| `ai/tests/worker/test_batch.py` | SH 모양 정정 묶기·날짜 다름·약한 표시, 정정 여부 기록(가짜 저장소·실제 DB) |
| `ai/src/oinkoink_ai/collect/README.md`, `ai/src/oinkoink_ai/worker/README.md` | SH 정정 설명 |
| `backend/…/notice/infrastructure/JdbcNoticeListQueryRepository.java` | 공고 목록 카드(A11) `corrected` = `version_no > 1` 또는 `payload_json.is_revision` |
| `backend/…/notice/application/NoticeQueryRepository.java`, `…/infrastructure/JdbcNoticeQueryRepository.java` | `NoticeVersion`에 `revision` 칸과 `corrected()`. 기존 생성자(정정 여부 거짓)는 남김 |
| `backend/…/housingapplication/application/ApplicationCardParts.java` | 홈·내 신청 카드 `corrected`를 `NoticeVersion.corrected()`로 |
| `backend/…/notice/application/NoticeCandidate.java` | `corrected` 설명 |
| `backend/src/test/…/JdbcNoticeListQueryRepositoryTest.java`, `…/NoticeVersionCorrectedTest.java`(새) | 버전 1 정정 글의 `corrected` |
| `docs/api/notice-analysis-api.md` | `corrected` 설명(「정정 묶기가 미뤄져 당분간 false」 지움) |

## 3. 코드

### 정정 표시

SH 게시판 2년치 목록(307 때 받은 14개 유형)에서 정정 관련 낱말이 든 제목 13건을 보고 규칙을 정했다(계획서 「조사」 표).

- 표시는 맨 앞 괄호 하나와 제목 끝에서만 찾는다. 맨 앞 괄호 안의 말이 `취소`·`재정정`·`정정`·`수정`·`변경`으로 시작할 때만 표시다. 그래서 LH 지역 표시 `[인천지역본부]`나 공고명 안의 `수정구`·`수정동`·`여수수정`·`수정계약`은 정정이 아니다.
- 끝 표시: `(수정)`·`(정정)`·`: 신청기간 연장`은 강한 정정, `… 추가`(`주택정보 추가`)는 약한 표시다.
- 맨 앞 표시가 있으면 그것을 먼저 본다(`[정정공고][정정공고]`도 정정).

### 같은 공고 판정

- 공고명: 맨 앞 표시를 모두 떼고, 끝 표시를 떼고, 날짜만 든 괄호를 떼고, 다른 말과 섞인 괄호(`(일자리연계형 지원주택, 2025. 2. 21. 공고)`)에서는 날짜만 뗀다. `…모집정정공고`는 `…모집공고`다.
- 공고일(D3): 티켓은 공고문의 모집공고일·해시를 요구했다. 하지만 공고문 공고일은 추출(크레딧)을 해야 알고, 정정 공고문은 해시가 다르다. 그래서 제목의 공고일로 대신했다. 두 제목에 날짜가 모두 있으면 같아야 묶는다. 날짜는 숫자로 맞춰 `26. 1.30.`와 `2026.01.30`이 같다.
- 원공고는 공고명·상품이 같고 날짜가 맞는 저장 공고가 하나뿐일 때만이다. 같은 목록의 원공고를 건너뛸 때도 같은 판정을 쓴다.

### BE 정정 읽기 (D6, 구현 중 추가)

SH는 원공고를 지우는 일이 많아 정정 글 대부분이 버전 1로 남는다. BE `corrected`가 `version_no > 1`만 보면 「정정」이 붙지 않아서, 손볼 곳이 적은 김에 이 티켓에 묶었다(11/07 재현 결정).

- 공고 목록 카드(A11) SQL에 `or (v.payload_json->>'is_revision')::boolean`을 더했다.
- 홈·내 신청 카드는 `NoticeQueryRepository.NoticeVersion`을 읽는다. 레코드에 `revision` 칸과 `corrected()`(= `versionNo > 1 || revision`)를 더했다. 테스트가 쓰는 기존 12칸 생성자는 남겨 정정 여부를 거짓으로 둔다.
- 판정 근거의 정정 여부(`JdbcNoticeTrackQueryRepository.findVersionDates`)는 「이전 버전이 있어 공고일이 바뀌었을 수 있는지」라 `version_no > 1` 그대로다.
- 목록의 분석 중 배지는 `corrected`를 따라, 버전 1 정정 글이 처리 중이면 `UPDATING`(정정 반영 중)으로 보인다.

### 정정 여부 기록 (D4)

원공고를 못 찾은 강한 정정 글과 약한 표시 글은 버전 1 새 공고로 저장하되 `is_revision = true`, `revision_reason` = 제목을 남긴다(`notice_version.payload_json`). `NoticeSource.is_revision`이 없으면 지금처럼 `version_no > 1`이라, 원공고·묶인 정정 글은 그대로다. LH(-367)의 묶지 못한 `[정정공고]` 글도 이제 정정 여부가 남는다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `cd ai && uv run ruff check .` | 통과 |
| `cd ai && uv run ruff format --check .` | 통과 |
| `cd ai && uv run python -m compileall -q src` | 통과 |
| `cd ai && uv run pytest` | 1630 passed, 46 skipped |
| `TEST_DATABASE_URL=…(로컬 postgres:18.6) uv run pytest -m db` | 46 passed |
| `cd backend && ./gradlew test` | BUILD SUCCESSFUL, 1131 tests, 실패·오류 0(새 시험 `firstVersionMarkedAsRevisionIsCorrected` 두 곳 포함) |
| `cd backend && ./gradlew checkstyleMain checkstyleTest` | 통과(경고 0) |

시험으로 본 것:
- 제목 종류: 조사한 SH 제목 11건(강한 정정 8·약한 표시 1·`[변경]`·`[취소]`)과 표시가 아닌 3건(`수정구`·`여수수정`·`수정계약`·괄호 든 일반 제목)
- 같은 공고: 원공고가 남은 실제 두 쌍(`[수정] … 공공원룸…(26. 1.30.)`↔원공고, `(수정) … 건설형원룸…(26. 8. 5.)`↔원공고), `[재정정_…]…입주자모집정정공고`, `: 신청기간 연장`, 끝 `(수정)`과 날짜 표기 차이
- 묶으면 안 됨: 차수가 다름(장기미임대 1차·2차), 같은 이름에 공고일이 다름, 동네 이름이 다름
- 배치: SH 모양 정정 글 → 원공고 버전 2, 공고일이 다르면 새 공고 + 정정 여부, `주택정보 추가` → 원공고가 있어도 새 공고 + 정정 여부, 원공고는 정정 여부 없음, LH 묶지 못한 정정 글 → 정정 여부
- 실제 DB: 묶인 버전 2는 `is_revision` 참, 원공고 버전 1은 거짓, 원공고 없는 정정 글은 버전 1이지만 `is_revision` 참·`revision_reason` = 제목
- BE: 버전 1 공고는 `corrected` 거짓이고, `payload_json`에 `is_revision: true`를 넣으면 목록 카드 `corrected`가 참. `NoticeVersion.corrected()`는 버전 2 이상·정정 표시일 때 참

- 실제 사이트는 부르지 않았다. 307 때 받은 목록 기록의 제목만 썼다.
- 최신 기준 브랜치 반영 여부: `origin/develop` ebf78aa(367 머지)에서 땄고, 커밋 전 확인 때도 develop에 새 커밋이 없었다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 develop 머지
- SH는 원공고를 지우는 일이 많아(2년치에서 정정 글 13건 중 원공고가 남은 것 3건) 묶이는 건은 적다. 대부분은 정정 여부를 남긴 새 공고로, 화면에는 「정정」이 붙지만 이전 내용과의 비교(정정 요약)는 없다.
- 제목 공고일로 맞추므로, SH가 정정하면서 제목 공고일까지 바꾸면 묶지 못하고 새 공고가 된다(잘못 묶이지는 않는 쪽).
- 끝 `… 추가` 규칙은 제목이 `추가`로 끝나는 다른 글(예: 「입주자 추가」)도 약한 표시로 본다. 묶지 않고 표시만 하므로 영향은 정정 여부 기록뿐이다.
- 배포 뒤 첫 배치의 `linked_corrections`·`unlinked_corrections`·`skipped_superseded`로 실제 건수를 본다.
