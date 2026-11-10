# S15P31A303-552 — A14 공고문 id가 PDF로 바꾼 HWP 공고문을 찾지 못하는 것 고치기

## 1. 머리말

- 티켓: [S15P31A303-552](https://ssafy.atlassian.net/browse/S15P31A303-552)
- 브랜치: `fix/S15P31A303-552-notice-file-converted-pdf`
- 계획서: [S15P31A303-552-notice-file-converted-pdf.md](../../plan/backend/S15P31A303-552-notice-file-converted-pdf.md)
- 한 줄 요약: A14 `noticeFileId`가 원래 PDF 공고문이 없을 때 보기용 PDF가 있는 HWP·HWPX 공고문 id를 준다. 원래 PDF가 있으면 그것이 먼저고, 바꾸지 못한 HWP뿐이면 지금처럼 null이다.

## 2. 구조

| 파일 | 내용 |
| --- | --- |
| `backend/.../notice/infrastructure/JdbcNoticeQueryRepository.java` | `findNoticeFileId` 쿼리의 후보와 순서 |
| `backend/.../notice/application/NoticeQueryRepository.java` | `findNoticeFileId` Javadoc을 새 규칙으로 |
| `backend/src/test/.../notice/infrastructure/JdbcNoticeQueryRepositoryTest.java` | 새 저장소 테스트 3개 |
| `docs/api/notice-analysis-api.md` | A14 `noticeFileId` 설명, 변경 이력 「11/10 A14 공고문 id에 보기용 PDF 포함 (-552)」 |
| `docs/plan/backend/…`, `docs/result/backend/…` | 계획서, 이 문서 |

## 3. 코드

```sql
where notice_version_id = :noticeVersionId
    and document_kind = 'NOTICE' and s3_key is not null
    and (file_format = 'PDF'
        or (file_format in ('HWP', 'HWPX')
            and coalesce(payload_json ->> 'converted_s3_key', '') <> ''))
order by case when file_format = 'PDF' then 0 else 1 end, document_id
```

- 후보는 A10이 `PDF_VIEWER`로 여는 공고문과 같다(-523): 원래 PDF, 또는 보기용 PDF 키가 있는 HWP·HWPX. A9는 같은 문서 id에 보기용 PDF를 서명하므로 FE는 바꿀 것이 없다.
- 원래 PDF를 먼저 둔 것은 지금 동작을 지키기 위해서다. 같은 공고에 원래 PDF와 바꾼 HWP가 같이 있으면 문서 id가 앞서도 원래 PDF를 준다.
- `converted_s3_key`가 빈 문자열인 경우도 「없음」으로 본다(`coalesce … <> ''`). A10은 키를 그대로 읽으니, 빈 키로 열리지 않는 문서를 고르지 않으려는 것이다.
- 가독성: 조건이 하나 늘어난 쿼리라 타입·메서드를 새로 만들지 않았다. 순서 규칙(원래 PDF 먼저)은 Javadoc에 적었다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew test --tests '*JdbcNoticeQueryRepositoryTest' --tests '*NoticeDetailServiceTest'` | 3개·6개 통과, 건너뜀 0(Testcontainers) |
| `./gradlew build`(JDK 21, checkstyle·NullAway·전체 테스트) | 성공. 테스트 1411개, 건너뜀·실패 0 |
| 서버 공개 차수 37건의 공고문 형식(읽기 전용) | 37건 모두 원래 PDF 공고문이 있다. 지금 공개 중인 공고 중 이번 수정으로 `noticeFileId`가 바뀌는 것은 없다 |

- `NoticeDetailServiceTest`의 `noticeFileId`(제주 청년매입, 원래 PDF) 기대값은 그대로 통과한다.
- 생략·실행 불가 항목: 없음
- 최신 기준 브랜치 반영: `origin/develop`에서 브랜치를 땄고 빌드 뒤 다시 fetch해 차이가 없음을 확인했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 develop Merge
- 남은 작업·위험
  - 지금 공개 중인 37건은 모두 원래 PDF가 있어 화면 변화가 없다. 공고문을 HWP로만 올리는 공고(SH·GH에 흔함)가 들어오면 그때부터 「공고 원문 보기」가 외부 링크 대신 앱 안 PDF로 열린다.
