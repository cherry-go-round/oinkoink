#!/usr/bin/env bash
# 개발 서버 DB를 백업한다. 서버 ubuntu 사용자의 cron이 매일 04:00에 실행한다(infra/db/README.md "백업").
#
# 수동 실행 (서버): bash /opt/oinkoink/db/backup.sh
#
# 순서: pg_dump → 서버 디스크에 저장 → S3에 올림 → 서버의 7일 지난 백업 삭제
#       S3의 오래된 백업은 버킷 수명 주기 규칙(30일)이 지운다
# 어느 단계든 실패하면 실패로 끝나고, 반쪽 파일은 남기지 않는다
set -euo pipefail

CONTAINER=oinkoink-postgres
BACKUP_DIR=${BACKUP_DIR:-/opt/oinkoink/backup/db}
KEEP_DAYS=7
# S3 업로드 전용 키(쓰기만 가능). 로컬 시험에서는 BACKUP_S3=off로 건너뛴다
BACKUP_S3=${BACKUP_S3:-on}
S3_ENV_FILE=/opt/oinkoink/env/db-backup.env
S3_DEST=s3://oinkoink-dev-db-backup/daily/
# infra/s3/README.md "확인"과 같은 이미지. 서버에 AWS CLI를 설치하지 않는다
AWS_CLI_IMAGE=amazon/aws-cli:2.38.5

log() { echo "$(date '+%F %T') $*"; }
trap 'log "실패 (줄 $LINENO)"' ERR

name="oinkoink-$(date +%Y%m%d-%H%M).dump"
partial="$BACKUP_DIR/.$name.part"
# 중간에 실패하면 쓰다 만 파일을 지운다. 성공하면 이미 이름이 바뀌어 지울 것이 없다
trap 'rm -f "$partial"' EXIT

mkdir -p "$BACKUP_DIR"
log "시작: $name"

# 컨테이너 안에서는 비밀번호 없이 접속된다. 계정·DB 이름은 컨테이너의 환경 변수(postgres.env)를 쓴다
# -Fc: 압축된 사용자 지정 형식. pg_restore로 테이블 하나만 골라 복원할 수도 있다
docker exec "$CONTAINER" sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$partial"
if [ ! -s "$partial" ]; then
  log "실패: 백업 파일이 비어 있음"
  exit 1
fi
mv "$partial" "$BACKUP_DIR/$name"
log "저장: $BACKUP_DIR/$name ($(du -h "$BACKUP_DIR/$name" | cut -f1))"

if [ "$BACKUP_S3" = on ]; then
  docker run --rm --env-file "$S3_ENV_FILE" -v "$BACKUP_DIR:/data:ro" "$AWS_CLI_IMAGE" \
    s3 cp "/data/$name" "$S3_DEST$name" --only-show-errors
  log "S3: $S3_DEST$name"
fi

# -mtime +6: 만든 지 7일(7×24시간)이 지난 파일
find "$BACKUP_DIR" -maxdepth 1 -name 'oinkoink-*.dump' -mtime +$((KEEP_DAYS - 1)) -print -delete \
  | while read -r old; do log "삭제: $old"; done
log "끝"
