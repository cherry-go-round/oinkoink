# S15P31A303-614 — 서류 발급 기준 상세(B21)에 양식 파일 formFile 추가

## 1. 머리말

- 티켓: [S15P31A303-614](https://ssafy.atlassian.net/browse/S15P31A303-614)
- 브랜치: `feat/S15P31A303-614-form-file`
- 계획서: [S15P31A303-614-form-file.md](../../plan/backend/S15P31A303-614-form-file.md)
- 한 줄 요약: B21이 추출한 양식 위치(`payload_json.form_ref`)를 읽어 A10 첨부 한 줄 모양의 `formFile`로 내린다. 연결이 없거나 기록의 공고 버전에 없는 문서면 `null`이다

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `preparation/application/DocumentListQueryRepository` | `Requirement`에 `formRef` 추가, `FormRef(documentId, pageFrom)` record |
| `preparation/infrastructure/JdbcDocumentListQueryRepository` | 요건 조회가 `form_ref.document_id`·`page_from`을 읽음 |
| `notice/application/NoticeFileService` | `findFile(noticeVersionId, fileId)` 추가. A10 줄 만들기를 `toFileItem`으로 빼서 `getFiles`와 같이 씀 |
| `preparation/application/DocumentListService` | `getDocument`가 `formFile`을 채움. `NoticeFileService` 주입 |
| `preparation/application/dto/response/DocumentDetailResponse` | 마지막 칸 `formFile`, 중첩 record `FormFile` |
| `preparation/presentation/api/DocumentListApi`·`DocumentListExamples` | B21 설명·예시에 `formFile` |
| `docs/api/notice-analysis-api.md` | B21 응답 예시·필드 표, 변경 이력 「11/09 서류 양식 파일 (-614)」 |
| 테스트 | `document-list-fixture.sql`에 `form_ref` 3건, 통합 테스트 3개, 컨트롤러 테스트 JSON 확인 |

AI·DB 스키마는 바꾸지 않았다. `form_ref`는 -286부터 칸으로 빼지 않은 필드라 `payload_json`에 그대로 저장되고 있었다.

## 3. 코드

- **A10 규칙을 한 곳에 둔다.** `openAction`·`originalFile`·보기용 형식을 `NoticeFileService.toFileItem` 하나에서 만든다. A10 목록과 B21 양식이 같은 문서에 대해 같은 값을 내도록 했다. 통합 테스트가 두 결과를 그대로 비교한다
- **공고 버전 안에서만 찾는다.** `findFile`은 `findFiles(noticeVersionId)`에서 id가 같은 줄을 고른다. A9의 `findFile(fileId)`는 버전과 상관없이 가장 최근 행을 써서, 다른 공고의 파일을 열 수 있다. 문서 수가 공고마다 수 개라 목록을 읽고 거르는 비용은 작다
- **`FormFile`은 평평한 record다.** FE가 A10 줄과 같은 칸 이름을 바로 쓰도록 했다. `@JsonUnwrapped`는 OpenAPI 스키마 표현이 불확실해 쓰지 않았다. `FormFile.of(FileItem, pageFrom)` 하나에서만 만든다
- **`formRef`는 문서 id가 있을 때만 만든다.** `FormRef.documentId`를 null이 아닌 값으로 두어, 서비스는 `formRef == null` 하나로 「연결 없음」을 판단한다
- 가독성: B21 생성자 인자가 15개에서 16개로 늘었지만 양식 정보는 `FormFile` 하나로 묶었다. 생성부(`getDocument`)는 `findFormFile` 이름으로 의도를 드러낸다. 남은 한계: `DocumentDetailResponse`의 문자열 인자가 많은 구조는 이번 범위에서 바꾸지 않았다

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew build` (backend) | 성공. checkstyle·NullAway 컴파일·테스트 133개 클래스 모두 실패 0 |
| `DocumentListIntegrationTest` | 18개 통과. 새로 넣은 3개: 공고문 PDF 안 양식이 A10 줄 + `pageFrom: 12`와 같음, 별도 첨부 양식은 `pageFrom: null`, 연결 없음·다른 공고 버전의 문서는 `formFile: null` |
| `DocumentListControllerTest` | 5개 통과. `formFile.fileId`·`openAction`·`pageFrom`이 JSON으로 나감 |
| 기존 B20 테스트 | 같은 쿼리를 쓰지만 응답은 그대로이며 모두 통과 |

- 생략·실행 불가 항목과 이유: 실제 개발 DB의 공고로 확인하지 않았다. 그 공고들에 `form_ref`가 있는지는 DB를 직접 조회해야 한다
- 최신 기준 브랜치 반영 여부: 작업 직전에 `origin/develop`에서 분리했다. 검증 뒤 `git fetch` 결과 새 커밋 0건

## 5. 남은 것·위험

- 미충족 완료 기준: 없음
- 남은 작업·위험:
  - -286 이전에 추출한 공고는 재추출하기 전까지 `formFile`이 `null`이다. 재추출은 AI 운영 쪽 일이다
  - 추출은 확실할 때만 양식을 연결한다. 양식을 내는 서류도 `null`일 수 있다. FE는 버튼을 숨기면 된다
  - HWP·HWPX를 보기용 PDF로 바꾼 공고문에서 `pageFrom`이 바뀐 PDF의 쪽과 맞는지는 확인하지 않았다
- 전달 상태: 미커밋·미push·MR 없음. 커밋·push·MR 각각 승인이 필요하다
