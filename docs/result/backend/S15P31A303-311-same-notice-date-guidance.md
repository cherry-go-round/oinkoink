# S15P31A303-311 — 같은 공고일·같은 상품 중복신청 안내

## 1. 머리말

- 티켓: [S15P31A303-311](https://ssafy.atlassian.net/browse/S15P31A303-311)
- 브랜치: `feat/S15P31A303-311-same-notice-date-guidance`
- 계획서: [작업 계획서](../../plan/backend/S15P31A303-311-same-notice-date-guidance.md)
- 한 줄 요약: B1·B14·B15에 `SAME_NOTICE_DATE` 대조와 기록 공고 근거 값을 연결하고 API 명세를 갱신했다.

## 2. 구조

- `SameNoticeDateRule`을 추가해 서로 다른 공고의 상품 키·확정 공고일·신청 상태·유효 조항을 대조한다.
- `MultipleApplicationReviewQueryRepository`와 JDBC 구현에 신규 공고의 현재 버전·현재 공개 조항 조회 계약을 추가했다.
- B14는 신규 공고의 `SAME_NOTICE_DATE` 조항을 사용하고, 기존 `DOC_SUBMITTED`·`RESERVE_HOLD` 흐름은 기존 공고 조항만 사용한다.
- B1·B15 카드 흐름에 `SAME_NOTICE_DATE` 대조를 추가했다.
- 응답에 `recordNoticeId`, `recordNoticeName`, `recordStatus`, `recordNoticeDate`를 추가하고 `APPLICATION_RECORD_END` 해제 기준을 공개했다.
- API 명세·OpenAPI 설명·예시와 도메인 규칙 테스트를 갱신했다.

## 3. 코드

- 날짜가 없거나 `NEEDS_REVIEW`인 경우 비교하지 않으며, 상품 키가 다르거나 같은 공고인 경우도 제외한다.
- 직접 입력(`noticeId == null`), 완료·종료·계약 완료 기록은 제외한다. 결과가 없다고 제한 없음으로 단정하는 동작은 추가하지 않았다.
- 공고 쌍은 한 번만 생성하고, 양쪽에 조항이 있으면 기록 쪽 조항을 우선한다. 근거 조항 공고는 `sourceNoticeId`·`sourceNoticeName`으로, 신청 기록 공고는 `record*` 필드로 구분한다.
- 원문 충돌은 `MAY_BE_RESTRICTED`, 상태 불명은 `STATUS_UNKNOWN`으로 전달하며 실제 문장은 FE가 만든다.
- 조회 실패 시 기존 상품 키 fallback은 유지했지만, 신규 공고의 날짜·현재 공개 조항을 확인할 수 없는 경우 `SAME_NOTICE_DATE`를 추가하지 않는다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew.bat --no-daemon checkstyleMain checkstyleTest` | 성공 |
| `./gradlew.bat --no-daemon test --tests '...SameNoticeDateRuleTest' --tests '...MultipleApplicationReviewServiceTest' --tests '...MultipleApplicationNoticeControllerTest'` | 성공 |
| `./gradlew.bat test --tests '...MultipleApplicationReviewIntegrationTest' --tests '...NoticeMultipleApplicationIntegrationTest'` | 통합 테스트 본문은 수행됐으나 병렬 Gradle 실행으로 결과 파일 충돌이 발생해 최종 검증은 전체 `build`로 재확인했다 |
| `./gradlew.bat --no-daemon build` | 성공. 컴파일·Checkstyle·전체 테스트·jar/bootJar 완료 |
| `git diff --check` | 성공 |
| 개발 DB의 `SAME_NOTICE_DATE` 추출 여부 | 확인 불가. 저장소 문서상 서버 내부망 전용이며 현재 환경에 승인된 읽기 전용 접속 경로가 없다 |

- 생략·실행 불가 항목과 이유: 개발 DB의 실제 추출 여부는 접근 경로 부재로 확인하지 못했다. 회원 데이터나 비밀값은 조회하지 않았다.
- 최신 기준 브랜치 반영 여부: 작업 시작 시 최신 `develop`을 반영한 티켓 브랜치에서 진행했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 개발 DB 추출 여부 확인, 사람의 코드 리뷰와 실제 머지는 아직 남아 있다.
- 남은 작업·위험: AI는 커밋·push·MR·머지를 수행하지 않았다. 개발 DB에서 현재 공개 차수의 `SAME_NOTICE_DATE` 조항과 근거 연결을 담당자가 읽기 전용으로 확인해야 한다.
- 전달 상태: 변경 사항과 결과 문서 모두 미커밋이다. 커밋할 파일 목록과 메시지를 별도 승인받은 뒤에만 stage·commit을 진행한다.
