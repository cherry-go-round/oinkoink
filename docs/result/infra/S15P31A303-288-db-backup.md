# S15P31A303-288 — 개발 서버 DB 자동 백업 구성

## 1. 머리말

- 티켓: [S15P31A303-288](https://ssafy.atlassian.net/browse/S15P31A303-288)
- 브랜치: `chore/S15P31A303-288-db-backup`
- 계획서: [S15P31A303-288-db-backup.md](../../plan/infra/S15P31A303-288-db-backup.md)
- 한 줄 요약: 서버 cron이 매일 04:00에 `pg_dump`로 DB를 떠서 서버 디스크(7일)와 S3 별도 버킷(30일)에 두는 스크립트와 설치·확인·복원 안내를 만들었다. 서버 설치와 AWS 콘솔 작업은 머지 후 사람이 한다.

## 2. 구조

- `infra/db/backup.sh`(신규, 실행 권한 755): 백업 스크립트. 서버 `/opt/oinkoink/db/backup.sh`로 복사해 쓴다.
- `infra/s3/policies/db-backup.json`(신규): 업로드 전용 IAM 정책.
- `infra/db/README.md`: "백업" 절을 다시 썼다. 설정 표, 처음 설치(cron 포함), 백업 확인(임시 DB 복원·행 수 비교), 서버 DB 복원, S3에서 꺼내기.
- `infra/s3/README.md`: "DB 백업 버킷" 절 추가. 버킷·수명 주기 규칙·IAM 사용자·키 파일, 콘솔 작업 순서, 권한 확인.

## 3. 코드

- **순서**: `pg_dump` → 서버 디스크 저장 → S3 업로드 → 서버의 7일 지난 파일 삭제. 업로드가 실패하면 삭제 전에 멈춰, 서버에 있는 백업은 줄지 않는다.
- **반쪽 파일 방지**: 숨김 이름(`.이름.part`)으로 쓰고, 끝까지 성공하고 크기가 0이 아닐 때만 진짜 이름으로 바꾼다. 실패하면 `EXIT` trap이 지운다. `ERR` trap이 로그에 `실패 (줄 N)`을 남긴다.
- **비밀값 없음**: `docker exec oinkoink-postgres`로 컨테이너 안에서 접속하면 비밀번호가 필요 없다. 계정·DB 이름은 컨테이너의 `POSTGRES_USER`·`POSTGRES_DB`를 그대로 쓴다.
- **S3 업로드**: `amazon/aws-cli:2.38.5` 컨테이너(S3 README의 확인 방법과 같은 이미지)로 올려 서버에 AWS CLI를 설치하지 않는다.
- **S3 권한**: `daily/*`에 `s3:PutObject`만 준다. 서버가 털려도 백업을 읽거나 목록을 보거나 지울 수 없다. 오래된 파일은 키가 아니라 버킷 수명 주기 규칙(30일)이 지운다.
- **별도 버킷**: 덤프에는 회원 정보가 있다. 공고 버킷은 "지우지 않는다" 규칙이고 backend·ai-worker 키가 닿는 곳이라 분리했다.
- **로컬 시험용 변수**: `BACKUP_DIR`(저장 폴더), `BACKUP_S3=off`(업로드 건너뛰기). 서버에서는 쓰지 않는다.
- **cron 시간대**: 서버 시간대를 몰라 README에서 `timedatectl`로 확인하고 UTC면 `0 19`를 쓰게 했다.
- **복원 확인 방법**: 행 수는 통계 값(`n_live_tup`)이 아니라 테이블마다 실제 `count(*)`를 세서(`query_to_xml`) 양쪽을 `diff`한다.

## 4. 검증 결과

로컬 Docker Desktop에서 실행했다. 서버와 같은 상태를 만들려고 루트 `compose.yaml`을 임시 프로젝트 `bk-check`로 띄워 Flyway 마이그레이션(테이블 27개, 계정 `backend`·`ai_worker`·`ai_api`)을 적용했다. postgres 컨테이너 이름을 `oinkoink-postgres`로 바꾸고, 검증용 테이블 `backup_check`에 1,234행을 넣었다. 끝난 뒤 컨테이너·볼륨·임시 파일은 지웠다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| `bash -n infra/db/backup.sh` | 성공 |
| `shellcheck`(koalaman/shellcheck:v0.10.0) | 경고 없음 |
| `BACKUP_DIR=<임시> BACKUP_S3=off bash infra/db/backup.sh` | `시작` → `저장 (588K)` → `삭제: …20001010…`(8일 전 파일) → `끝`, exit 0. 5일 전 파일은 남음 |
| README "백업이 제대로 됐는지 확인" 그대로 실행(임시 `postgres:18.6`에 `pg_restore --no-owner --no-privileges`) | restore exit 0, 테이블 28개 행 수 `diff` 없음 |
| 원본에 1행 추가 후 같은 `diff` | `1235` vs `1234` 차이가 보임(비교가 실제로 동작) |
| README "서버 DB에 복원" 3번(`pg_restore --clean --if-exists`, 백엔드 중지 상태, 1,234행 삭제 후) | restore exit 0, 1,234행 복구, 세 계정의 테이블 권한 110개 복원 전후 같음, 백엔드 재시작 후 health UP |
| S3 켜고 가짜 키 | `InvalidAccessKeyId` → `실패 (줄 43)`, exit 1. 로컬 덤프는 남고 오래된 파일 삭제는 건너뜀 |
| DB 컨테이너 중지 후 실행 | `is not running` → `실패 (줄 34)`, exit 1, `.part` 파일 남지 않음 |

- 생략·실행 불가 항목과 이유: 실제 S3 업로드·권한 확인과 cron 실행은 AWS 콘솔 작업과 서버 설치가 필요해 머지 후 사람이 한다(README 절차). 애플리케이션 코드 변경이 없어 BE·AI 테스트는 실행하지 않았다.
- 최신 기준 브랜치 반영 여부: origin/develop `c50b1b2`에서 브랜치를 만들었다. MR 직전에 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준(머지 후 서버에서 확인)
  - "매일 정해진 시각에 백업 자동 생성": AWS 콘솔 작업 → 서버 설치·cron 등록 → 다음 날 로그·파일 확인
  - "보관 기간이 지난 백업 자동 삭제": 로컬에서 확인. 서버는 8일째부터 로그의 `삭제:` 줄로 확인
  - "복원해 테이블·행 수 확인": 로컬에서 확인. 서버 덤프로 README "백업이 제대로 됐는지 확인"을 한 번 실행
- 남은 작업·위험
  - 실패 알림이 없다. 로그를 가끔 봐야 한다. 필요하면 별도 티켓.
  - 서버 디스크·S3 모두 하루 단위다. 백업 사이에 생긴 데이터는 되살릴 수 없다(시점 복구는 범위 밖).
  - 같은 분에 두 번 실행하면 같은 이름이라 앞의 파일을 덮어쓴다(수동 실행과 cron이 겹칠 때만).
- 전달 상태: 미커밋·미push·MR 없음. 커밋·push·MR은 각각 승인 후 진행하고, 머지는 사람이 한다.
