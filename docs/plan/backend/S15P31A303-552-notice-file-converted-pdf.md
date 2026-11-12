# S15P31A303-552 — A14 공고문 id가 PDF로 바꾼 HWP 공고문을 찾지 못하는 것 고치기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-552
- 브랜치: `fix/S15P31A303-552-notice-file-converted-pdf`
- 완료 기준:
  - [ ] 원래 PDF 공고문이 없으면 보기용 PDF가 있는 HWP·HWPX 공고문 id를 돌려준다. 원래 PDF가 있으면 지금처럼 그것이 먼저다
  - [ ] 변환에 실패한 HWP(보기용 PDF 없음)만 있으면 지금처럼 null이다
  - [ ] 저장소 테스트, ./gradlew test·checkstyle 통과
  - [ ] API 명세 A14 설명을 확인하고, 바뀌면 이력을 남긴다
  - [ ] 결과 문서, 리뷰와 develop Merge

## 왜 필요한가

`JdbcNoticeQueryRepository.findNoticeFileId`(A14 `noticeFileId`)는 `file_format = 'PDF'`인 공고문만 찾는다. 523에서 HWP·HWPX 공고문을 보기용 PDF로 바꿔 `payload_json.converted_s3_key`에 남겼다. A9·A10은 이 키를 읽게 고쳤는데, A14 조회는 빠졌다. 그래서 공고문이 HWP뿐인 공고는 `noticeFileId`가 null이 되고 「공고 원문 보기」가 기관 사이트 링크(`applyUrl`)로 빠진다.

## 할 일 — 파일 단위

- `backend/.../notice/infrastructure/JdbcNoticeQueryRepository.java` `findNoticeFileId`
  - 후보: 공고문(`document_kind = 'NOTICE'`)이고 파일을 받은(`s3_key is not null`) 문서 중에서 고른다.
    - 원래 PDF, 또는
    - HWP·HWPX이면서 `payload_json->>'converted_s3_key'`가 비어 있지 않은 것
  - 순서: 원래 PDF 먼저, 그다음 `document_id` 순. A10이 보기용 PDF를 `PDF_VIEWER`로 여는 규칙(-523)과 같다.
- `backend/src/test/.../notice/infrastructure/JdbcNoticeQueryRepositoryTest.java`(새 파일)
  - `sample-notices.sql`을 적재하고, 한 공고 버전의 공고문 행을 테스트 안에서 바꿔 3가지를 본다(트랜잭션이라 되돌린다).
    1. 원래 PDF와 바꾼 HWP가 같이 있으면 PDF
    2. 원래 PDF가 없고 바꾼 HWPX만 있으면 그 HWPX id
    3. 바꾸지 못한 HWP만 있으면 빈 값
- `docs/api/notice-analysis-api.md`
  - A14 `noticeFileId` 설명을 「PDF이거나 보기용 PDF가 있는 공고문」으로 고친다.
  - 변경 이력 「11/08 HWP·HWPX 보기용 PDF (-523)」 뒤에 -552 한 줄을 남긴다.
- 결과 문서 `docs/result/backend/S15P31A303-552-notice-file-converted-pdf.md`

## 검증 — 단계 → 확인 방법

- 조회 → `./gradlew test --tests '*JdbcNoticeQueryRepositoryTest'`(Testcontainers)
- 회귀 → `./gradlew build`(checkstyle·NullAway·전체 테스트). 기존 `NoticeDetailServiceTest`의 `noticeFileId`(원래 PDF) 기대값이 그대로인지 본다.
- JDK 21로 돌린다(`JAVA_HOME=/c/Program Files/Java/jdk-21.0.10`).

## 하지 않을 것

- A9·A10·FE 변경(이미 보기용 PDF를 연다)
- 보기용 PDF 변환 자체(523)·다시 변환
- 공고문이 여러 개일 때 어느 것을 먼저 보일지 바꾸기(지금처럼 `document_id` 순)

## 열린 질문

- 없음
