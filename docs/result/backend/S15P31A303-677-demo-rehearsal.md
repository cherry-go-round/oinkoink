# S15P31A303-677 — 시연 리허설 문서 올리기와 QA·시연 계정 추가

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-677
- 브랜치: `chore/S15P31A303-677-demo-rehearsal`
- 계획서: [S15P31A303-677-demo-rehearsal.md](../../plan/backend/S15P31A303-677-demo-rehearsal.md)
- 한 줄 요약:
  - 11/18 시연 대본·공고 목록·데이터 매핑·11/11 리허설 기록을 `docs/demo/`에 올렸다.
  - QA 계정 qx10~qx24과 시연 계정 qx16을 마이그레이션으로 더했다.
  - QA 계정을 시연 시작 상태로 채우는 시드 스크립트를 만들었다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `backend/src/main/resources/db/migration/V202611111751__seed_qx16_to_qx24_accounts.sql` | 새 계정 7개(BCrypt 해시)와 필수 약관 3종 동의. 온보딩 미완료로 시작 |
| `backend/src/main/resources/db/migration/README.md` | 계정 표에 qx16(시연)·qx10~qx24(QA) 아이디·비밀번호, 새 파일 언급 |
| `docs/demo/scenario-1118.md` | 시연 대본. QA·시연 계정, 미리 넣는 값, 되돌리는 법, 공고 진입 길(미정), 조심할 곳 |
| `docs/demo/notice-list-1118.md` | 공고 6개와 장면별 쓰임, 확인한 값, 대체 후보(공주를 월드컵에 안 쓴 이유 포함) |
| `docs/demo/data-requirements-1118.md` | 시연 요구사항 → DB 테이블·칸·코드 매핑, 분류·담당 |
| `docs/demo/rehearsal-1111.md` | 11/11 qx17 리허설 장면별 결과, 동탄 「주택 0곳」·청년 「확인 필요」 원인과 11/11 저녁 해결 확인 |
| `docs/demo/seed-qa-accounts.mjs` | QA 계정 시드 Node 스크립트 |
| `docs/README.md` | 「시연 문서」 칸 |

## 3. 코드

- **계정 마이그레이션:** -399의 `V202611041030__seed_qa_test_accounts.sql`과 같은 모양이다.
  - `kakao_subject = 'test-login:qaNN'`, 민감정보 동의 `2026-11-01`, 약관 3종(`SERVICE`·`PRIVACY`·`SENSITIVE`) 동의를 넣는다.
  - 비밀번호는 기존처럼 `qa-` + 16진 8자리를 계정마다 새로 만들었다.
  - 해시는 백엔드가 쓰는 `BCryptPasswordEncoder`(spring-security-crypto 7.1.2, cost 10)로 만들고 같은 인코더의 `matches`로 7개 모두 확인했다.
  - 버전은 파일을 만든 시각(11/11 17:51)이고 develop 최신 `V202611111500`보다 뒤다.
- **시드 스크립트:**
  - 계정마다 로그인 → 빈 계정인지 확인(온보딩 완료이거나 진행 중 기록이 있으면 건너뜀) → U1 1~8단계·U2 완료 → 기록 2건을 넣는다.
  - 기록은 B9 선택지에서 신청자 유형·공급구분·순위가 맞는 것을 골라 B10으로 넣는다(과천 S12 청년·일반·2순위 `SUBMITTED`, 공주 일반·일반·3순위 `RESERVE`).
  - 온보딩 값과 키는 qx17의 U3 응답으로 확인했다(지역 코드 `41000`·`41220`). 온보딩 단계 키만 보내므로 추가 질문 칸은 「안 답함」으로 남는다.
  - 비밀번호는 README 계정 표에서 읽고 화면에 찍지 않는다. 사용자가 실행한다. Claude는 `oinkoink.kr`에 비밀번호로 로그인하지 않는다.
- **문서:**
  - `docs/plan/ai/draft-*` 초안을 `docs/demo/`로 옮기고 `draft-` 접두를 뗐다. 서로 가리키는 링크와 아티팩트 3개 바닥글의 파일 위치를 새 위치로 고쳤다.
  - 올리지 않은 초안: 초기 공고 후보 메모(`draft-demo-notices-1118.md`), 재현님 전달 문서(`docs/handoff/draft-dongtan-1118-demo-issues.md`). 둘 다 untracked로 남긴다.
- **함께 한 Jira:**
  - S15P31A303-693(임대조건 소득 구분 빈틈, 백로그)
  - S15P31A303-695(QA 계정 초기화 API, 백로그)
  - -677 설명 갱신

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `.\gradlew.bat test`(backend, Flyway 마이그레이션 테스트 포함, 11/12 develop `b1fbb070`으로 rebase한 뒤) | BUILD SUCCESSFUL(4분 12초). 1,652개, 실패·오류·건너뜀 0 |
| 개발 서버 앱 번들(11/12) | 월드컵 화면 경로(`world-cup`)·저장 시트(`SavedHouse`)가 들어 있음. -561 배포 확인. 화면은 로그아웃 상태라 직접 돌리지 않음 |
| BCrypt 해시·비밀번호 짝 | `matches` 7/7, 모두 `$2a$10$` |
| `node --check docs/demo/seed-qa-accounts.mjs` | 통과 |
| 시드 스크립트를 로컬 `bootTestRun`(localhost:8080, 빈 테스트 DB)에 qx10·qx13으로 실행 | 로그인·온보딩 1~8단계·완료 성공. 저장된 U3 프로필이 qx17(개발 서버)과 같은 값·상태이고 추가 질문 칸은 비어 있음. 기록 등록은 로컬 DB에 과천 공고가 없어 `404 NOTICE_NOT_FOUND`(예상대로). 다시 돌리면 온보딩은 건너뛰고 기록만 다시 시도함. 표에 없는 아이디는 「README 계정 표에 없음」 |
| 문서 링크 | `docs/demo/`·`docs/README.md`에 옛 경로(`draft-`, `docs/plan/ai`, `docs/handoff`) 없음 |
| 아티팩트 3개 | md와 같은 내용·새 파일 위치로 갱신(대본 v7, 공고 목록 v6, 데이터 매핑 v6) |

- 시드 스크립트의 기록 2건 등록(B9·B10)은 개발 서버 공고로만 확인할 수 있어, 머지·배포 뒤 사용자가 실행할 때 확인한다(아래 남은 것).
- `.\gradlew.bat test`는 처음 develop `f39b159c` 기준으로 한 번(3분 57초 통과), 마이그레이션 파일 이름을 만든 시각으로 바꾼 뒤 `FlywayMigrationTest`만 한 번(통과), develop `4b431e57`로 당긴 뒤(그사이 `application.yml` 한 줄이 바뀜) 전체를 다시 돌렸다. 11/12에 develop `b1fbb070`(-561 월드컵·저장 등 24커밋, 새 마이그레이션 없음)으로 rebase하고 전체를 한 번 더 돌렸다. -561이 신청 기록 쪽 BE를 바꿨지만 B9·B10 요청 모양은 그대로다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - MR·머지
  - 배포 뒤 qx10~qx24 시드 실행과 화면 확인
- 위험:
  - 11/12 QA 전에 머지·배포가 안 되면 qx03~qx12을 예비로 쓴다(대본에 적음).
  - 기록 2건은 개발 DB의 과천·공주 공고 ID에 기대므로 공고 정정으로 신청 구분이 바뀌면 스크립트가 실패를 알린다.
  - README에 테스트 계정 비밀번호가 평문으로 있다(기존 qx15~qx12과 같은 방식, 개발 서버 테스트 계정 전용).
- 전달 상태: 브랜치에 커밋, push·MR 전.
