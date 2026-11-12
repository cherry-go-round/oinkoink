# S15P31A303-677 — 시연 리허설 문서 올리기와 QA·시연 계정 추가

## 티켓·완료 기준

- 티켓: [S15P31A303-677](https://ssafy.atlassian.net/browse/S15P31A303-677)
- 브랜치: `chore/S15P31A303-677-demo-rehearsal`
- 완료 기준(티켓 본문을 이 작업 범위로 정리):
  - [x] 리허설 계정(qx17)에 시연 사용자 온보딩 값·신청 기록 2건(과천 S12 「신청 완료」, 공주 「예비」)을 넣고 대본 순서대로 1회 리허설(11/11)
  - [x] 장면별로 대본과 화면이 다른 곳을 표로 정리하고, 대본·공고 목록·데이터 매핑에 반영하거나 고칠 일을 따로 기록(리허설 기록, S15P31A303-693 백로그)
  - [ ] QA 계정 qx10~qx24·시연 계정 qx16을 새 마이그레이션으로 추가하고 README 계정 표를 고친다
  - [ ] 배포 뒤 qx10~qx24에 시연 시작 상태(온보딩 값·신청 기록 2건)를 넣고, 넣은 값과 QA 중에 직접 할 것을 대본에 안내
  - [ ] QA 뒤 되돌리는 방법과 못 되돌리는 것(추가 질문 답, 신청 유형 지정)을 대본에 문서화(초기화 기능은 따로 정함)
  - [ ] 공고 진입 길(달력·검색·필터)이 미정이라는 것과 공고 목록에 지원 가능 여부가 없다는 것을 대본에 적음
  - [ ] 동탄 재추출·공급 배정 결과(-671·-684)를 받아 대본·공고 목록·데이터 매핑과 아티팩트 3개에 반영
  - [ ] 시연 문서 md와 계획서·결과 문서를 커밋하고 MR 생성(머지는 사람이 확인)
  - [ ] 아티팩트 3개를 저장소 문서와 같은 내용으로 갱신(파일 위치 포함)
- 시연 계정(qx16) 최종 점검과 11/12 팀 QA 결과 반영은 S15P31A303-569에서 한다.

## 왜 필요한가

11/18 시연 대본·공고 목록·데이터 매핑이 untracked 초안(`docs/plan/ai/draft-*`)으로만 있다. 팀이 같은 문서를 보고 11/12 QA를 하려면 저장소에 있어야 한다. QA 계정 qx15~qx12은 누가 썼는지 알 수 없고 추가 질문 답·신청 유형 지정을 되돌릴 수 없어서, 빈 계정이 확실한 새 계정 7개(시연 1 + QA 6)가 필요하다. 계정은 회원가입이 없어 마이그레이션으로만 늘릴 수 있다(`db/migration/README.md`).

## 할 일 — 파일 단위

### 계정 (BE)

- `backend/src/main/resources/db/migration/V202611111751__seed_qx16_to_qx24_accounts.sql`(새): -399의 `V202611041030__seed_qa_test_accounts.sql`과 같은 모양.
  - `member`에 qx16~qx24 7개: `kakao_subject = 'test-login:qaNN'`, 민감정보 동의 `2026-11-01`, `login_id`, BCrypt 해시(`$2a$10$`).
  - `member_term_agreement`에 필수 약관 3종(`SERVICE`·`PRIVACY`·`SENSITIVE`) 동의.
  - 온보딩 미완료(`profile_completed_at` NULL)로 시작.
  - 버전은 커밋 직전 develop 최신 마이그레이션보다 뒤로 정한다(11/11 18시 기준 최신 `V202611111500`).
- `backend/src/main/resources/db/migration/README.md`: 계정 표에 qx16(시연)·qx10~qx24(QA) 아이디·비밀번호 행 추가, 「QA용 계정 10개」 문장에 새 파일 언급.
- 비밀번호는 기존처럼 계정마다 `qa-` + 16진 8자리로 새로 만든다. 해시는 백엔드가 쓰는 `BCryptPasswordEncoder`(Spring Security, cost 10)로 만든다(Gradle 캐시의 `spring-security-crypto` jar + `jshell`). 채팅·커밋 메시지에는 비밀번호를 쓰지 않는다.

### 문서

- 시연 문서 4개를 `docs/demo/`(새 폴더, 11/11 결정)로 옮기고 `draft-` 접두를 뗀다. 서로 가리키는 링크와 아티팩트 바닥글의 파일 위치를 새 위치로 고친다.

  | 지금 초안 | 옮길 곳 | 내용 |
  | --- | --- | --- |
  | `docs/plan/ai/draft-demo-scenario-1118.md` | `docs/demo/scenario-1118.md` | 대본, QA·시연 계정, 되돌리기, 진입 길(미정) |
  | `docs/plan/ai/draft-demo-notice-list-1118.md` | `docs/demo/notice-list-1118.md` | 공고 6개와 장면별 쓰임 |
  | `docs/plan/ai/draft-demo-data-requirements.md` | `docs/demo/data-requirements-1118.md` | 요구사항 → DB·코드 매핑 |
  | `docs/plan/ai/draft-demo-rehearsal-1111.md` | `docs/demo/rehearsal-1111.md` | 11/11 리허설 기록과 재현님 결과 확인 |

- `docs/demo/seed-qa-accounts.mjs`(새): QA 계정을 시연 시작 상태로 채우는 Node 스크립트(11/11 결정, 브라우저 입력 대신).
  - 사용: `node docs/demo/seed-qa-accounts.mjs qx10 qx13 …`(기본 주소 `https://oinkoink.kr`, `--base`로 바꿈). 비밀번호는 `db/migration/README.md` 계정 표에서 읽는다. 사용자가 실행한다.
  - 계정마다: 로그인(`POST /api/auth/login`) → 이미 온보딩을 마친 계정이면 건너뜀 → 온보딩 1~8단계(U1)·완료(U2) → 신청 기록 2건(B9로 선택지 찾고 B10, 과천 S12 청년·일반공급·2순위 `SUBMITTED`, 공주 일반·일반공급·3순위 `RESERVE`) → 결과 요약 출력.
  - 값은 대본 「QA 계정에 미리 넣어 두는 것」 표와 같다(qx17 프로필 U3 응답으로 키·지역 코드 `41000`·`41220` 확인). 온보딩 단계 키만 보내므로 추가 질문 칸은 「안 답함」으로 남는다.

- `docs/README.md`: 「시연 문서」 칸에 4개 링크.
- `docs/result/backend/S15P31A303-677-demo-rehearsal.md`: 결과 문서.
- 올리지 않는 초안: `draft-demo-notices-1118.md`(초기 공고 후보 메모, 내용은 공고 목록의 대체 후보에 들어감), `docs/handoff/draft-dongtan-1118-demo-issues.md`(재현님 전달용, -684·-685로 해결). untracked로 남긴다.

### 배포 뒤 (코드 아님)

- MR 머지·개발 서버 배포 뒤 사용자가 `node docs/demo/seed-qa-accounts.mjs qx10 qx13 qx21 qx11 qx23 qx24`을 한 번 실행한다. 로그인이 안 되면(배포 전) 스크립트가 계정별로 알려 준다.
- qx16은 비워 두고 -569에서 같은 스크립트로 세팅한다.

## 검증 — 단계 → 확인 방법

- 마이그레이션 → `backend`에서 `.\gradlew.bat test`(`FlywayMigrationTest`가 모든 마이그레이션을 빈 PostgreSQL에 적용하고 엔티티와 비교, Docker 필요)
- 비밀번호·해시 짝 → 해시를 만든 같은 `BCryptPasswordEncoder.matches`로 7개 모두 `true`
- 문서 → 옮긴 4개 파일 링크가 깨지지 않는지(`git grep "draft-demo"`로 남은 옛 경로 없음), 아티팩트 3개 내용과 md 대조
- 시드 스크립트 → `node --check`. 로컬 `bootTestRun`(localhost:8080)에 QA 계정으로 돌려 온보딩 8단계·완료가 되는지 확인(로컬 DB에 두 공고가 없으면 기록 등록은 실패로 나오는 것까지 확인)
- 배포 뒤 → 스크립트 결과 요약, 한 계정으로 「내 정보」·「신청 관리」 화면 값이 대본 표와 같고 평택송화에 「추가로 확인할 정보 3개」가 뜸
- 문서 전용 부분은 애플리케이션 검사를 하지 않고 결과 문서에 이유를 적는다

## 하지 않을 것

- 반복 QA용 계정 초기화 기능(개발 전용 초기화 API 등) — 방법을 정해 따로 만든다
- S15P31A303-693(임대조건 소득 구분 빈틈)·-685(배정 없는 공고 대체 동작)·-561(월드컵·저장 FE) 구현
- 기존 계정(qx15~qx12·qx001)의 데이터 변경, 서버 DB 직접 수정
- 시연 계정(qx16) 세팅·최종 점검(-569)

## 결정 (11/11)

- 시연 문서 위치: `docs/demo/`(새 폴더). 계획서 폴더에 티켓 키 없는 문서를 섞지 않는다.
- QA 계정 세팅: 시드 스크립트(사용자가 한 번 실행). 브라우저 입력은 계정당 10분이라 뺐다. 이 저장소에서 Claude는 `oinkoink.kr`에 비밀번호로 로그인하지 않는다.
- 계획서·결과 문서 파트: `backend`(코드 변경이 BE 마이그레이션뿐).

## 열린 질문

- 없음
