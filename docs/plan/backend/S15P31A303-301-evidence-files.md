# S15P31A303-301 — 원본 공고·첨부·근거 조회 API (A7·A8·A9·A10)

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-301
- 브랜치: `feat/S15P31A303-301-evidence-files` (develop `f03b038`에서 분리)
- 완료 기준:
  - [ ] 첨부 목록(A10)·A9 파일 열기(서명 URL) API
  - [ ] A7·A8 근거 API가 명세 응답 모양으로 동작
  - [ ] 이전 버전 기준 표시
  - [ ] 테스트 작성·통과, 02-4 '원문 보기'가 해당 공고 PDF로 열림

티켓 본문은 11/02 이름 변경 전이다. 지금 명세를 따른다: A7 `/api/me/assessments/{assessmentId}/evidences`, `ASSESSMENT_RECORD_NOT_FOUND`, 첨부 목록 = A10 `GET /api/notices/{noticeId}/files`, `document.categoryLabel`(`label` 대신).

### 명세 재점검 (Drive 「FE-BE API 명세서(11/02)」, 노션 최종 수정 11/02 16:23)

- A7·A8·A9·A10 모양은 저장소 명세와 같다.
- A9 응답 JSON은 노션·저장소 모두 「기존 NTC-API-07 확인 뒤 정리(검토 필요)」로 비어 있다 → 열린 질문 2.
- A8 `subjectType`은 `TRACK`·`SELECTION_METHOD`뿐이다. A17 추가 확인에 「`RENT_CONDITION`·`CONVERSION_RULE`을 더할지(BE+FE)」가 열려 있다 → 열린 질문 4.

## 왜 필요한가

FE 근거 시트·원문 뷰어·공고 정보 탭 첨부 목록이 목 데이터다. 조건·순위·신청 구분·선정 방식의 근거 조항(어느 문서 몇 쪽, 좌표)과 파일을 열 서명 URL을 내린다. 판정 API는 부르지 않는다.

## 데이터

| 무엇 | 출처 |
| --- | --- |
| 조항 | `source_evidence`(`source_clause_id`, `source_text`, `locator_json`, `payload_json.section_path`, 문서) |
| 문서 | `notice_document`(`source_document_id` = `fileId` = `DOC-{내용 해시 앞 16자}`, `document_kind`, `file_format`, `s3_key`, `source_url`, `payload_json.source_label`·`source_category_label`) |
| A7 근거 id | 판정 기록 응답의 그 신청 구분: `CONDITION`·`POST_APPLY_CONDITION` → `conditions[rule_id].evidence_clause_ids`, `RANK` → `rank.evidence_clause_ids`, `POINTS_ITEM` → `points.items[rule_id].evidence_clause_ids` |
| A8 근거 id | `TRACK` → `evidence_link`(`owner_kind = apply_track`, 그 `trackId`), `SELECTION_METHOD` → 차수 보조 객체 `selection_method.evidence_clause_ids` |
| 파일 | S3 버킷 `oinkoink-dev-notice-files`. backend 키는 서버 `backend.env`에 이미 있고 `raw/`·`converted/` 읽기만 된다(infra/s3/README) |

## 설계

### A10 `GET /api/notices/{noticeId}/files`

- 현재 공고 버전의 `notice_document`를 적재 순서(기관 첨부 순서)대로. `fileName` = `source_label`, `categoryLabel` = `source_category_label`(없으면 `null`)
- `openAction`: 파일을 받았고(`s3_key` 있음) PDF → `PDF_VIEWER`, 받았고 PDF 아님 → `DOWNLOAD`, 안 받음 → `EXTERNAL_LINK`
- `originalFile`: HWP→PDF 변환이 아직 없어 늘 `null`(명세 A10 「변환은 다음에」)

### A9 `GET /api/files/{fileId}/access`

- 그 `fileId`의 문서 행(같은 id면 같은 파일이라 가장 최근 버전 행)을 찾아 `s3_key`로 서명 URL(GET, 만료 5분)을 만든다
- 열 수 없는 경우(파일을 안 받음·서명 설정 없음)는 `available: false` + 기관 원문 `sourceUrl`
- 열람 암호 PDF는 지금 데이터에 표시가 없어 구별하지 못한다(결과 문서에 남김)

### A7 `GET /api/me/assessments/{assessmentId}/evidences?subjectType=&subjectId=`

- `assessmentId`로 본인 기록·신청 구분을 찾는다(-251 `AssessmentRecordLookup`, 없으면 404 `ASSESSMENT_RECORD_NOT_FOUND`)
- 근거 id → 그 기록의 공고 버전 `source_evidence`. `isPreviousNotice` = 기록의 공고 버전이 현재 버전이 아님, `noticeDate` = 그 버전 공고일
- 판정 기록·근거 id는 판정 모듈 것이고 조항·문서 읽기는 공고 모듈 것이라, 근거 id 고르기는 judgment, 조항·파일 조립은 notice 공개 계약(`NoticeEvidenceQuery` 등)으로 나눈다

### A8 `GET /api/notices/{noticeId}/evidences?subjectType=&subjectId=`

- 항상 현재 버전, `isPreviousNotice: false`. 판정 기록이 없어도 열린다

### 공통 `items[]`

| 칸 | 출처 |
| --- | --- |
| `evidenceId` | 조항 `source_clause_id` |
| `role` | 열린 질문 3 |
| `document` | `{fileId, categoryLabel, fileName, kind, format}` |
| `pageLabel` | `printed_page`, 없으면 `page_index + 1`, 쪽이 없으면 `null`(-352) |
| `sectionLabel` | `section_path`의 마지막 항목. 없으면 `null` |
| `quote` | `source_text` 그대로 |
| `location` | `locator_kind`: `PDF_BLOCK` + `bbox` → `COORDS`(`highlights: [bbox]`), `PDF_BLOCK` 좌표 없음 → `PAGE`, `PDF_TABLE_ROW` → `TABLE_ROW`(`tableIndex`·`rowIndex`·`box`·`boxSource`), `SHEET_ROW` → `SHEET_ROW`(`sheetName`·`rowIndex`·`rowText` = 원문) |
| `openAction` | A10과 같은 규칙 |

- 순서는 근거 id 순서. 같은 조항이 여러 번 나오면 한 번만
- 오류: 모르는 `subjectType`·필요한 `subjectId` 없음 → 400 `INVALID_SUBJECT`, 대상(조건·신청 구분 등)이 없음 → 404 `SUBJECT_NOT_FOUND`, 없는 공고 → 404 `NOTICE_NOT_FOUND`

## 할 일 — 파일 단위

- `backend/build.gradle`: AWS SDK v2 `s3`(열린 질문 1)
- `global/config` 또는 `notice/infrastructure/config`: S3 서명 설정(`S3_BUCKET`·`AWS_REGION`, 키는 SDK 기본 읽기). 버킷이 비면 서명하지 않음
- notice 모듈: `NoticeEvidenceQuery`(조항·문서 읽기)·`JdbcNoticeEvidenceQuery`, `NoticeFileService`(A10·A9), `NoticeEvidenceService`(A8·공통 조립), 응답 record, `FileSigner`(S3 서명), API·Controller·Examples·예외
- judgment 모듈: `AssessmentEvidenceService`(A7: 기록에서 근거 id 고르기 → notice 공통 조립), API·Controller
- 테스트: 샘플 픽스처로 A10 열기 방식·이름, A8 신청 구분·선정 방식, A7(A2로 기록 만든 뒤 조건·순위·이전 버전), `location` 종류별·`pageLabel`, 잘못된 대상 400·없는 대상 404, A9 서명 URL(가짜 키·오프라인 서명)·못 여는 파일, 컨트롤러, OpenAPI
- README(notice·judgment·domain), 명세 A7~A10 「BE 구현(-301)」

## 검증 — 단계 → 확인 방법

- `./gradlew build`(`backend/`, Docker Desktop 켬)
- 실제 S3 서명 URL로 열리는지는 개발 서버 키가 있어야 해서 로컬에서는 못 한다. 서명 URL 모양(버킷·키·만료)만 테스트로 본다
- FE 근거 시트·원문 보기 실 API 표시: 로그인 회원이 필요해 못 하면 이유를 적는다

## 하지 않을 것

- HWP→PDF 변환과 `originalFile` 채우기(AI 다음 작업)
- 이전 버전 파일 목록(정정 이력 -246)
- `CONVERSION_RULE` 근거(A18 -314, 열린 질문 4)
- 열람 암호 PDF 구별(데이터 칸 없음)

## 열린 질문

11/03 사용자 확인: 1~5 모두 추천안대로 진행.

1. **S3 서명 URL을 만드는 방법**

   | 선택지 | 내용 | 장단점 |
   | --- | --- | --- |
   | A(추천) | AWS SDK for Java v2 `s3` 모듈(안에 `S3Presigner`)만 더함 | AWS 공식 SDK. 키·리전은 env(`AWS_*`)를 SDK가 바로 읽음(ai의 boto3와 같은 방식). 서명은 네트워크 없이 계산이라 테스트가 쉽다. 의존성 하나가 는다 |
   | B | Spring Cloud AWS(`spring-cloud-aws-starter-s3`) | 스프링 설정으로 자동 구성. 안에서 결국 SDK v2를 쓰고, Spring Boot 버전과 맞는 판을 따로 맞춰야 한다 |
   | C | 서명 없이 기관 원문 주소만 | 의존성 없음. 앱 안 PDF 뷰어·근거 좌표 표시를 못 한다(명세 A9 목적과 다름) |

2. **A9 응답 모양**(명세가 비어 있어 정해야 함, 정하면 명세 A9에 적음)

   ```json
   {
     "fileId": "DOC-b40127b8ea0f0d07",
     "openAction": "PDF_VIEWER",
     "available": true,
     "url": "https://oinkoink-dev-notice-files.s3.ap-northeast-2.amazonaws.com/raw/...?X-Amz-...",
     "expiresAt": "2026-11-03T10:05:00+09:00",
     "unavailableReason": null,
     "sourceUrl": "https://apply.lh.or.kr/..."
   }
   ```

   - 만료 5분(infra/s3 README 「몇 분짜리」, -157 확인 때 쓴 300초. 처음 10분으로 적었다가 11/03 사용자 요청으로 -157에 맞춤). `unavailableReason`: `NOT_COLLECTED`(파일을 안 받음)·`SIGNING_UNAVAILABLE`(서명 설정 없음). 못 열면 `url`·`expiresAt`은 `null`
   - 추천: 위 모양. FE는 `available: false`면 「앱에서 열 수 없는 파일이에요」 + `sourceUrl`

3. **근거 `role`(BODY·ANNEX·FOOTNOTE)**: 추출 조항에 이 칸이 없어요.

   | 선택지 | 내용 |
   | --- | --- |
   | A(추천) | 문서 종류가 `APPENDIX`(별표)면 `ANNEX`, 그 밖은 `BODY`. `FOOTNOTE`는 구별할 데이터가 없어 쓰지 않음(명세에 적음) |
   | B | 원문이 `※`로 시작하면 `FOOTNOTE`도 추정 | 추출 규칙상 `※` 줄은 앞 항목에 붙어 따로 조항이 되지 않아 거의 맞지 않는다 |

4. **A8에 `RENT_CONDITION` 근거를 더할지**(A17 「공고문 근거 · 8쪽」): 추천은 더하기(`subjectId` = `rentConditionId`, `evidence_link`의 `rent_condition`). A17이 이미 `evidenceCount`를 내리고 있어 바로 쓸 수 있어요. `CONVERSION_RULE`은 A18(-314)과 함께. 명세 A8 표와 FE 타입에 값이 하나 는다.
5. **MR 나누기**: A10·A9(파일) / A7·A8(근거)로 커밋을 나누고 MR은 하나(추천). 둘이 `location`·`document` 조립을 같이 써요. (커밋 때 API·컨트롤러 파일 하나에 A8~A10이 같이 있어 「S3 서명 설정 / A7~A10 API / 문서」 셋으로 나눴다.)
