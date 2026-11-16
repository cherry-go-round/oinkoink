# S15P31A303-838 — 시연 연습용 QA 계정 qx08~qx26 추가하고 시연 시작 상태로 맞추기

## 티켓·완료 기준

- 티켓: [S15P31A303-838](https://ssafy.atlassian.net/browse/S15P31A303-838)
- 브랜치: `chore/S15P31A303-838-more-qa-accounts`
- 완료 기준:
  - [ ] 새 마이그레이션이 qx08~qx26 23개 계정을 넣는다(BCrypt 해시, 필수 약관 3종 동의, 온보딩 미완료로 시작)
  - [ ] `db/migration/README.md` 계정 표에 qx08~qx26 아이디·비밀번호·용도가 있다
  - [ ] `docs/demo/scenario-1118.md` 계정 표에 qx08~qx26 쓰임이 있다
  - [ ] 배포 뒤 시드를 돌려 qx08~qx26이 qx23·qx24과 같은 시작 상태인 것을 개발 DB에서 확인한다

## 왜 필요한가

추가 질문 답과 신청 유형 지정은 되돌릴 수 없어서, 한 번 연습한 계정은 1장 「추가 질문 → 재판정」을 처음부터 다시 못 한다. 11/16 개발 DB 기준으로 qx10·qx13·qx11는 이미 연습에 쓰였고, 시작 상태 그대로인 계정은 qx21·qx23·qx24뿐이다. 11/18 전까지 연습할 계정이 더 필요하다.

시작 상태의 기준은 시드 결과(qx23·qx24과 같은 상태)다. qx11는 11/13에 평택송화 추가 질문 답 · 과천 「서류제출 대상」 · 찜 저장이 들어가 기준으로 쓰지 않는다.

## 할 일 — 파일 단위

- `backend/src/main/resources/db/migration/V<만든 시각>__seed_qx08_to_qx26_accounts.sql`: qx16~qx24 마이그레이션(`V202611111751`)과 같은 방식으로 `member` 23행(`kakao_subject` = `test-login:qaNN`, 약관 동의 버전 2026-11-01, BCrypt 해시)과 `member_term_agreement`(SERVICE·PRIVACY·SENSITIVE)를 넣는다. 머지된 마이그레이션은 고치지 않는다.
- `backend/src/main/resources/db/migration/README.md`: 계정 표에 qx08~qx26을 더하고(용도 「QA(시연 연습)」), 설명에 새 파일을 적는다. 비밀번호는 기존처럼 `qa-` + 16진 8자리를 계정마다 새로 만든다.
- `docs/demo/scenario-1118.md`: 「계정 나누기」 표에 qx08~qx26 줄, 세팅 명령 예시에 qx08~qx26을 더한다.
- `docs/result/backend/S15P31A303-838-more-qa-accounts.md`: 결과 문서.

시드 스크립트(`docs/demo/seed-qa-accounts.mjs`)는 아이디를 인자로 받아 그대로 쓴다. 고치지 않는다.

## 검증 — 단계 → 확인 방법

- 해시 → 백엔드가 쓰는 `BCryptPasswordEncoder`(cost 10)로 만들고 같은 인코더의 `matches`로 23개 모두 확인
- 마이그레이션 → `.\gradlew.bat test`(backend, `FlywayMigrationTest` 포함) 한 번
- 배포 뒤 → 사용자가 PC에서 `node docs/demo/seed-qa-accounts.mjs qx08 … qx26` 실행 → 개발 DB를 읽기 전용으로 조회해 qx08~qx26이 qx23·qx24과 같은지(온보딩 · 기록 2건 · 청년 전세임대 「해당 없음」 · 동탄 찜 3개 · 직장 동탄역) 확인

## 하지 않을 것

- 이미 쓴 계정(qx10·qx13·qx11) 되돌리기. 추가 질문 답은 API로 못 되돌린다(S15P31A303-695 백로그)
- 시드 스크립트 변경
- Claude가 개발 서버에서 비밀번호로 로그인하거나 시드를 직접 실행하기(사용자가 PC에서 실행)

## 열린 질문

- DB 마이그레이션이라 머지 전에 BE 담당자(석호님) 승인이 필요하다(Git 컨벤션 예외 규칙).
