# S15P31A303-628 — 주택형별 평면도 API와 주택 상세 표시

## 1. 머리말

- 티켓: [S15P31A303-628](https://ssafy.atlassian.net/browse/S15P31A303-628)
- 브랜치: `feat/S15P31A303-628-floor-plan-view`
- 계획서: [S15P31A303-628-floor-plan-view.md](../../plan/backend/S15P31A303-628-floor-plan-view.md)
- 한 줄 요약: MR 1로 A10 원문 파일 목록에서 평면도 이미지 행을 뺐다. 평면도 API(A29)와 화면은 MR 2에서 한다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `backend/.../notice/infrastructure/JdbcNoticeEvidenceQueryRepository.java` | `findFiles`에 평면도 행 제외 조건 |
| `backend/.../notice/application/NoticeEvidenceQueryRepository.java` | `findFiles` 설명에 평면도 제외와 `findFile`로 여는 길 |
| `backend/src/test/.../notice/infrastructure/JdbcNoticeEvidenceQueryRepositoryTest.java`(새) | 평면도 행이 A10에서 빠지고 문서 id로는 열리는지 |
| `docs/api/notice-analysis-api.md` | A10 BE 구현에 평면도 제외 한 줄 |

## 3. 코드

- 623이 평면도를 `notice_document` 행(`payload_json.source_category_label = "평면도"`)으로 더한다. A10은 공고 버전의 문서 행을 모두 내려서, 서버에 이미 들어간 LH 공고 10건(24장)의 평면도가 원문 파일 목록에 「기타」로 보였다.
- `findFiles` 조건에 `coalesce(payload_json->>'source_category_label', '') <> '평면도'`를 더했다. 분류 라벨이 없는 문서(SH 첨부 등)가 빠지지 않도록 `coalesce`로 빈 글자와 비교한다.
- `findFile`(A9, 문서 id 하나)은 그대로 둔다. MR 2의 평면도 API가 이미지 서명에 같은 길을 쓴다.
- `findFiles`는 B21 서류 양식(`NoticeFileService.findFile`)도 쓴다. 평면도는 양식이 아니라 영향이 없다.
- 가독성: 조건 한 줄과 계약 설명만 바꿨다. 조건이 왜 있는지는 계약(`NoticeEvidenceQueryRepository`) 설명에 두고 SQL에는 주석을 달지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew test --tests "...JdbcNoticeEvidenceQueryRepositoryTest"`(Testcontainers) | 통과 |
| `./gradlew build`(checkstyle·빌드·전체 테스트) | 통과. 테스트 1391개, 실패 0 |

- Gradle은 JDK 21(`JAVA_HOME`)로 돌렸다. 프로젝트 툴체인은 25다.

## 5. 남은 것·위험

- 미충족 완료 기준(MR 2)
  - 평면도 목록 API(A29), 주택형 맞추기 규칙, FE 주택 상세 「평면도」 칸, API 명세 A29·-198 표기
  - AI 문서 행 `complex_name`(여러 단지 공고의 평면도를 단지별로 나누기)
  - 서버 `fill-floor-plans --agency SH,GH`와 앱 확인
  - 리뷰와 develop Merge
- MR 1 배포 뒤 서버 A10에서 정선 공고 파일 목록에 평면도가 없는지 재현님이 확인한다.
