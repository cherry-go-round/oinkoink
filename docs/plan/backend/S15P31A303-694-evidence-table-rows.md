# S15P31A303-694 — 근거 시트에서 표 전체와 그 표의 행이 함께 나오지 않게

## 티켓·완료 기준

- 티켓: [S15P31A303-694](https://ssafy.atlassian.net/browse/S15P31A303-694)
- 브랜치: `fix/S15P31A303-694-evidence-table-rows`
- 완료 기준(11/15 범위를 1번으로 줄임. 표만 걸린 근거 점검과 근거 전체 점검은 S15P31A303-817로 옮김):
  - [ ] 근거 시트에 같은 표의 표 전체와 행이 함께 나오지 않는다
  - [ ] 표의 모든 행이 근거면 표 전체 하나로, 일부면 그 행만 나온다
  - [ ] BE 테스트·빌드, 리뷰와 develop Merge

## 왜 필요한가

- 표는 표 블록 조항(`C-…-0031`)과 행 조항(`C-…-0031-r001`)으로 저장된다. 한 근거 대상에 둘이 함께 이어지면, 근거 시트에 표 전체가 나온 뒤 같은 표의 행이 또 나온다(QA 피드백).
- 지금 BE 거르기(`EvidenceClauseFilter`, -464)는 「다른 근거에 통째로 들어 있는 조항」만 뺀다. 그런데 행 조항 글은 「단지명: … | 주택형: …」 모양이라 표 글에 포함되지 않아 빠지지 않는다.
- 11/15 서버에서 다시 확인했다(읽기 전용). 평가용 공고에도 표 하나와 그 표의 행 하나가 같은 규칙에 걸린 경우가 있다(예: `C-b6359f67-0027` 표 5행 중 1행).
- 11/11 집계: 표+일부 행 176(21공고), 표+모든 행 73(17), 모든 행만 476(33).

## 핵심 결정

| 항목 | 정한 것 | 근거 |
| --- | --- | --- |
| 규칙 | 표 하나(같은 표 id)마다 다음처럼 바꾼다. 표+일부 행 → 그 행만. 표+모든 행 → 표만. 모든 행만(표 없음) → 표 하나. 일부 행만 → 그대로 | 티켓 원문. 「행은 그 기준에 맞는 것만, 표 전체가 해당되면 표 전체」 |
| 「모든 행」 판단 | 같은 공고 버전에서 `표 id-r번호` 조항 수를 센다(새 조회 하나) | 근거로 걸린 조항만 읽으면 표의 전체 행 수를 모른다 |
| 자리 | `NoticeEvidenceService.createItems`에서 조항을 읽기 전에 조항 id 목록을 바꾼다. 규칙은 순수 함수(새 클래스 `EvidenceTableRows`)로 두고, 뒤의 -464 거르기는 그대로 돈다 | 「모든 행만 → 표」는 근거에 없던 표 조항을 읽어야 해서 id 단계에서 바꾸는 편이 단순하다 |
| 놓는 순서 | 표로 바꿀 때는 그 표의 첫 행 자리에 둔다 | 문서·쪽 순서 정렬(-464)이 뒤에서 다시 한다 |
| 저장된 근거 | 바꾸지 않는다. 응답만 바뀐다. 재추출 없음 | 티켓 1번 「재추출 없이 바로 적용」 |
| 엑셀 행(`SHEET_ROW`) | 대상이 아니다(id 모양이 다르다) | -464와 같다 |

## 할 일 — 파일 단위

- `backend/…/notice/document/application/EvidenceTableRows.java`(새 파일): `selectClauseIds(List<String> clauseIds, Map<String, Integer> tableRowCounts)` → 바꾼 id 목록. 행 id에서 표 id를 얻는 것도 여기 둔다.
- `backend/…/notice/document/application/NoticeEvidenceQueryRepository.java`, `infrastructure/JdbcNoticeEvidenceQueryRepository.java`: `countTableRows(long noticeVersionId, Collection<String> tableClauseIds)` → 표 id별 행 조항 수.
- `backend/…/notice/document/application/NoticeEvidenceService.java`: `createItems`에서 위 두 가지를 거쳐 `findClauses`를 부른다.
- 시험
  - `EvidenceTableRowsTest`(새 파일): 네 경우와 표가 둘인 경우, 행 id가 아닌 조항
  - `JdbcNoticeEvidenceQueryRepositoryTest`: 행 수 세기
  - `NoticeEvidenceServiceTest`: 표+일부 행 근거가 행만 내는지
- `docs/api/notice-analysis-api.md`: A8 `items` 거르기(-464) 설명에 이 규칙을 한 줄 더한다. 응답 모양은 그대로다.
- 결과 문서 `docs/result/backend/S15P31A303-694-evidence-table-rows.md`

## 검증 — 단계 → 확인 방법

- BE 시험·빌드 → `backend/`에서 `./gradlew build`(checkstyle·test, Testcontainers PostgreSQL)
- 배포 뒤 화면 → 평가용 공고 등에서 표+행 근거를 연 근거 시트에 표와 행이 함께 나오지 않는지 본다(로그인은 재현님)

## 하지 않을 것

- 표만 걸린 근거를 행으로 고르게 하는 추출 변경·재추출, 근거 전체 점검(S15P31A303-817)
- 근거 핵심·참고 구분(S15P31A303-489)
- FE 근거 시트 바꾸기(응답 모양이 같다)

## 열린 질문

- BE 공용 코드라 MR 전에 석호님 확인을 받는다. 바뀌는 것은 근거 응답에서 고르는 조항뿐이다.
