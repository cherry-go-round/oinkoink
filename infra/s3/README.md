# S3 — 공고 파일 저장소

> 아래는 프로젝트 당시 공고 파일 저장에 사용한 AWS S3 구성 기록이다. AWS EC2 개발 서버는 운영을 종료했다.

ai-worker가 모은 공고 원문(PDF·HWP·첨부), HWP를 바꾼 PDF, 파싱 결과, 게시 페이지 스냅샷, 처리 기록을 보관하는 개발용 버킷. 앱 사용자는 backend가 발급한 **만료 있는 서명 URL**로만 파일을 연다.

```
ai-worker ──(넣기·꺼내기, 키: oinkoink-ai-worker)──► S3 버킷 oinkoink-dev-notice-files
backend ───(꺼내기만, 키: oinkoink-backend)──────────►    ├─ 퍼블릭 접근 전부 차단
   └─ 서명 URL(몇 분짜리) ──► 📱 앱에서 PDF 열기          └─ 누구에게도 삭제 권한 없음
```

## 설정값

| 항목 | 값 | 이유 |
| --- | --- | --- |
| 계정·리전 | 팀 AWS 계정(AWS Organizations 멤버 계정), `ap-northeast-2`(서울) | 개발 서버와 같은 리전 |
| 버킷 | `oinkoink-dev-notice-files` | 개발 전용. 운영 버킷은 출시 때 같은 규칙으로 따로 만든다 |
| 퍼블릭 액세스 | "모든 퍼블릭 액세스 차단" 켬(4개 모두) | 파일 주소만 알아도 열리면 안 된다 |
| 객체 소유권 | ACL 비활성화(기본값) | 권한은 IAM 정책으로만 |
| 암호화 | SSE-S3(기본값) | 추가 키 관리 없이 저장 시 암호화 |
| 버전 관리 | 끔 | 삭제 권한이 아무에게도 없고, 키가 내용 해시라 덮어쓰기도 거의 없다 |
| CORS | `GET`·`HEAD`만, 출처 `*`, 요청 헤더 `Range`(아래 "처음 만들기" 6번) | 앱 WebView·웹의 pdf.js가 서명 URL로 PDF를 직접 받는다. 쿠키 없이 서명 URL로만 받으므로 `*`여도 접근 범위는 그대로다 |

**환경 분리**: dev와 운영을 같은 버킷의 `dev/`·`prod/` 접두사로 나누지 않고 버킷을 따로 둔다. 권한 실수 한 번에 운영 파일까지 닿지 않게 하기 위해서다. `test/`는 dev 버킷에만 둔다.

## 경로 규칙

AI 담당과 맞춘 규칙(10/27). 키 이름은 AI 저장 코드(`ai/src/oinkoink_ai/store/`)가 이 규칙대로 만든다.

| 접두사 | 내용 | 키 | 이유 |
| --- | --- | --- | --- |
| `raw/` | 공고문 PDF·HWP·별표·Q&A·주택목록·양식 등 원본 | `raw/{content_hash}.{확장자}` | 같은 파일은 한 번만 저장 |
| `converted/` | HWP를 바꾼 PDF(근거 화면 표시용) | `converted/{원본 content_hash}.pdf` | 원본과 1:1, 다시 변환하지 않음 |
| `parsed/` | Upstage 파싱 결과 | `parsed/{content_hash}/…` | 같은 파일이 다른 공고에 다시 올라와도 재사용 |
| `snapshot/` | 게시 페이지 스냅샷 | `snapshot/{기관}/{공고번호}/{수집시각}.html` | 같은 게시글의 시점별 비교로 정정 감지 |
| `runs/` | 공고별 추출·검증 처리 기록 | `runs/{notice_version_id}/{rule_revision}/…` | 다시 처리해도 덮어쓰지 않음 |
| `llm/` | GMS 응답 기록 | `llm/{request_hash}.json` | 멈춘 공고를 다시 처리해도 끝난 묶음은 다시 과금하지 않음. 공개 공고문을 구조화한 출력이라 개인정보 없음 |
| `test/` | 연결 확인·개발 시험용 | 자유 | dev 버킷에만 있음 |

옛 공고 버전의 판정 근거가 옛 파일을 가리키므로 **파일은 지우지 않는다.** 그래서 두 키 모두 삭제 권한이 없다. 정말 지워야 하면 콘솔에서 관리자가 지운다.

## 권한

| IAM 사용자 | 정책 파일 | 허용 | 허용하지 않음 |
| --- | --- | --- | --- |
| `oinkoink-ai-worker` | [`policies/ai-worker.json`](policies/ai-worker.json) | 7개 접두사 목록 보기·읽기·쓰기 | 삭제, 버킷 설정 변경 |
| `oinkoink-backend` | [`policies/backend.json`](policies/backend.json) | `raw/`·`converted/`·`snapshot/`·`test/` 읽기(서명 URL 발급에 필요) | 쓰기, 삭제, 목록, `parsed/`·`runs/`(AI 내부 처리물) |

- backend가 `parsed/`·`runs/`도 읽어야 하면 `backend.json`의 `Resource`에 한 줄 추가하고 콘솔 정책도 같이 고친다.
- EC2 역할(IAM Role) 대신 사용자별 액세스 키를 쓴다. 서버 한 대에 backend·ai-worker가 같이 있어 컨테이너별로 권한을 나누려면 키가 따로 있어야 한다.

## 접근 키 보관

키는 **저장소·채팅·Notion에 절대 남기지 않고** 개발 서버의 아래 파일에만 둔다.

| 파일 | 쓰는 컨테이너 | 연결 |
| --- | --- | --- |
| `/opt/oinkoink/env/backend.env` | backend | `infra/deploy/compose.yaml`의 `env_file` (DB 정보도 함께 있어 없으면 배포가 실패한다) |
| `/opt/oinkoink/env/ai-worker.env` | ai-worker | S15P31A303-177에서 같은 방식으로 연결 |

파일 내용(값만 각 사용자 것으로):

```bash
AWS_REGION=ap-northeast-2
AWS_ACCESS_KEY_ID=<그 사용자의 액세스 키 ID>
AWS_SECRET_ACCESS_KEY=<그 사용자의 비밀 액세스 키>
S3_BUCKET=oinkoink-dev-notice-files
```

- 이름은 AWS SDK 기본값이라 Java·Python 모두 코드에 키를 적지 않고 그대로 읽는다.
- 권한: 소유자 `ubuntu`, 그룹 `gitlab-runner`, `640`. 자동 배포(`deploy-backend`)는 `gitlab-runner` 사용자로 `docker compose`를 실행하고, compose는 env 파일을 실행한 사용자 권한으로 읽는다. 그룹 읽기가 없으면 배포가 `permission denied`로 실패한다. 그 밖의 사용자는 읽지 못한다.
- backend 컨테이너에는 다음 배포(또는 `docker compose up -d`) 때 들어간다.

## 처음 만들기 (AWS 콘솔, 사람이 한다)

1. **버킷**: S3 → 버킷 만들기 → 버킷 유형 **범용**, 네임스페이스 **글로벌**(계정 리전 네임스페이스를 고르면 이름 뒤에 꼬리표가 붙어 정책 파일과 달라진다), 이름 `oinkoink-dev-notice-files`, 리전 `아시아 태평양(서울) ap-northeast-2` → 위 설정값대로(퍼블릭 액세스 차단 4개 모두 체크, 버전 관리 비활성화, 암호화 SSE-S3, 버킷 키는 기본값) → 만들기.
   - `explicit deny in a service control policy`로 막히면 조직의 리전 제한 SCP 때문이다. 조직 **관리 계정**에서 Organizations → 정책 → 서비스 제어 정책 → `AdvancedModeRegionRestrictionSecurityControlPolicy`의 `RegionFloor` 허용 리전 목록(`aws:RequestedRegion`)에 `ap-northeast-2`를 추가한다. 멤버 계정의 관리자 권한으로는 고칠 수 없다.
2. **정책 2개**: IAM → 정책 → 정책 생성 → JSON 탭에 `policies/ai-worker.json` 내용을 붙여 넣기 → 이름 `oinkoink-dev-s3-ai-worker`. 같은 방법으로 `backend.json` → `oinkoink-dev-s3-backend`.
3. **사용자 2개**: IAM → 사용자 → 사용자 생성 → `oinkoink-ai-worker`(콘솔 접근 끔) → 권한: 정책 직접 연결 → `oinkoink-dev-s3-ai-worker`. 같은 방법으로 `oinkoink-backend` ↔ `oinkoink-dev-s3-backend`.
4. **액세스 키**: 각 사용자 → 보안 자격 증명 → 액세스 키 만들기 → 용도 "AWS 외부에서 실행되는 애플리케이션" → 키 ID·비밀 키를 바로 서버 env 파일에 적는다(비밀 키는 이 화면에서 한 번만 보인다).
5. **서버 env 파일**: 개발 서버에서

   ```bash
   sudo mkdir -p /opt/oinkoink/env
   sudo nano /opt/oinkoink/env/ai-worker.env   # 위 형식, oinkoink-ai-worker 키
   sudo nano /opt/oinkoink/env/backend.env     # 위 형식, oinkoink-backend 키
   sudo chown ubuntu:gitlab-runner /opt/oinkoink/env/*.env && sudo chmod 640 /opt/oinkoink/env/*.env
   ```

   값에 `<` `>`·따옴표·띄어쓰기를 넣지 않는다. 키 값을 화면에 띄우지 않고 길이만 확인한다(액세스 키 20, 비밀 키 40이면 정상).

   ```bash
   sudo awk -F= '{ printf "%s 길이=%d\n", $1, length($2) }' /opt/oinkoink/env/*.env
   ```

6. **CORS**: 버킷 → 권한 → CORS(Cross-origin 리소스 공유) → 편집 → 아래 내용을 붙여 넣기 → 변경 사항 저장. 운영 버킷에도 같은 값을 넣는다.

   ```json
   [
     {
       "AllowedMethods": ["GET", "HEAD"],
       "AllowedOrigins": ["*"],
       "AllowedHeaders": ["Range"],
       "ExposeHeaders": ["Accept-Ranges", "Content-Range", "Content-Length", "ETag"],
       "MaxAgeSeconds": 3000
     }
   ]
   ```

   - 앱 WebView는 출처가 정해져 있지 않을 수 있어(`null` 등) 출처를 `*`로 둔다. CORS는 브라우저가 응답을 읽어도 되는지만 정한다. 퍼블릭 차단은 그대로라 서명 URL이 없으면 403이다.
   - `Range`·`Content-Range`·`Accept-Ranges`는 pdf.js가 큰 PDF를 나눠 받을 때 쓴다.
   - 실제로 막아야 할 곳은 서명 URL을 발급하는 backend다(로그인 확인, 요청 수 제한, 짧은 만료).

## 확인 (개발 서버에서)

서버에 AWS CLI를 설치하지 않고 컨테이너로 확인한다.

```bash
# 준비: "awscli <키 이름> <aws 명령>" 으로 그 키를 써서 AWS CLI를 실행하는 함수
awscli() { docker run --rm --env-file "/opt/oinkoink/env/$1.env" -v /tmp/s3check:/data amazon/aws-cli:2.38.5 "${@:2}"; }
B=oinkoink-dev-notice-files
mkdir -p /tmp/s3check && echo "oinkoink s3 check" > /tmp/s3check/hello.txt

# 1. ai-worker 키로 올리기 → "upload: ..." 가 나오면 성공
awscli ai-worker s3 cp /data/hello.txt s3://$B/test/hello.txt

# 2. backend 키로 올리기 → AccessDenied 가 나와야 정상(쓰기 금지)
awscli backend s3 cp /data/hello.txt s3://$B/test/hello2.txt

# 3. ai-worker 키로 지우기 → AccessDenied 가 나와야 정상(삭제 금지)
awscli ai-worker s3 rm s3://$B/test/hello.txt

# 4. backend 키로 5분짜리 서명 URL 만들기 → 나온 주소를 브라우저에서 열면 "oinkoink s3 check"
awscli backend s3 presign s3://$B/test/hello.txt --expires-in 300

# 5. 서명 없는 주소 → 403 이 나와야 정상(퍼블릭 차단)
curl -s -o /dev/null -w "%{http_code}\n" https://$B.s3.ap-northeast-2.amazonaws.com/test/hello.txt

# 6. CORS 사전 요청 → 200 과 "Access-Control-Allow-Origin: *" 가 나와야 정상(설정 전에는 403)
curl -s -o /dev/null -D - -X OPTIONS -H "Origin: https://oinkoink.kr" -H "Access-Control-Request-Method: GET" -H "Access-Control-Request-Headers: Range" https://$B.s3.ap-northeast-2.amazonaws.com/test/hello.txt
```

6번은 키가 필요 없어 개발 서버가 아닌 곳에서도 확인할 수 있다(Windows PowerShell에서는 `curl` 대신 `curl.exe`, `/dev/null` 대신 `NUL`).

5분이 지난 뒤 4번 주소를 다시 열면 만료 오류(`Request has expired`)가 나와야 한다.

확인용 `test/hello.txt`는 삭제 권한이 없으므로 콘솔에서 지운다(지우지 않아도 dev 버킷이라 문제는 없다).

## 키가 유출됐거나 바꿀 때

1. IAM → 해당 사용자 → 보안 자격 증명 → 새 액세스 키 만들기.
2. 서버 env 파일의 값을 새 키로 바꾸고 해당 컨테이너를 다시 띄운다(`docker compose up -d`).
3. 옛 키를 **비활성화** → 문제없으면 삭제.
4. 저장소에 실수로 커밋했다면 키 교체가 먼저다. 커밋 기록에서 지워도 이미 복제됐을 수 있다.

## DB 백업 버킷 (S15P31A303-288)

개발 서버 DB 백업(`infra/db/backup.sh`)을 서버 밖에 한 벌 더 둔다. 서버가 통째로 망가져도 복원할 수 있게 하기 위해서다. 백업 방법·복원은 `infra/db/README.md` "백업"을 본다.

```
서버 cron(매일 04:00) ──(올리기만, 키: oinkoink-db-backup)──► S3 버킷 oinkoink-dev-db-backup/daily/
                                                                 └─ 30일 지나면 수명 주기 규칙이 삭제
```

공고 파일 버킷에 섞지 않는다. 덤프에는 회원 정보가 들어가고, 공고 버킷은 "지우지 않는다" 규칙이라 30일 삭제와 맞지 않으며, backend·ai-worker 키가 백업에 닿지 않게 하기 위해서다.

| 항목 | 값 | 이유 |
| --- | --- | --- |
| 버킷 | `oinkoink-dev-db-backup` | 공고 파일 버킷과 분리 |
| 퍼블릭 액세스·객체 소유권·암호화 | 공고 버킷과 같음(차단 4개, ACL 비활성화, SSE-S3) | |
| 버전 관리 | 끔 | 파일 이름에 날짜·시각이 들어가 덮어쓰지 않는다 |
| 수명 주기 규칙 | `daily/` 접두사, 현재 버전 객체 만료 30일 | 오래된 백업을 사람 손 없이 지운다 |
| IAM 사용자 | `oinkoink-db-backup`, 정책 [`policies/db-backup.json`](policies/db-backup.json) | `daily/`에 **올리기만**. 읽기·목록·삭제 없음 |
| 키 파일 | 서버 `/opt/oinkoink/env/db-backup.env` | 형식은 위 "접근 키 보관"과 같다(`S3_BUCKET` 줄은 없어도 된다) |
| 키 파일 권한 | 소유자 `ubuntu`, `600` | cron은 `ubuntu`로 돈다. 자동 배포(`gitlab-runner`)는 읽을 필요가 없다 |

서버가 털려도 이 키로는 백업을 읽거나 지울 수 없다. 백업을 내려받는 일(복원)은 콘솔에서 관리자가 한다.

### 처음 만들기 (AWS 콘솔, 사람이 한다)

1. **버킷**: 위 "처음 만들기" 1번과 같은 방법으로 이름만 `oinkoink-dev-db-backup`.
2. **수명 주기 규칙**: 버킷 → 관리 → 수명 주기 규칙 생성 → 이름 `expire-daily-30d`, 범위 "필터 사용" → 접두사 `daily/` → 작업 "객체의 현재 버전 만료" 체크 → 객체 생성 후 일수 `30` → 생성.
3. **정책**: IAM → 정책 → 정책 생성 → JSON 탭에 `policies/db-backup.json` 내용 → 이름 `oinkoink-dev-s3-db-backup`.
4. **사용자**: IAM → 사용자 생성 → `oinkoink-db-backup`(콘솔 접근 끔) → 정책 직접 연결 → `oinkoink-dev-s3-db-backup`.
5. **액세스 키**: 위 "처음 만들기" 4번과 같다.
6. **서버 env 파일**:

   ```bash
   sudo nano /opt/oinkoink/env/db-backup.env   # AWS_REGION·AWS_ACCESS_KEY_ID·AWS_SECRET_ACCESS_KEY 세 줄
   sudo chown ubuntu:ubuntu /opt/oinkoink/env/db-backup.env && sudo chmod 600 /opt/oinkoink/env/db-backup.env
   sudo awk -F= '{ printf "%s 길이=%d\n", $1, length($2) }' /opt/oinkoink/env/db-backup.env
   ```

### 확인 (개발 서버에서)

위 "확인"의 `awscli` 함수를 그대로 쓴다.

```bash
mkdir -p /tmp/s3check && echo "oinkoink backup check" > /tmp/s3check/hello.txt

# 1. 올리기 → 아무것도 안 나오거나 "upload: ..." 면 성공
awscli db-backup s3 cp /data/hello.txt s3://oinkoink-dev-db-backup/daily/hello.txt

# 2. 목록·내려받기·삭제 → 모두 AccessDenied 가 나와야 정상
awscli db-backup s3 ls s3://oinkoink-dev-db-backup/daily/
awscli db-backup s3 cp s3://oinkoink-dev-db-backup/daily/hello.txt /data/back.txt
awscli db-backup s3 rm s3://oinkoink-dev-db-backup/daily/hello.txt

# 3. 공고 버킷에 올리기 → AccessDenied 가 나와야 정상
awscli db-backup s3 cp /data/hello.txt s3://oinkoink-dev-notice-files/test/hello3.txt
```

`daily/hello.txt`는 30일 뒤 수명 주기 규칙이 지운다.
