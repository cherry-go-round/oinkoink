# S15P31A303-857 — 최종 제출물 DB 덤프·시연 시나리오 정리와 포팅 매뉴얼 보강

## 티켓·완료 기준

- 티켓: [S15P31A303-857](https://ssafy.atlassian.net/browse/S15P31A303-857)
- 브랜치: `docs/S15P31A303-857-final-deliverables`
- 완료 기준:
  - [ ] 포팅 매뉴얼에 IDE 버전, JVM·웹서버(Nginx)·WAS(내장 Tomcat, uvicorn) 종류·설정 값·버전을 넣는다
  - [ ] 포팅 매뉴얼에 DB 접속 정보·계정·프로퍼티가 정의된 파일 목록을 넣는다
  - [ ] 외부 서비스별 가입·활용에 필요한 정보를 보강한다
  - [ ] 회원 개인정보를 뺀 DB 덤프 최신본을 `exec/`에 넣는다(스키마 전체 + 공고·주택 데이터 + QA·시연 계정)
  - [ ] `docs/demo/scenario-1118.md`를 바탕으로 화면별·클릭 위치별 시연 시나리오 `exec/` 문서를 만든다
  - [ ] 비밀값·실제 가입자 정보가 들어가지 않았는지 확인한다
  - [ ] 리뷰와 develop Merge, 결과 문서 작성

## 왜 필요한가

SSAFY 최종 제출물은 네 가지를 요구한다.

1. GitLab 클론 후 빌드·배포 문서(JVM·웹서버·WAS·IDE 버전, 빌드 환경 변수, 배포 특이사항, DB 접속 정보·프로퍼티 파일 목록)
2. 외부 서비스 문서(가입·활용 정보)
3. DB 덤프 최신본
4. 시연 시나리오(화면별·클릭 위치별 상세)

S15P31A303-853의 `exec/포팅메뉴얼.md`가 1·2번 대부분을 담았다. 빠진 것은 IDE·WAS 버전, 프로퍼티 파일 목록, 가입 정보이고, 3·4번은 아예 없다.

## 할 일 — 파일 단위

- `exec/포팅메뉴얼.md`(수정)
  - 2장: IDE 버전 표를 추가한다(팀에서 받은 값). JVM 설정 `-XX:MaxRAMPercentage=75.0`(`backend/Dockerfile`)을 적는다. WAS로 Spring Boot 내장 Tomcat 버전(Gradle 의존성에서 확인), AI 서버 uvicorn 버전(`ai/uv.lock`)을 적는다. 웹서버 Nginx 주요 설정 값(요청 제한·업로드 크기·프록시 대상)을 적는다.
  - 4장 또는 9장: 프로퍼티·설정 파일 목록 표를 추가한다. 파일, 담는 내용, 저장소에 있는지 서버에만 있는지를 적는다.
    - 대상: `backend/src/main/resources/application.yml`, `application-test.yml`, 각 `.env.example`, 서버 env 파일, compose 파일, `frontend/eas.json`·`app.json`·`google-services.json`
  - 10장: 외부 서비스마다 "가입·발급 방법" 칸을 추가한다. 어디서 가입하고, 무엇을 발급하고, 어디에 등록하는지 적는다.
  - 9·11장: 아래 덤프 파일과 시연 시나리오 문서로 가는 안내를 추가한다.
- `exec/oinkoink-dump-<날짜>.sql`(새 파일): 회원 개인정보를 뺀 DB 덤프.
  - 만드는 순서(서버에서 사람이 실행, 명령은 내가 준비한다)
    1. 운영 DB를 `pg_dump`한다. 운영 DB는 읽기만 한다.
    2. 같은 버전(`postgres:18.6`)의 임시 컨테이너를 네트워크·포트 없이 띄워 복원한다.
    3. 임시 DB에서 실제 가입자를 지운다.
       - `member` 중 `login_id`가 없는 행(카카오 가입자)을 지운다. 회원 FK는 `ON DELETE CASCADE`라 연결된 프로필·신청 기록·찜이 같이 지워진다.
       - `refresh_token`, `push_device`, `push_delivery`, `push_delivery_event`는 QA 계정 것도 비운다.
    4. 남은 회원이 QA·시연 계정(`qx001`, `qx15`~`qx26`)뿐인지, 회원을 가리키는 테이블에 고아 행이 없는지 확인한다.
    5. `pg_dump --no-owner --no-privileges` 평문 SQL로 뽑는다. 다른 서버의 다른 계정으로도 복원되게 하기 위해서다.
    6. 임시 컨테이너와 중간 파일을 지운다.
  - 복원 방법은 매뉴얼 9장에 적는다.
- `exec/시연시나리오.md`(새 파일): `docs/demo/scenario-1118.md`의 "> 화면:" 지시를 단계표로 바꾼다.
  - 표 칸: 단계 / 화면 / 누를 곳(화면 안 위치) / 나오는 결과.
  - 발표 대사는 빼고, 시작 전 준비(계정 qx16, 시드 상태)와 공고 목록을 앞에 둔다.
  - 버튼·탭 이름은 `frontend/` 코드의 실제 문구와 대조한다.
- `docs/result/infra/S15P31A303-857-final-deliverables.md`(새 파일): 결과 문서.

## 검증 — 단계 → 확인 방법

- 버전 값 → `backend/Dockerfile`, `ai/uv.lock`, Gradle 의존성(`./gradlew dependencyInsight --dependency tomcat-embed-core` 또는 lock·캐시)과 대조한다.
- 덤프에 실제 가입자가 없는지 → 임시 DB에서 `SELECT count(*) FROM housing.member WHERE login_id IS NULL` = 0을 확인한다. 덤프 파일에서도 `member` 데이터 행의 `login_id`가 모두 `qx001`·`qa..`인지 grep으로 확인한다.
- 덤프가 복원되는지 → 로컬 빈 `postgres:18.6` 컨테이너에 `psql -f`로 복원해 오류가 없고, 공고 수와 QA 계정 수가 서버와 같은지 본다.
- 비밀값이 없는지 → 매뉴얼·시나리오·덤프에서 `password|secret|token|key`를 grep한다. 덤프의 `password_hash`는 QA 계정 bcrypt 해시뿐인지 본다(평문은 이미 migration README에 공개돼 있다).
- 시나리오 문구 → 각 단계의 버튼·탭 이름을 `frontend/`에서 grep해 실제로 있는지 본다.
- 문서 전용 변경이므로 FE·BE·AI 빌드·테스트는 하지 않고, 그 이유를 결과 문서에 적는다.

## 하지 않을 것

- 운영 DB의 데이터를 바꾸지 않는다. 지우는 작업은 임시 컨테이너에서만 한다.
- 실제 가입자 정보, 푸시 토큰, 리프레시 토큰을 덤프에 넣지 않는다.
- 시연 시나리오에 스크린샷은 넣지 않는다(텍스트 단계표만).
- `docs/demo/scenario-1118.md` 원본은 고치지 않는다.
- 코드·설정·CI는 바꾸지 않는다. 덤프 추출용 스크립트를 저장소에 추가하지 않고, 명령은 결과 문서에 남긴다.

## 열린 질문

- IDE와 버전: 팀에서 실제로 쓴 IDE와 버전을 알려 주세요(예: IntelliJ IDEA 2026.x, VS Code 1.x, Android Studio, PyCharm 등).
- 덤프 크기: 공고 원문 응답 테이블(`notice_source_response` 등) 때문에 파일이 클 수 있습니다. 수십 MB를 넘으면 `.sql.gz`로 압축할지, 그 테이블 데이터는 빼고 스키마만 둘지 그때 정하겠습니다.
- 서버 작업: 덤프 명령은 서버에 SSH로 들어가서 직접 실행해 주셔야 합니다. 명령은 계획 확인 후에 단계별로 드리겠습니다.
