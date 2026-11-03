# S15P31A303-314 — 전세임대 예상 금액 계산 API

## 1. 머리말

- 티켓: [S15P31A303-314](https://ssafy.atlassian.net/browse/S15P31A303-314)
- 브랜치: `feat/S15P31A303-314-jeonse-estimate`
- 계획서: [계획](../../plan/backend/S15P31A303-314-jeonse-estimate.md)
- 한 줄 요약: 기존 추출 스키마를 이용하는 A19 조회·계산 API와 테스트를 구현했다. 실제 공고 검수·별도 우대 조건 지원까지 완료한 상태는 아니다.

## 2. 구조

- presentation: `NoticeDetailApi`·`NoticeDetailController`에 인증이 필요한 GET `/api/notices/{noticeId}/jeonse-estimate`를 추가했다.
- application: `JeonseEstimateService`가 현재 버전·차수·신청 구분·지역에 맞는 기준을 조회하고 `JeonseEstimateResponse`를 만든다.
- domain: `JeonseTable`이 기존 기준표를 전달하고 `JeonseEstimateCalculator`가 한도·지원 원금·본인 부담·금리·월 금액을 계산한다.
- infrastructure: `JdbcNoticeQuery`에 기존 natural_key·lookup_table·임대조건·근거 ID 조회를 추가했다. DB 스키마와 AI 추출 코드는 변경하지 않았다.

## 3. 코드

- 기준표는 신청 구분 natural_key와 같은 경로만 사용한다. 지역 모집단위의 natural_key로 임대조건을 찾는다. 경로·지역 값을 임의로 변환하지 않는다.
- 본인 부담은 SUPPORT_LIMIT 임대조건의 deposit을 읽으며 KRW SELF_PAYMENT 표가 있으면 그 값을 적용한다. 지원 원금은 `min(한도, 전세금 − 기본 부담금)`이고 초과액은 최종 본인 부담에 포함한다.
- 지원 원금 구간별 percent 금리를 BigDecimal로 계산한다. 금리 구간 경계는 샘플 원문대로 하한 초과·상한 이하, 가구원 `3+`는 3 이상이다.
- amount_basis_note의 알려진 전세임대 산식만 인식한다. 텍스트를 실행하지 않으며 별도 우대 조건·알 수 없는 산식·단위·축·중복 기준은 CRITERIA_MISSING이다.
- amount_basis_note에 명시된 원/10원/100원 미만 절사·원 미만 반올림만 최종 월 금액에 적용한다. 미기재일 때 A18 기본 절사를 가져오지 않는다.
- 없는 공고는 기존 NOTICE_NOT_FOUND, Query 필수값·타입·양수 오류는 기존 공통 400 응답이다. 현재 차수에서 입력에 맞는 기준을 고를 수 없으면 금액 없는 CRITERIA_MISSING이다.
- 근거는 임대조건과 기준표의 조항 ID를 합쳐 중복 제거한다. API는 SELECT만 수행하고 계산 입력/결과를 저장하지 않는다.
- 가독성 검토: SQL·JSON 복원은 infrastructure, 조회 순서와 결과 조립은 application, 구간·금액 계산은 domain에 두었다. 상태별 null을 응답 record에 명시했고 A17 LookupTable 응답 구조를 보존했다. 남은 한계는 텍스트 산식의 지원 형식이 좁다는 점이며 이를 임의 확장하지 않고 누락 상태로 드러낸다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `git fetch origin` | 성공. 최신화한 origin/develop 기준으로 전용 브랜치 생성 |
| `backend`에서 `.\gradlew.bat build` | 최신 develop rebase 후 전체 364개 테스트 통과, 실패·생략 0. NullAway·Checkstyle 포함 |
| 계산기 테스트 | 지원금 구간 경계, 지역·가구원 수 한도, 한도 초과 부담금, 0 지원금, 본인 부담 표, 최종 절사·반올림, 중복·누락·미지원 기준 검증 |
| DB 연동 테스트 | 기존 샘플의 신청 구분·표·지역 조회와 절사 누락 응답 검증. 정상 계산은 조회된 임대조건 설명에 절사 기재를 추가한 spy 데이터로 검증(원본 추출 행은 변경하지 않음) |
| HTTP·인증·OpenAPI | Query 전달·양수 검증, 응답 래핑, 비로그인 401·유효 토큰의 없는 공고 404, A19 문서 생성 확인 |
| `git diff --check` | 통과 |

- 첫 빌드는 import 정렬·OpenAPI 경로 개수에서 실패했고 수정했다. 다음 검사에서 테스트용 공개 추출 행 UPDATE가 불변 트리거로 차단되어, 테스트를 조회 결과 spy 방식으로 수정했다. 운영 제약·스키마는 변경하지 않았다.
- 최초 일반 권한 Gradle 실행은 캐시 파일 접근 거부로 실패했고 승인된 실행으로 검증했다.
- 실제 공고 예시의 원 단위 검수는 실행하지 않았다. 기존 샘플에는 절사 기준이 없으므로 정상 결과를 억지로 만들지 않는다. 가상 정상 사례: 전세금 5천만 원·고정부담 100만 원·연 1.7%·10원 미만 절사 → 지원금 4,900만 원·월 69,410원.
- 최신 기준 브랜치 반영: push 전 fetch한 origin/develop `9f92341`을 rebase로 반영했고 충돌 없이 전체 빌드를 다시 통과했다. 최초 구현 검사는 363개, 최신 반영 후 검사는 364개다.

## 5. 남은 것·위험

- 미충족 완료 기준: 실제 검수 공고 예시와의 원 단위 일치, 별도 조건을 평가해야 하는 우대금리 계산, 리뷰·실제 머지. 따라서 티켓 완료 처리는 하지 않는다.
- 현재 지원 범위 밖: 비율형 SELF_PAYMENT, 별도 우대 조건, 알려진 형식 밖의 산식·절사. 입력만으로 기준을 확정할 수 없으면 CRITERIA_MISSING이다.
- 입력 가구원 수는 기준표의 occupants/household_size 축에 대응한다. 실제 화면 연동 시 셰어형 입주 인원 의미를 맞춰야 한다.
- 전달 상태: 사용자가 단위별 커밋을 승인했다. 아래 두 커밋으로 기록하며 push·MR은 별도 승인 대상이다.

### 승인된 커밋 구성

1. `feat: [S15P31A303-314] 전세임대 예상 금액 조회와 계산 구현`: 아래 backend 구현·테스트 13개 파일.
2. `docs: [S15P31A303-314] 전세임대 API 계약과 검증 결과 기록`: 아래 docs 문서 3개 파일.

승인된 아래 파일을 각각 명시해 add하고 각 커밋 전에 status·staged diff를 확인한다.

```text
backend/src/main/java/com/oinkoink/domain/notice/application/NoticeQuery.java
backend/src/main/java/com/oinkoink/domain/notice/application/JeonseEstimateService.java
backend/src/main/java/com/oinkoink/domain/notice/application/JeonseEstimateResponse.java
backend/src/main/java/com/oinkoink/domain/notice/domain/JeonseTable.java
backend/src/main/java/com/oinkoink/domain/notice/domain/JeonseEstimateCalculator.java
backend/src/main/java/com/oinkoink/domain/notice/infrastructure/JdbcNoticeQuery.java
backend/src/main/java/com/oinkoink/domain/notice/presentation/NoticeDetailApi.java
backend/src/main/java/com/oinkoink/domain/notice/presentation/NoticeDetailController.java
backend/src/test/java/com/oinkoink/domain/notice/domain/JeonseEstimateCalculatorTest.java
backend/src/test/java/com/oinkoink/domain/notice/application/JeonseEstimateServiceTest.java
backend/src/test/java/com/oinkoink/domain/notice/presentation/NoticeDetailControllerTest.java
backend/src/test/java/com/oinkoink/global/config/OpenApiDocumentationTest.java
backend/src/test/java/com/oinkoink/global/security/SecurityConfigTest.java
docs/api/notice-analysis-api.md
docs/plan/backend/S15P31A303-314-jeonse-estimate.md
docs/result/backend/S15P31A303-314-jeonse-estimate.md
```
