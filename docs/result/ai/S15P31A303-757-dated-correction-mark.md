# S15P31A303-757 — [AI] 날짜 붙은 「(yy.mm.dd. 정정)」 표시 때문에 정정공고가 원공고에 붙지 않는 문제 수정

## 1. 머리말

- 티켓: [S15P31A303-757](https://ssafy.atlassian.net/browse/S15P31A303-757)
- 브랜치: `fix/S15P31A303-757-dated-correction-mark`
- 계획서: [S15P31A303-757-dated-correction-mark.md](../../plan/ai/S15P31A303-757-dated-correction-mark.md)
- 한 줄 요약: 맨 앞 괄호의 「('26.10.21. 정정)」을 정정 표시로 떼고 그 날짜를 공고일로 읽지 않는다. 저장된 제목 74건 중 바뀐 것은 창녕영산 #73 하나다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `ai/src/oinkoink_ai/collect/corrections.py` | `_MARK_DATE` 추가. `_read_leading`이 괄호 안 표시 낱말 앞 날짜를 지우고 본다. `read_notice_date`는 맨 앞 표시를 뗀 뒤 첫 날짜를 찾는다 |
| `ai/tests/collect/test_corrections.py` | 테스트 2개 |

## 3. 코드

- **원인**: `_read_leading`은 맨 앞 괄호 안 글자에서 공백·밑줄만 지우고 「취소·재정정·정정·수정·변경」으로 시작하는지 봤다. `('26.10.21. 정정)`은 `'26.10.21.정정`이 되어 표시가 아니었다. 그래서 `normalize_notice_name`이 이 괄호를 공고명에 남겼고, `read_notice_date`는 원 제목의 첫 날짜인 정정일(10/21)을 공고일로 읽었다. #73과 #63은 공고명도 날짜도 달라 `is_same_notice`가 거짓이었다.
- **바꾼 것**
  - `_MARK_DATE`(`^'?(\d{4}|\d{2})[.-]\d{1,2}[.-]\d{1,2}\.?`): 공백을 지운 괄호 안 글자 맨 앞의 날짜. 이것을 지운 뒤 표시 낱말을 본다. 날짜만 있고 표시 낱말이 없는 괄호는 지금처럼 표시가 아니다.
  - `read_notice_date`: 맨 앞 표시(`_read_leading`이 표시로 보는 괄호)를 모두 뗀 뒤 첫 날짜를 찾는다. 맨 앞 표시 안의 날짜는 정정일이기 때문이다.
- **테스트**
  - `test_dated_leading_correction_mark_matches_earlier_correction`: `('26.10.21. 정정)`이 정정(`CORRECTION`)이고, #63·#73 제목의 공고명이 같고, #73 공고일이 10/07이며, `find_original`이 #63을 찾는다.
  - `test_dated_leading_bracket_without_mark_stays`: `(26.10.21. 인천지역본부)`처럼 날짜 뒤가 표시 낱말이 아니면 원공고이고 공고명에 남는다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest tests/collect -q` | 225 passed |
| `uv run pytest -q` | 2506 passed, 57 skipped |
| `uv run ruff check .` | All checks passed(테스트의 긴 줄 1개는 `ruff format`으로 감쌈) |
| `uv run ruff format --check .` | 295 files already formatted |
| `uv run python -m compileall -q src` | 성공 |
| 저장된 제목 74건 전후 비교(일회성 스크립트, 커밋하지 않음) | 아래 |

전후 비교: 개발 서버의 현재 공고 74건 제목(읽기만)을 고치기 전후 코드로 `read_post_kind`·`normalize_notice_name`·`read_notice_date`에 넣고, 정정 글마다 같은 상품의 다른 저장 제목 중 `find_original`이 찾는 짝을 봤다.

| 항목 | 전 | 후 |
| --- | --- | --- |
| 바뀐 제목 | — | **#73 하나.** 공고명 `('26.10.21. 정정) 창녕영산 1BL …` → `창녕영산 1BL …`, 공고일 2026-10-21 → 2026-10-07 |
| 정정 종류 | — | 74건 모두 같음 |
| 원공고 짝 | 없음 | #73 ↔ #63 하나(둘 다 정정 글이라 양쪽에서 서로를 찾는다) |

- 생략·실행 불가 항목과 이유: 없음. 이번 변경은 LLM과 무관해 평가 실행기 대상이 아니다.
- 최신 기준 브랜치 반영 여부: 브랜치를 만들 때 `git pull --ff-only origin develop`으로 최신을 반영했다. MR 직전에 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 다만 아래처럼 #63 정리는 `SUPERSEDED`만으로는 부족하다는 점을 확인했다.
- **이미 저장된 중복(#63·#73) 정리**
  - 지금: #63(`notice_id` 62)과 #73(`notice_id` 72)이 서로 다른 공고 행이고 둘 다 버전 1, 게시 `ACTIVE`다.
  - 목록 쿼리(`backend/.../JdbcNoticeListQueryRepository.java`)는 공고 행마다 현재 버전을 보이고 게시 상태는 `CANCELLED`만 따로 표시한다. 그래서 **#63을 `SUPERSEDED`로 바꿔도 목록에서 빠지지 않는다.**
  - 정상 정정 연결처럼 하려면 #73을 공고 62의 버전 2로 옮겨야 한다. 아래는 그 초안이다. **실행하지 않았고, 실행 전 BE 담당 확인이 필요하다.** `notice`를 FK로 참조하는 표는 `notice_bookmark`·`notice_house_like`·`notice_version`뿐이었지만, FK 없이 공고 id를 쓰는 표(신청 기록 등)는 확인하지 않았다.

    ```sql
    begin;
    -- 공고 72(#73)를 가리키는 찜·좋아요를 공고 62로 옮긴다(겹치면 지운다). 실행 전 행 수 확인
    -- update housing.notice_bookmark set notice_id = 62 where notice_id = 72 ...;
    -- update housing.notice_house_like set notice_id = 62 where notice_id = 72 ...;
    update housing.notice_version
       set notice_id = 62, version_no = 2, previous_version_id = 63
     where notice_version_id = 73;
    update housing.notice_version set post_status = 'SUPERSEDED' where notice_version_id = 63;
    update housing.notice set current_notice_version_id = 73 where notice_id = 62;
    delete from housing.notice where notice_id = 72;
    commit;
    ```

  - 대안: 서비스 발표(11/18) 전까지 그대로 두고, 같은 공고의 다음 정정 글이 오면 이번 수정으로 그 글이 한쪽에 붙는다. 다만 남은 한쪽은 계속 중복으로 보인다.
- 고친 뒤에도 같은 공고의 정정 글이 같은 목록에 둘 다 있으면(#63·#73처럼) 원공고 짝은 저장 순서에 따라 정해진다. 배치는 저장된 공고만 후보로 보므로 문제는 없다.
