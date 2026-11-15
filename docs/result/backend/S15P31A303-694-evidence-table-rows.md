# S15P31A303-694 — 근거 시트에서 표 전체와 그 표의 행이 함께 나오지 않게

## 1. 머리말

- 티켓: [S15P31A303-694](https://ssafy.atlassian.net/browse/S15P31A303-694)
- 브랜치: `fix/S15P31A303-694-evidence-table-rows`
- 계획서: [S15P31A303-694-evidence-table-rows.md](../../plan/backend/S15P31A303-694-evidence-table-rows.md)
- 한 줄 요약: 근거 응답(A8)에서 같은 표의 표 조항과 행 조항이 함께 걸리면 표마다 하나로 고른다. 표+일부 행이면 그 행만, 표+모든 행이면 표만, 모든 행만이면 표 하나다. 저장된 근거와 응답 모양은 그대로이고 재추출은 없다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `backend/…/notice/document/application/EvidenceTableRows.java`(새) | 표·행 고르기 규칙(순수 함수). `findTableClauseIds`, `findDisplayClauseIds` |
| `…/application/NoticeEvidenceQueryRepository.java` | `countTableRows`(표 조항 id → 그 공고 버전의 행 조항 수) |
| `…/infrastructure/JdbcNoticeEvidenceQueryRepository.java` | 위 조회 구현 |
| `…/application/NoticeEvidenceService.java` | `createItems`가 조항을 읽기 전에 id를 고른다. 뒤의 -464 거르기는 그대로 |
| `docs/api/notice-analysis-api.md` | A8 `items` 거르기 설명에 이 규칙 한 줄 |
| 시험 | `EvidenceTableRowsTest`(새, 7개), `JdbcNoticeEvidenceQueryRepositoryTest`(행 수 세기), `NoticeEvidenceLocationTest`(서비스에서 표+일부 행 → 행만) |

## 3. 코드

- **id 단계에서 고른다**
  - 「모든 행만 → 표 하나」는 근거에 없던 표 조항을 읽어야 한다. 그래서 조항을 읽기 전에 id 목록을 바꾼다.
  - 표로 바꿀 때는 그 표의 첫 행 자리에 둔다. 순서는 -464가 문서·쪽 순서로 다시 맞춘다.
- **「모든 행」 판단**
  - 행 조항 id는 `표 id-r번호`다. 같은 공고 버전에서 이 모양의 조항 수를 표마다 센다.
    - 정규식 `-r[0-9]+$`로 표 id를 얻어 `in (:tableIds)`로 고른다.
    - 같은 id가 두 번 있어도 한 번만 센다(`count(distinct …)`).
  - 근거로 걸린 행 수가 이 수 이상이면 모든 행이다.
- **행 수를 모르면 그대로 둔다**: 조회에 그 표가 없으면 표와 행을 모두 남긴다. 잘못 빼는 것보다 둘 다 보이는 편이 안전하다.
- **엑셀 행(`SHEET_ROW`)**: id 모양이 달라 걸리지 않는다.
- **가독성**
  - 규칙은 클래스 하나에 두고 서비스에는 세 줄만 더했다.
  - 반복문 안에서 두 판단을 주석 달린 변수로 이름 붙였다. 하나는 「일부 행만 걸린 표」이고, 다른 하나는 「모든 행이 걸린 표의 행 → 표」다.
  - 남은 한계: 쪽이 넘어가며 갈린 표는 행 id가 이어 붙은 표 조항 기준이다. 표 조항이 둘로 나뉘면 각각 따로 센다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `backend/`에서 `./gradlew build`(JDK 21 런처, checkstyle·컴파일·NullAway·test, Testcontainers PostgreSQL) | 통과. 테스트 1,716개 |
| 새 시험만 따로(`EvidenceTableRowsTest` 7, `JdbcNoticeEvidenceQueryRepositoryTest` 2, `NoticeEvidenceLocationTest` 2) | 모두 통과 |
| 서버 데이터 확인(11/15, 읽기 전용) | 평가용 LH 공고 등에서 표 하나와 그 표의 행 하나가 같은 규칙에 함께 걸린 경우가 있다(예: `C-b6359f67-0027` 5행 중 1행) |

- 생략·실행 불가 항목과 이유: 화면 확인은 머지·배포 뒤에 한다(근거 시트, 로그인 필요).
- 최신 기준 브랜치 반영 여부: `origin/develop` `02be1c39`에서 땄다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 「리뷰와 develop Merge」
  - 화면 확인(배포 뒤)
- 남은 작업
  - BE 공용 코드라 MR 전에 석호님 확인
  - 표만 걸린 근거 점검과 근거 전체 점검은 S15P31A303-817에서 한다
- 위험
  - 근거 응답마다 조회가 하나 늘어난다. 행 id가 있을 때만 부르고 공고 버전 안에서 센다.
