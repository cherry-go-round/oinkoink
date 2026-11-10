# S15P31A303-651 — [Infra] ai-worker 메모리 한도 3GB로 올려 배치 OOM 막기

## 티켓·완료 기준

- 티켓: [S15P31A303-651](https://ssafy.atlassian.net/browse/S15P31A303-651)
- 브랜치: `fix/S15P31A303-651-ai-worker-mem-limit`
- 완료 기준:
  - [ ] `infra/deploy/ai-compose.yaml`의 ai-worker `mem_limit`이 `3g`로 바뀌고 사유 주석이 있다
  - [ ] `infra/deploy/README.md`의 ai-worker 메모리 표기가 3GB로 맞춰져 있다
  - [ ] 배포 후 `docker inspect`에서 `oinkoink-ai-worker` 메모리 한도가 3GB로 보인다 (서버 확인은 재현님이 한다)
  - [ ] 배치를 다시 돌렸을 때 OOM 없이 끝난다 (서버 쓰기라 재현님이 한다)

## 왜 필요한가

11/11 05:22:16에 ai-worker 컨테이너가 메모리 한도(1GB)를 넘어 커널 OOM killer에 죽었다. 같은 컨테이너의 HWP→PDF 변환 `soffice.bin`(약 540MB)과 `python`(약 540MB)이 겹쳤다. docker가 컨테이너를 자동으로 다시 띄웠고, 새 워커가 시작하면서 실행 중이던 일일 배치(`DAILY:2026-11-11`)를 FAILED로 닫았다. 공고는 한 건도 저장되지 않았다.

서버 전체 메모리는 약 15.7GB이고 가용이 약 13GB다. `mem_limit`은 예약이 아니라 상한이라 평소 사용량은 늘지 않는다. 한도를 3GB로 올려 같은 실패를 막는다. 새벽 배치 시간대(05:00)에는 다른 작업이 없다.

## 할 일 — 파일 단위

- `infra/deploy/ai-compose.yaml`: ai-worker의 `mem_limit: 1g`를 `3g`로 바꾸고, 바로 위 주석 `# 공고를 동시 2~3건 처리하는 기준. -229 실측 뒤 조정한다`에 11/11 OOM 사유를 한 줄로 보탠다.
- `infra/deploy/README.md`(235행): ai-worker 메모리 `1GB`를 `3GB`로 맞춘다.

## 검증 — 단계 → 확인 방법

- compose 문법 → `docker compose -f infra/deploy/ai-compose.yaml config`로 `mem_limit` 값 확인. `AI_IMAGE`가 필수라 값을 지정해 실행하고, 실행하지 못하면 사유를 결과 문서에 적는다.
- diff 검토 → 변경이 두 파일의 해당 줄뿐인지 `git diff`로 확인한다.
- 배포 후 한도 → 서버에서 `docker inspect -f '{{.HostConfig.Memory}}' oinkoink-ai-worker`가 `3221225472`로 보이는지 재현님이 확인한다.
- 재실행 → 수동 슬롯으로 배치를 다시 넣어 OOM 없이 끝나는지 재현님이 확인한다. 같은 배치의 S3 `llm/` 기록 290개는 재사용될 수 있다.

## 하지 않을 것

- `soffice` 변환을 별도 프로세스로 분리하는 일은 하지 않는다. 필요하면 별도 티켓으로 다룬다.
- ai-api의 `mem_limit`(512m)과 다른 컨테이너 한도는 바꾸지 않는다.
- 서버·DB·S3·env는 바꾸지 않는다. 배포와 배치 재실행은 사람이 한다.

## 열린 질문

- 없음. 3GB는 재현님이 정했다. 배포 후 최대 사용량이 2GB를 넘으면 변환 분리를 서두른다.
