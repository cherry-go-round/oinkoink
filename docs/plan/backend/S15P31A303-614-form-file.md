# S15P31A303-614 — 서류 발급 기준 상세(B21)에 양식 파일 formFile 추가

## 티켓·완료 기준

- 티켓: [S15P31A303-614](https://ssafy.atlassian.net/browse/S15P31A303-614)
- 브랜치: `feat/S15P31A303-614-form-file`
- 완료 기준:
  - [ ] B21 응답에 `formFile`을 더한다. 연결된 양식이 없으면 `null`
  - [ ] `formFile`은 A10 `files[]` 한 줄과 같은 필드에 `pageFrom`을 더한다. 공고문 안 양식이면 1부터 센 시작 쪽, 별도 첨부면 `null`
  - [ ] FE-BE API 명세 B21 섹션 반영
  - [ ] 테스트 작성·통과

## 왜 필요한가

FE가 서류 상세 화면(10-1)의 「준비 완료로 표시」 왼쪽에 「양식 받기」 버튼을 둔다. 연결된 양식이 있을 때만 버튼을 보인다. 버튼은 A9로 서명 주소를 받아 파일을 연다.

AI는 -286에서 `doc_requirement.form_ref`(`document_id`·`page_from`·`page_to`)를 추출한다. 저장할 때 칸으로 빼지 않은 필드라 `document_requirement.payload_json.form_ref`에 그대로 들어간다(`ai/src/oinkoink_ai/store/rows.py`의 `build_object_row`). BE B21만 이 값을 읽지 않는다. AI·DB는 바꿀 것이 없다.

## 할 일 — 파일 단위

- `backend/.../preparation/infrastructure/JdbcDocumentListQueryRepository.java`: 요건 조회에 `payload_json#>>'{form_ref,document_id}'`와 `(payload_json#>>'{form_ref,page_from}')::int`를 더한다. B20도 같은 쿼리를 쓰지만 응답에는 싣지 않는다
- `backend/.../preparation/application/DocumentListQueryRepository.java`: `Requirement`에 `@Nullable FormRef formRef`를 더한다. `FormRef(String documentId, @Nullable Integer pageFrom)`. 문서 id가 없으면 `formRef`는 `null`
- `backend/.../notice/application/NoticeFileService.java`: 공고 버전 하나의 문서 하나를 A10 한 줄(`FileItem`)로 돌려주는 public 메서드를 더한다. 이름은 네이밍 문서를 보고 정한다(예: `findFile(long noticeVersionId, String fileId)` → `Optional<FileItem>`). `getFiles`의 줄 만들기를 private 메서드로 빼서 같이 쓴다. `openAction`·`originalFile` 규칙을 한 곳에 둔다
- `backend/.../preparation/application/DocumentListService.java`: `getDocument`에서 `formRef`가 있으면 위 메서드로 **기록이 가리키는 공고 버전**의 문서를 찾는다. 찾으면 `formFile`을 만들고, 못 찾으면 `null`. `NoticeFileService`를 주입받는다(`preparation` → `notice`는 의존 순서에 맞음)
- `backend/.../preparation/application/dto/response/DocumentDetailResponse.java`: 마지막에 `@Nullable FormFile formFile`을 더한다. `FormFile`은 중첩 record로 `fileId`·`kind`·`format`·`categoryLabel`·`fileName`·`openAction`·`sourceUrl`·`originalFile`·`pageFrom`이다. `originalFile`은 A10의 `NoticeFilesResponse.OriginalFile`을 그대로 쓴다
- `backend/.../preparation/presentation/api/DocumentListExamples.java`·`DocumentListApi.java`: B21 응답 예시와 설명에 `formFile`을 더한다
- `backend/src/test/resources/preparation/document-list-fixture.sql`: 요건 몇 개의 `payload_json`에 `form_ref`를 넣는다. 공고문 PDF 안 양식(`page_from` 있음), 별도 첨부 양식(`page_from` 없음), 다른 공고 버전의 문서를 가리키는 경우를 둔다
- `backend/src/test/java/.../preparation/DocumentListIntegrationTest.java`: 아래 검증의 경우를 더한다
- `backend/src/test/java/.../preparation/DocumentListControllerTest.java`: 바뀐 생성자를 맞추고, JSON에 `formFile`이 나가는지(있을 때·`null`일 때) 확인한다
- `docs/api/notice-analysis-api.md`: B21 응답 예시·필드 표에 `formFile`을 더하고, 변경 이력에 한 줄 남긴다

## 검증 — 단계 → 확인 방법

- 공고문 PDF 안 양식 → `formFile.fileId`가 그 문서 id, `openAction: PDF_VIEWER`, `pageFrom`이 저장 값 그대로(1부터)
- 별도 첨부 양식 → `pageFrom: null`. HWPX를 PDF로 바꾼 문서면 `originalFile`이 A10과 같다
- `form_ref` 없음 → `formFile: null`
- `form_ref`가 기록의 공고 버전에 없는 문서를 가리킴 → `formFile: null`(다른 버전 파일을 열지 않는다)
- A10과 같은 모양 → 같은 문서에 대해 A10 `files[]` 줄과 `formFile`의 공통 필드가 같다
- B20 응답은 바뀌지 않는다 → 기존 B20 테스트 통과
- 전체 → `./gradlew build`(checkstyle·NullAway 컴파일·테스트)

## 하지 않을 것

- AI 추출·저장 코드, DB 스키마 변경. 이미 `payload_json`에 있다
- `page_to` 내리기. FE 요청에 없다
- 11/02(-286) 전에 추출한 공고의 재추출. 재추출하기 전에는 그 공고들의 `formFile`이 `null`이다. 재추출은 AI 운영 쪽 일이다
- B20 목록에 양식 표시 더하기
- 양식이 여러 개인 서류. AI의 `form_ref`는 하나뿐이고, 애매하면 비워 둔다

## 열린 질문

- 없음. 기록의 공고 버전 안에서만 문서를 찾기로 했다. 다르게 하려면 구현 전에 알려 주세요
