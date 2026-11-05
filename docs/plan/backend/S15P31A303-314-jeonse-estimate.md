# S15P31A303-314 — 전세임대 예상 금액 계산 API

## 티켓·완료 기준

- 티켓: [S15P31A303-314](https://ssafy.atlassian.net/browse/S15P31A303-314), 진행 중
- 브랜치: `feat/S15P31A303-314-jeonse-estimate` (`origin/develop` 기준)
- 계약: [API 명세 A19](../../api/notice-analysis-api.md#a19-전세임대-예상-금액)
- 완료 기준:
  - [ ] 로그인한 사용자가 신청 구분·지역·가구원 수·전세금을 전달하면 공고 기준으로 지원 한도·지원금·본인 부담·금리·월임대료를 조회한다.
  - [ ] 지원금 규모별 금리·우대금리·절사 기준과 근거 수를 제공한다. 계산 입력은 저장하지 않는다.
  - [ ] 필요한 산식·한도·금리를 확정할 수 없으면 `CRITERIA_MISSING`과 null 금액을 반환한다.
  - [ ] 검수 예시와 원 단위 일치, 정상·실패·권한·기준 누락·지역/가구원 수 경계를 검증한다.
  - [ ] API 문서·리뷰·사람의 실제 머지를 확인한다. 구현·테스트만으로 티켓을 완료하지 않는다.

## 왜 필요한가

물색형 전세임대는 일반 보증금 전환(A18, -381)과 산식이 다르다. A17 조회 계층을 재사용하되 계산 규칙은 별도로 둔다. 화면은 나중에 연결하며 FE 연동은 이번 완료 조건이 아니다.

## 할 일 — 파일 단위

아래 범위에서 기존 추출 스키마와 조회 계층을 재사용한다.

- `backend/src/main/java/com/oinkoink/domain/notice/presentation/NoticeDetailApi.java`, `NoticeDetailController.java`: A19 GET 엔드포인트, 필수 Query와 양수·범위 검증, 공통 `ApiResponse` 응답. 실제 `/api` 접두사·인증은 기존 계약을 따른다.
- `backend/src/main/java/com/oinkoink/domain/notice/application/JeonseEstimateService.java`, `JeonseEstimateResponse.java`: 현재 공고 버전·규칙 차수·신청 구분 확인, 데이터 조회·결과 조립. `NoticeQuery`·`NoticeTrackQuery` 재사용.
- `backend/src/main/java/com/oinkoink/domain/notice/domain/JeonseEstimateCalculator.java`: 확정된 한도·부담·금리·절사 규칙을 십진수 연산으로 계산. 모르는 기준을 0이나 임의 기본값으로 대체하지 않는다.
- `backend/src/main/java/com/oinkoink/domain/notice/application/NoticeQuery.java`, `infrastructure/JdbcNoticeQuery.java`: 기존 화면용 LookupTable로 부족한 계산 메타데이터가 확정되면 필요한 조회 계약만 추가. 기존 A17 응답은 유지한다.
- `backend/src/test/java/com/oinkoink/domain/notice/` 아래 계산기·서비스·Controller·조회 매핑 테스트: 검수 예시, 경계값·누락·권한·입력 실패 검증.
- `docs/api/notice-analysis-api.md`: 확정된 A19 축 매핑·계산·절사·오류 계약 반영.
- `docs/result/backend/S15P31A303-314-jeonse-estimate.md`: 실제 변경·검사·미충족 기준 기록.

## 검증 — 단계 → 확인 방법

- 계약 확정 → 공고 원문/검수 예시와 추출 필드 위치를 연결하고 예상 지원금·본인 부담·월임대료를 고정한다.
- 계산 → 한도 이하·동일·초과, 금리 구간 경계, 가구원 수 구간, 우대금리·절사, 불완전·중복 기준을 검사한다.
- HTTP → 비로그인 401, 잘못된 Query 400, 없는 공고/신청 구분, 기준 누락 응답을 기존 오류 계약과 대조한다. 미정 상태 코드는 아래 질문 확정 후 문서화한다.
- 회귀·정적 검사 → `backend`에서 `.\gradlew.bat build` (README 기준). DB 테스트에는 Docker Desktop이 필요하다. 실행 불가는 이유를 남기고 통과로 기록하지 않는다.
- 문서·가독성 → 기존 A17/A18 계약 유지, API 문서·diff·null 계약·계층 책임을 검토한다.

## 하지 않을 것

- A18 전환 계산 변경, FE 화면 구현, 계산 입력 저장, 개인 판정 엔진 호출.
- 산식 원문 문자열 실행, 공고와 무관한 금리·절사 기본값 적용.
- 승인 없는 AI 추출 스키마·DB 마이그레이션·공통 오류 구조 변경.
- 커밋·push·MR 생성·머지. 별도 승인 절차를 따른다.

## 확정한 구현 방향 (사용자 확인 반영)

- 기존 스키마로 BE를 먼저 구현한다. AI 추출 완료는 개발 시작의 선행 조건이 아니다.
- 지원 한도·금리·본인 부담 표는 `lookup_table`, 고정 본인 부담은 SUPPORT_LIMIT 임대조건의 `deposit`을 사용한다. 계산 기준은 `amount_basis_note`에서 확인한다.
- 신청 구분의 `natural_key`로 기준표 경로를 고르고, 모집단위 `natural_key`의 지역으로 임대조건을 고른다. 지역 축 값은 변환하지 않는다(PROVINCE와 OTHER는 다른 값).
- `region`/`region_class`, `occupants`/`household_size`, `support_amount`, `track_id`/`apply_track_id` 축을 지원한다. 금리 구간 a-b는 샘플 원문대로 a 초과 b 이하, n+는 n 이상이다. 중복·미지원 조건은 계산하지 않는다.
- 고정 부담금 또는 KRW SELF_PAYMENT 표, 지원 한도, 지원금 구간별 percent 금리로 계산한다. 산식은 전세보증금에서 기본 본인 부담을 뺀 지원 원금의 연 이자를 12로 나누는 형식만 지원한다. 지원 원금은 지원 한도로 제한하고 초과액은 본인 부담에 더한다.
- 절사는 임대조건 설명에 명시된 원/10원/100원 미만 절사·원 미만 반올림만 적용한다. 다른 단위·누락·우대 조건은 추측하지 않고 CRITERIA_MISSING이다. A18의 절사 기본값은 가져오지 않는다.
- 없는 공고는 404 NOTICE_NOT_FOUND, 문법·양수 입력 검증 실패는 400, 지원 틀·신청 구분·지역·가구원 수에 맞는 기준을 못 찾으면 200 CRITERIA_MISSING이다.
- 정상 계산 검증은 기존 스키마의 가상 데이터로 수행한다. 실제 샘플은 절사 미기재이므로 기준 누락 검증에 사용한다. 실제 공고 예시 검수·별도 우대 조건 계산은 미충족 완료 기준으로 남긴다.

## 열린 질문

- 개발을 막는 질문은 없음. 실제 추출 데이터 연결 검수 때 현재 지원 형식 밖의 산식·우대 조건이 확인되면 해당 사례로 후속 범위를 정한다.
