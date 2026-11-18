# S15P31A303-857 — 최종 제출물 DB 덤프·시연 시나리오 정리와 포팅 매뉴얼 보강

## 1. 머리말

- 티켓: [S15P31A303-857](https://ssafy.atlassian.net/browse/S15P31A303-857)
- 브랜치: `docs/S15P31A303-857-final-deliverables`
- 계획서: [S15P31A303-857-final-deliverables.md](../../plan/infra/S15P31A303-857-final-deliverables.md)
- 한 줄 요약: SSAFY 최종 제출물 요구 4가지에 맞춰 `exec/`를 채웠다. 포팅 매뉴얼을 보강하고, 회원 개인정보를 뺀 DB 덤프와 화면별 시연 시나리오를 새로 넣었다.

## 2. 구조

| 파일 | 변경 | SSAFY 요구 |
| --- | --- | --- |
| `exec/포팅메뉴얼.md` | 수정 | 1. 빌드·배포 문서, 2. 외부 서비스 문서 |
| `exec/oinkoink-dump-20261118.sql.gz` | 새 파일(15MB) | 3. DB 덤프 최신본 |
| `exec/시연시나리오.md` | 새 파일 | 4. 시연 시나리오 |
| `docs/plan/infra/S15P31A303-857-final-deliverables.md` | 새 파일 | 계획서 |
| `docs/result/infra/S15P31A303-857-final-deliverables.md` | 새 파일 | 이 문서 |

코드·설정·CI는 바꾸지 않았다.

## 3. 코드 — 문서 구성과 이유

### 포팅 매뉴얼 보강

- **2장 「JVM · WAS · 웹서버」 표**
  - JVM: Temurin 25와 `-XX:MaxRAMPercentage=75.0`
  - WAS: 내장 Tomcat 11.0.27. Spring Boot 4.1.2 BOM 값이고, `build.gradle`에서 바꾸지 않는다.
  - ASGI 서버: uvicorn 0.54.0, worker 2. 버전은 `ai/uv.lock`에서 가져왔다.
  - 웹서버: Nginx 주요 설정 값
  - 각 값의 설정 위치를 함께 적었다.
- **2장 「IDE」 표**: 처음에는 칸만 만들고 `<...>`로 비워 두었고, `docs/S15P31A303-857-remove-ide-table`에서 한 번 뺐다. 이후 `docs/S15P31A303-857-ide-versions`에서 아래 근거로 다시 넣었다.
  - IntelliJ IDEA 2024.3.2.2: `docs/plan/backend/S15P31A303-169-jspecify-null-contracts.md`에 적힌 백엔드 개발 PC 버전. 그 뒤에 업데이트했을 수 있다.
  - Visual Studio Code 1.146.0, Android Studio 2026.2.2: 작업 PC에서 `code --version`과 설치 폴더의 `product-info.json`(`AndroidStudio2026.2.2`)으로 확인한 값. 다른 팀원의 버전과 다를 수 있다.
  - AI 파트(Python)가 쓴 IDE는 기록이 없어 넣지 않았다.
- **9장 「계정·프로퍼티가 정의된 파일 목록」**
  - SSAFY 요구 1-4)에 맞춰 저장소 파일과 서버 env 파일을 나눠 적었다.
  - `application.yml`에는 DB 접속 정보가 없고, 서버 `backend.env`로 들어간다는 점을 밝혔다.
- **9장 「DB 덤프」**: 덤프에 담긴 것과 뺀 것, 로컬 compose에 복원하는 순서, 앱 계정을 나눠 쓰는 서버에 복원할 때의 주의를 적었다.
- **10.1 「가입·발급 방법」**
  - 외부 서비스마다 가입·발급 절차와 키를 넣는 곳을 적었다.
  - 근거는 `infra/deploy/README.md`, `frontend/README.md`, `ai/.env.example`, `ai/src/oinkoink_ai/geo/README.md`, AI 코드의 API 주소다.
- **11장**: 시연 시나리오 문서와 DB 덤프로 가는 안내를 넣었다.

### DB 덤프

운영 DB는 읽기만 하고, 삭제는 네트워크가 없는(`--network none`) 임시 컨테이너에서만 했다.

1. 운영 DB를 `pg_dump -Fc`로 덤프했다(18MB).
2. 임시 컨테이너 `postgres:18.6`에 `--no-owner --no-privileges`로 복원했다.
3. 아이디가 `qx001`·`qx15`~`qx26`이 아닌 회원을 지웠다. 회원 FK 19개가 모두 `ON DELETE CASCADE`라 프로필·신청 기록·찜·답변이 같이 지워진다.
4. `push_delivery_event`, `push_delivery`, `push_device`, `refresh_token`을 비웠다.
5. 남은 회원과 고아 행을 확인했다.
6. `pg_dump --no-owner --no-privileges`로 평문 SQL을 뽑고 `gzip -9`로 압축했다. 117MB가 15MB로 줄었다.
7. PC로 옮기고 서버의 작업 폴더와 임시 컨테이너를 지웠다.

결정과 그 이유:

- **회원 개인정보 제외**: 덤프는 저장소에 올라가 이력에 영원히 남는다. 실제 가입자 정보는 넣지 않기로 사용자와 정했다.
- **아이디 이름으로 남길 회원을 고름**: 아이디로 가입하는 화면이 생겨 `login_id` 유무만으로는 QA 계정을 가려낼 수 없다. 그래서 아이디가 `^(qx001|qa[0-9]{2})$`에 맞는 회원만 남겼다.
- **gzip 압축**: 평문 117MB는 GitLab 파일 크기 제한과 저장소 크기에 부담이 된다. 압축해도 내용은 같다(사용자 결정).
- **소유자·권한 문장 제외**: 다른 서버의 다른 계정으로도 복원되게 하기 위해서다. 대신 앱 계정을 나눠 쓸 때 권한을 따로 맞춰야 한다는 점을 매뉴얼에 적었다.

진행 중에 한 번 다시 만들었다. 처음에는 사용자가 서버에서 직접 만들었는데, PC로 옮기기 전에 서버 정리 명령이 먼저 실행돼 파일이 지워졌다. 그래서 같은 절차를 SSH로 다시 실행했다. 두 번 모두 결과(회원 41명, 고아 행 0)는 같았다.

### 시연 시나리오

- `docs/demo/scenario-1118.md`의 "> 화면:" 지시를 3개 장, 29단계의 표(단계/화면/누를 곳/나오는 결과)로 바꿨다. 앞에는 시작 전 준비(설치·로그인·시드)와 시연 사용자 정보를 두었다.
- 발표 대사는 뺐다. SSAFY 요구가 "화면별·실행별 상세 설명"이기 때문이다.
- 버튼·탭 문구는 `frontend/src` 코드와 대조했다. 대본 이후 바뀐 문구는 코드 기준으로 고쳤다.
  - 「아이디로 시작하기」
  - 하단 탭 「공고」(대본은 「목록」)
  - 찜 뒤 팝업 「주택 이상형 월드컵 하기」
  - 월드컵 끝 「이 주택으로 정하기」(대본은 「저장하기」)

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| Spring Boot 4.1.2 BOM(`spring-boot-dependencies-4.1.2.pom`)의 `tomcat.version` | `11.0.27` |
| `ai/uv.lock`의 uvicorn·fastapi·starlette | 0.54.0 · 0.162.0 · 1.9.0 |
| 마이그레이션 SQL에서 `housing.member`를 가리키는 FK의 `ON DELETE` | 19개 모두 `CASCADE` |
| 임시 DB 정리 뒤 회원 조회 | `member_count=41`, `kakao_only=0`, 아이디는 `qx15`~`qx26`, `qx001`뿐 |
| `member_id` 칸이 있는 모든 테이블의 고아 행 검사 | `orphan tables=0` |
| 제출용 SQL에서 `grep -c ExponentPushToken` | `0` |
| 서버 파일과 PC로 옮긴 파일의 `sha256sum` | 같음(`e23c82f1…a404747e`) |
| PC의 빈 `postgres:18.6`에 `gunzip -c … \| psql -v ON_ERROR_STOP=1` | 오류 없이 복원(exit 0). 회원 41·카카오 0·공고 117·모집단위 1,138·푸시 기기 0·리프레시 토큰 0. `housing` 테이블 51개, `public.flyway_schema_history` 있음 |
| 서버 정리 확인 | `/home/ubuntu/dump-857` 없음, `dump857` 컨테이너 0개. PC 검증용 컨테이너도 지움 |
| 시나리오의 버튼·탭 문구 `grep`(`frontend/src`) | 하단 탭 5개, 「아이디로 로그인」, 「정보 N개 더 입력하기」, 「잘 모르겠어요, 넘어갈게요」, 「신청하러 가기」, 「완료」, 「주택 이상형 월드컵 하기」, 「이 주택으로 정하기」, 「진행 단계 수정」, 「서류 체크」, 「중복신청 안내」, 「앞으로 영향」, 주택 탭 「주택」이 코드에 있다 |
| `git diff --numstat`(덤프) | `- -`(바이너리로 처리, 줄바꿈 변환 없음) |
| `git diff --check` | 공백 오류 없음 |

- 생략 항목과 이유
  - 문서·데이터 파일만 바뀌어 FE·BE·AI 빌드·테스트는 실행하지 않았다.
  - 시연 시나리오는 앱을 직접 눌러 보며 확인하지 않았다. 문구만 코드와 대조했다.
  - 덤프를 복원한 DB로 백엔드를 띄워 보지는 않았다.
- 최신 기준 브랜치 반영: `origin/develop`(`8d768d3d`)에서 브랜치를 만들었다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 없다. IDE 버전은 후속 브랜치 `docs/S15P31A303-857-ide-versions`에서 넣었다(위 근거·한계 참고).
- 남은 작업·위험
  - 덤프 15MB가 저장소 이력에 영구히 남는다. 다시 뽑아 교체하면 이력이 그만큼 더 늘어난다.
  - 시연 시나리오의 「근거」 버튼 위치, 지역 필터 조작 같은 세부 동작은 대본 기준이다. 앱이 바뀌면 다를 수 있다.
  - 덤프 속 QA 계정의 상태(찜·신청 기록·추가 질문 답)는 11/18 아침 서버 그대로다. 시연을 처음부터 하려면 시드 스크립트로 계정 상태를 다시 맞춰야 할 수 있다.
- 전달 상태: 본 작업은 !644, 빈 IDE 표 삭제는 !645로 develop에 머지됐다. IDE 버전 추가(`docs/S15P31A303-857-ide-versions`)는 별도 MR로 올린다.
