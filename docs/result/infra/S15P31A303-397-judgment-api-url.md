# S15P31A303-397 — 개발 서버 backend에 판정 API 주소 넣기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-397
- 브랜치: `fix/S15P31A303-397-judgment-api-url`
- 계획서: [S15P31A303-397-judgment-api-url.md](../../plan/infra/S15P31A303-397-judgment-api-url.md)
- 한 줄 요약: 개발 서버 backend의 판정 API 주소를 `compose.yaml`에 넣었다. 배포와 실제 판정 경로 확인은 머지 뒤에 한다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `infra/deploy/compose.yaml` | backend `environment`에 `JUDGMENT_API_BASE_URL: http://ai-api:8000` |
| `infra/deploy/README.md` | 이 값의 위치 설명 |

## 3. 코드

- **문제:** 개발 서버 backend 컨테이너와 `backend.env`에 값이 없어 기본값 `http://localhost:8000`을 쓴다. 로컬용 루트 `compose.yaml`에만 값이 있었다.
- **위치:** 비밀값이 아니고 컨테이너 이름이라 저장소의 `environment`에 둔다. `env_file`보다 `environment`가 우선한다.
- **기본값은 그대로:** IDE로 로컬 실행할 때 `localhost`를 쓴다.
- **배포:** `infra/deploy/compose.yaml`이 바뀌면 `deploy-backend`가 돈다. AI 컨테이너는 바뀌지 않는다.

## 4. 검증 결과

GMS와 Upstage를 부르지 않았다. 크레딧을 쓰지 않았다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| `docker compose config`(임시 복사본, `env_file`만 빈 파일로 바꿈) | 통과. `JUDGMENT_API_BASE_URL: http://ai-api:8000`, `TZ` 유지 |

- 생략·실행 불가 항목과 이유: 애플리케이션 코드를 바꾸지 않아 backend·AI 테스트는 돌리지 않았다. 배포 뒤 컨테이너 값, 임시 컨테이너의 `ai-api` 연결, 앱 판정 경로는 머지 뒤에 확인한다. 고치기 전 실제 판정 실패는 확인하지 못했다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`fc85653`) 위로 rebase하고 compose 검사를 다시 돌렸다.

## 5. 남은 것·위험

- 미충족 완료 기준: 배포 뒤 값·시작 확인, 앱 판정 경로 확인, 리뷰와 머지.
- 남은 작업·위험:
  - **가은님 확인:** `infra/` 변경이다.
  - **판정 응답 시간:** 그동안 개발 서버에서 판정 API를 실제로 부른 적이 없을 수 있다. 값이 들어가면 시간 상한(연결 300ms, 상세 1.5초, 묶음 3초)을 실제로 처음 겪을 수 있다.
- 전달 상태: push 후 MR 생성 전이다.
