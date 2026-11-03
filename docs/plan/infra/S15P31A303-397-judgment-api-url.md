# S15P31A303-397 — 개발 서버 backend에 판정 API 주소 넣기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-397
- 브랜치: `fix/S15P31A303-397-judgment-api-url`
- 완료 기준:
  - [ ] `infra/deploy/compose.yaml`의 backend environment에 `JUDGMENT_API_BASE_URL: http://ai-api:8000`을 넣는다(가은님 확인)
  - [ ] 배포 뒤 컨테이너에 값이 들어가고 backend가 정상 시작한다
  - [ ] 앱에서 공고 판정을 열어 요청 실패가 아니라 판정 API 응답(지금은 판정 미지원)이 나오는지 확인한다. 고치기 전 동작도 가능하면 함께 본다
  - [ ] 리뷰와 develop Merge, 결과 문서 작성

## 왜 필요한가

개발 서버 backend에 이 값이 없어 기본값 `http://localhost:8000`을 쓴다. backend 컨테이너 안에는 ai-api가 없으므로 판정 호출이 닿지 못할 가능성이 높다. 설정으로 확인했고 실제 실패는 아직 보지 않았다. 지금은 `judgment_enabled`가 36행 모두 꺼져 있어 평가 통과 뒤 판정을 열 때 드러날 수 있다.

## 할 일 — 파일 단위

- `infra/deploy/compose.yaml`: backend `environment`에 값을 넣는다. 비밀값이 아니고 컨테이너 이름이라 저장소에 둔다.
- `infra/deploy/README.md`: backend 환경값 설명에 한 줄 더한다.
- `docs/result/infra/S15P31A303-397-judgment-api-url.md`: 결과 문서.

`deploy-backend`는 `infra/deploy/compose.yaml` 변경으로 돌아 backend를 다시 만든다. AI 컨테이너는 바뀌지 않는다.

## 검증 — 단계 → 확인 방법

크레딧이 들지 않는다. 배포 전 서버 값을 손으로 바꾸지 않는다.

- 파일 → `docker compose -f infra/deploy/compose.yaml config`로 값이 들어가는지 본다(`BACKEND_IMAGE`에 임시 값, `env_file`이 없으면 그 오류를 구분해 기록).
- 고치기 전 → 앱에서 판정을 열어 결과를 본다(재현님). 못 보면 결과 문서에 적는다.
- 배포 뒤(읽기 전용, 제가 조회) → 이미지 태그, 재시작 0, 컨테이너에 변수 이름과 값 `http://ai-api:8000`.
- 연결 → 같은 네트워크 임시 컨테이너에서 `curl http://ai-api:8000/health`(`infra/deploy/README.md`의 명령). 임시 컨테이너 실행은 승인 뒤에 한다. backend 이미지에는 `curl`이 없다.
- 실제 경로 → 앱에서 판정을 다시 열어 요청 실패가 사라졌는지 본다(재현님).

## 하지 않을 것

- `JudgmentClient`·시간 상한 변경, `judgment_enabled` 개방.
- 기본값을 ai-api 주소로 바꾸기. 로컬 IDE 실행이 `localhost`를 쓴다.
- ai-api DB 연결 시간 제한(`connect_timeout`), 스케줄러(S15P31A303-390).

## 열린 질문

- 없음. 가은님 리뷰가 늦으면 서버 `backend.env`에 임시로 넣는 방법도 있습니다. 저장소와 어긋나므로 추천하지 않습니다.
