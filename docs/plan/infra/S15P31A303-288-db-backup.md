# S15P31A303-288 — 개발 서버 DB 자동 백업 구성

## 티켓·완료 기준

- 티켓: [S15P31A303-288](https://ssafy.atlassian.net/browse/S15P31A303-288)
- 브랜치: `chore/S15P31A303-288-db-backup`(origin/develop `c50b1b2`에서 새로 만듦)
- 완료 기준:
  - [ ] 매일 정해진 시각에 DB 백업 파일이 자동 생성됨(서버 cron 등)
  - [ ] 보관 기간이 지난 백업이 자동 삭제됨
  - [ ] 백업 파일을 빈 DB에 복원해 테이블·행 수가 맞는지 확인
  - [ ] infra/db/README.md에 백업 위치·시각·복원 방법 기록

크기: 보통. 새 스크립트 1개와 README 절 하나. 서버 cron 등록은 사람이 한다.

## 왜 필요한가

- `oinkoink-postgres`의 데이터는 Docker 볼륨 하나에만 있다. 잘못된 마이그레이션, 실수로 실행한 `down -v`·`DELETE`, 디스크 고장이면 되돌릴 방법이 없다.
- ai-worker(-229)가 공고를 처리해 저장하기 시작했다. 다시 만들려면 GMS·Upstage 호출 비용과 시간이 든다.

## 결정(제안)

1. **방식: `pg_dump` 사용자 지정 형식(`-Fc`)**. 압축되어 작고, `pg_restore`로 테이블 하나만 골라 복원할 수도 있다. 서버에 PostgreSQL 도구를 설치하지 않고 `docker exec oinkoink-postgres pg_dump`로 컨테이너 안의 도구를 쓴다. 컨테이너 안 접속은 비밀번호가 필요 없어 스크립트에 비밀값이 없다.
2. **실행: 서버 `ubuntu` 사용자의 cron, 매일 04:00(KST)**. 사람이 적고 배포가 없는 시각이다. CI(GitLab schedule)는 Runner가 바쁘거나 꺼져 있으면 건너뛰므로 쓰지 않는다.
3. **보관 위치: 서버 디스크 + S3 별도 버킷 `oinkoink-dev-db-backup`**(10/30 사용자 결정, 아래 열린 질문 1의 B).
4. **보관 기간: 서버 7일, S3 30일**. dev DB라 길게 둘 필요가 없고, 덤프가 작아(현재 수 MB) 디스크 부담이 없다.
5. **복원 확인은 임시 컨테이너에서**. 서버 DB를 덮어쓰지 않고 `postgres:18.6` 임시 컨테이너에 복원해 테이블 수·주요 테이블 행 수를 원본과 비교한다.

## 할 일 — 파일 단위

- `infra/db/backup.sh`(신규)
  - `docker exec oinkoink-postgres pg_dump -Fc` → `/opt/oinkoink/backup/db/oinkoink-YYYYMMDD-HHMM.dump`
  - 파일 크기가 0이거나 `pg_dump`가 실패하면 반쪽 파일을 지우고 0이 아닌 코드로 끝낸다(`set -euo pipefail`, 임시 이름으로 쓴 뒤 성공하면 이름 바꾸기).
  - 7일이 지난 `*.dump` 삭제(`find -mtime +6 -delete`).
  - `amazon/aws-cli` 컨테이너로 `s3://oinkoink-dev-db-backup/daily/`에 올린다. S3 README의 확인 방법과 같은 방식이라 서버에 AWS CLI를 설치하지 않는다.
  - 시작·끝·파일 크기를 한 줄씩 출력한다. cron이 `/opt/oinkoink/backup/db/backup.log`에 이어 쓴다.
- `infra/db/README.md`의 "백업" 절 다시 쓰기
  - 무엇을·언제·어디에·얼마나 보관하는지 표
  - 처음 설치: 폴더 만들기, 스크립트 복사(기존 "서버 반영"과 같은 방식), `crontab -e`에 넣을 한 줄
  - 확인: 수동 1회 실행, 로그·파일 확인
  - 복원: ① 임시 컨테이너로 내용 확인 ② 서버 DB에 복원(백엔드·ai 중지 → `pg_restore --clean` → 재시작) 절차와 주의
- `infra/s3/policies/db-backup.json`(신규): `oinkoink-dev-db-backup/daily/*`에 `PutObject`만. 읽기·삭제 권한 없음(서버가 털려도 백업을 지우거나 읽을 수 없다). 오래된 파일은 버킷 수명 주기 규칙(30일)이 지운다.
- `infra/s3/README.md`: 버킷·IAM 사용자 `oinkoink-db-backup`·env 파일 `/opt/oinkoink/env/db-backup.env` 표에 한 줄씩, 콘솔 작업 순서.

## 검증 — 단계 → 확인 방법

- 문법 → `bash -n infra/db/backup.sh`, `shellcheck`(설치돼 있으면)
- 로컬 실행 → 로컬 Docker에 `oinkoink-postgres` 이름의 임시 컨테이너 + 루트 compose로 마이그레이션된 DB를 만들고 스크립트 실행 → `.dump` 생성, 7일 지난 가짜 파일 삭제, 실패 시(컨테이너 중지) 반쪽 파일이 남지 않고 0이 아닌 코드
- 복원 → 만든 덤프를 빈 `postgres:18.6`에 `pg_restore` → 테이블 수·행 수 비교
- 서버(머지 후, 사람) → README대로 설치 → 수동 1회 실행 → 다음 날 04:00 이후 파일·로그 확인 → 서버 덤프로 임시 컨테이너 복원 확인

## 하지 않을 것

- 실패 알림(메일·Mattermost). 로그 파일로 확인한다. 필요하면 별도 티켓.
- 시점 복구(WAL 아카이빙). dev DB에는 하루 단위로 충분하다.
- 운영 DB 백업. 운영 환경이 생길 때 다시 정한다.
- S3 버킷 `oinkoink-dev-notice-files`에 섞어 넣기(아래 열린 질문 참고).

## 열린 질문

결정됨(10/30): 1은 B, 2는 제안대로.

1. **보관 위치**
   - **A. 서버 디스크만**: 가장 단순하다. 실수(`DELETE`·`down -v`·잘못된 마이그레이션)는 막지만, 서버가 통째로 망가지거나 지워지면 백업도 같이 사라진다.
   - **B. 서버 디스크 + S3 별도 버킷(추천)**: 서버를 잃어도 백업이 남는다. 대신 AWS 콘솔 작업(버킷·수명 주기 규칙·IAM 사용자·키)이 사람 몫으로 생긴다(-157과 같은 방식, 약 10분). 비용은 수 MB × 30개라 사실상 0원이다.
   - 공고 파일 버킷에 섞지 않는 이유: 덤프에는 회원 정보가 들어간다. 공고 버킷은 "지우지 않는다" 규칙이라 수명 주기 정리와 맞지 않고, backend·ai-worker 키 권한과도 나누는 게 안전하다.
2. **시각·기간**: 04:00, 서버 7일·S3 30일로 괜찮은지.
