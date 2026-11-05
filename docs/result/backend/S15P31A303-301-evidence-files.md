# S15P31A303-301 — 원본 공고·첨부·근거 조회 API (A7·A8·A9·A10)

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-301
- 브랜치: `feat/S15P31A303-301-evidence-files` (develop `f03b038`에서 분리, 커밋 전 `c3f835a`로 올림)
- 계획서: [S15P31A303-301-evidence-files.md](../../plan/backend/S15P31A303-301-evidence-files.md)
- 한 줄 요약: A10 첨부 목록, A9 파일 열기(S3 서명 URL), A8 공고 근거, A7 내 판정 근거를 명세 모양으로 만들었다. 노션에 비어 있던 A9 응답 모양을 정해 명세에 적었고, A8에 `RENT_CONDITION` 근거를 더했다. S3 서명 때문에 AWS SDK v2(`s3`)를 더했다.

## 2. 구조

| 위치 | 내용 |
| --- | --- |
| `backend/build.gradle`, `application.yml`(`oinkoink.files.*`) | AWS SDK v2 BOM 2.55.16 + `s3`. 버킷 `S3_BUCKET`, 리전 `AWS_REGION`, 만료 5분(-157 S3 확인과 같은 300초). 키는 SDK 기본 순서(`AWS_*`) |
| `notice/application/FileUrlSigner`·`infrastructure/S3FileUrlSigner`·`infrastructure/config/NoticeFile{Config,Properties}` | S3 GET 서명. 버킷이 비거나 키를 못 읽으면 「서명할 수 없음」 |
| `notice/application/NoticeEvidenceQuery`·`infrastructure/JdbcNoticeEvidenceQuery` | 문서·조항·근거 연결 읽기 |
| `notice/application/NoticeFileService` | A10·A9, 열기 방식 규칙 |
| `notice/application/NoticeEvidenceService` | A8, A7·A8 공통 근거 조립(역할·쪽·섹션·위치) |
| `notice/application/{NoticeFiles,FileAccess,Evidences}Response`, 예외 3개 | 응답·오류 |
| `notice/presentation/NoticeEvidence{Api,Controller,Examples,ExceptionHandler}` | A8·A9·A10 경로·문서·오류 변환 |
| `notice/application/NoticeQuery.SelectionMethod`(수정) | 근거 수 대신 근거 id 목록(A5 수는 목록 크기, A8 선정 방식 근거) |
| `judgment/application/AssessmentEvidenceService`, `ConditionAssembler.isPostApply`(공개 범위만) | A7: 기록의 신청 구분에서 근거 id 고르기 |
| `judgment/presentation/AssessmentApi`·`AssessmentController`·`AssessmentExamples`·`JudgmentExceptionHandler` | A7 경로, 400 `INVALID_SUBJECT`·404 `SUBJECT_NOT_FOUND` |
| 명세 A7·A8 공통·A9·A10 「BE 구현(-301)」, A8 대상 표, 오류 코드 표, 변경 이력 | 정한 것 |
| README(notice·judgment·domain) | 안내 |

테스트:

| 위치 | 내용 |
| --- | --- |
| `NoticeEvidenceServiceTest`(DB, 샘플 5) | A10 순서·라벨·열기 방식(PDF·HWPX), A9 서명 설정 없음 → 원문 주소·없는 파일, A8 신청 구분(쪽 표시·섹션·좌표)·선정 방식(근거 3)·임대조건, 잘못된 대상 400·없는 대상 404·없는 공고, 근거 순서·중복·없는 id |
| `NoticeEvidenceLocationTest`(1) | 샘플에 없는 위치: 표 행·엑셀 행·좌표 없는 쪽, 별표 → `ANNEX`, 인쇄 쪽 「22-23」, 받지 않은 파일 → `EXTERNAL_LINK`, 이전 버전 → `isPreviousNotice: true` |
| `S3FileUrlSignerTest`(2) | 가짜 키로 오프라인 서명: 버킷·키·`X-Amz-Expires=300`·서명, 만료 시각. 버킷 없음 → 서명 안 함 |
| `AssessmentEvidenceServiceTest`(2) | A7 대상별 근거 id(조건·계약 단계 조건·순위·가점 항목), 잘못된 대상·계약 단계 조건을 `CONDITION`으로 찾으면 없음 |
| `NoticeEvidenceControllerTest`(2), `AssessmentControllerTest`(+1), `OpenApiDocumentationTest`(경로 22) | 경로·JSON·오류 코드 |

## 3. 코드

계획서 열린 질문 1~5는 추천안대로 했다.

- **명세 재점검**: Drive 「FE-BE API 명세서(11/02)」(노션 11/02 16:23)는 지난 확인과 같다. A9 응답 JSON이 「검토 필요」로 비어 있어 `{fileId, openAction, available, url, expiresAt, unavailableReason, sourceUrl}`로 정했다(노션에도 옮겨야 FE가 본다).
- **S3 서명**(질문 1): AWS SDK v2 `S3Presigner`. 서명은 키로 계산만 하고 S3를 부르지 않아 앱 시작·테스트에 S3가 없어도 된다. backend 키는 `raw/`·`converted/` 읽기만 된다.
- **모듈 경계**: A7의 판정 기록·근거 id 고르기는 판정 모듈, 조항·파일 읽기와 조립은 공고 모듈 공개 서비스(`NoticeEvidenceService.createEvidences`). 판정 모듈이 공고 모듈을 부르는 방향은 -358 `MyTrackService`와 같다.
- **`role`**(질문 3): 추출 조항에 칸이 없어 별표 문서면 `ANNEX`, 그 밖 `BODY`. `FOOTNOTE`는 쓰지 않는다.
- **`RENT_CONDITION`**(질문 4): A8 대상에 더했다(`evidence_link`의 `rent_condition`). `CONVERSION_RULE`은 -314.
- **오류 코드 하나 추가**: 없는 파일 id는 명세에 코드가 없어 `404 FILE_NOT_FOUND`를 두고 명세 오류 표에 적었다.
- **대상 종류가 없을 때**: 공통 필수 파라미터 오류 대신 `INVALID_SUBJECT`가 나가도록 `subjectType`을 선택 파라미터로 받고 서비스에서 판단한다.
- **-357 코드 수정**: A8 선정 방식 근거에 id가 필요해 `NoticeQuery.SelectionMethod`의 근거 수를 근거 id 목록으로 바꿨다(A5 응답은 목록 크기라 그대로).

### 가독성 검토 (`docs/conventions/backend/readability.md`)

- `NoticeEvidenceService`: A8은 대상 확인 → 근거 id → 조립, A7 공용 `createEvidences`는 버전·이전 여부 → 조립 순서로 읽힌다. 위치 종류 변환(`location`)·쪽 표시(`pageLabel`)를 이름 있는 함수로 나눴다.
- `AssessmentEvidenceService.findClauseIds`: 대상 종류별 분기가 한 곳에 있다. 계약 단계 조건 구별은 A3과 같은 `ConditionAssembler.isPostApply`를 써서 규칙이 두 벌이 되지 않게 했다.
- `EvidencesResponse.Location`은 명세처럼 정밀도별로 칸이 다르다. 종류마다 record를 나누지 않고 한 record에 해당 없는 칸을 `null`로 두었다(JSON 모양이 명세와 같고 FE 타입도 한 모양). `@param`에 종류별로 채우는 칸을 적었다.
- 남은 한계: `NoticeEvidenceQuery.Locator`가 칸 8개로 위치 종류별 칸이 섞여 있다. 추출 `locator_json` 모양을 그대로 옮긴 것이라 종류별로 나누면 SQL 매핑이 더 복잡해진다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew test --tests '*NoticeEvidence*' --tests '*S3FileUrlSignerTest' …`(관련 묶음) | 성공. 새 테스트 12건 포함 |
| `./gradlew clean build` (`backend/`, Docker Desktop 켬, develop `f03b038` 기준) | 성공. 테스트 286건(실패 0, 건너뜀 0) |
| `./gradlew clean build` (develop `ad79894`로 올린 뒤, -167과 겹친 README·경로 수 충돌 해결) | 성공. checkstyle·NullAway 컴파일·테스트 305건(실패 0, 건너뜀 0) |
| `./gradlew clean build` (서명 URL 만료를 -157에 맞춰 5분으로 바꾼 뒤) | 성공. 테스트 305건(실패 0, 건너뜀 0). `S3FileUrlSignerTest`가 `X-Amz-Expires=300`·만료 시각 5분 뒤를 확인 |
| develop `c3f835a`로 올림 | 새 커밋 11개(-328 FE·-286 AI·-337 문서)는 backend·명세 파일과 겹치지 않아 빌드는 다시 돌리지 않았다 |
| 실제 S3 서명 URL로 파일 열기 | 하지 않았다. 개발 서버 backend 키가 있어야 한다. 서명 URL 모양만 가짜 키로 확인 |
| A7을 실제 판정 기록 + 실제 조항으로 끝까지 | 하지 않았다. 판정 테스트 공고(N-A355)에는 조항이 없고 샘플 공고에는 판정 기록이 없다. 근거 id 고르기(단위)와 조항 조립(샘플 DB)을 나눠 확인했다 |
| FE 근거 시트·원문 보기 실 API 표시 | 하지 않았다. 로그인 회원이 필요하다 |

## 5. 남은 것·위험

미충족 완료 기준:

- [ ] 02-4 「원문 보기」가 해당 공고 PDF로 열림: 확인하지 못했다(실제 S3 키·로그인 회원 필요).

그 밖:

- 열람 암호 PDF는 구별하지 못한다(문서 행에 표시 없음).
- `originalFile`은 HWP→PDF 변환(AI)이 생기면 채운다.
- A9 응답 모양·`RENT_CONDITION`·`FILE_NOT_FOUND`는 노션 명세에도 옮겨야 FE가 본다.
- 개발 서버 `backend.env`에 `S3_BUCKET`이 있어야 서명한다(infra/s3 README에 있는 형식). 없으면 모든 파일이 `SIGNING_UNAVAILABLE`.
- S3 구성은 -157(버킷·backend 읽기 전용 키·`env_file`)과 -350(CORS)을 그대로 쓴다. -157 결과 문서가 「backend 서명 URL 발급 코드는 -180」이라 적은 일이 이 티켓이다(-180 → -301로 옮김).
- -157의 남은 확인 「backend가 `parsed/`·`runs/`를 읽어야 하는지」: A7~A10은 원본(`raw/`, 변환 뒤 `converted/`)만 열어 필요 없다.
- backend 키 권한에 `sample/` 접두사가 없다. 샘플 공고(키 `sample/LH/…`)를 개발 서버에 넣고 열면 서명 URL은 나와도 S3가 403을 준다. 실제 수집 파일은 `raw/{해시}`라 해당 없다.

전달 상태: 미커밋, 미push, MR 없음.
