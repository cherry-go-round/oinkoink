# S15P31A303-853 — 포팅 매뉴얼 작성

## 1. 머리말

- 티켓: [S15P31A303-853](https://ssafy.atlassian.net/browse/S15P31A303-853)
- 브랜치: `docs/S15P31A303-853-porting-manual`
- 계획서: [S15P31A303-853-porting-manual.md](../../plan/infra/S15P31A303-853-porting-manual.md)
- 한 줄 요약: 흩어져 있던 빌드·배포·환경 정보를 `exec/포팅메뉴얼.md` 한 문서로 모아 SSAFY 최종 제출물로 만들었다.

## 2. 구조

- `exec/포팅메뉴얼.md`(새 파일): 포팅 매뉴얼 본문.
- `docs/plan/infra/S15P31A303-853-porting-manual.md`(새 파일): 계획서.
- `docs/result/infra/S15P31A303-853-porting-manual.md`(새 파일): 이 문서.

코드·설정 파일은 바꾸지 않았다.

## 3. 코드 — 문서 구성과 이유

매뉴얼은 저장소를 처음 받은 사람이 위에서 아래로 따라가면 환경을 다시 만들 수 있는 순서로 12장을 두었다.

1. 프로젝트 구성
2. 기술 스택과 버전: FE·BE·AI·인프라. 서버는 Ubuntu 24.04.4 LTS(noble)이며 서버에서 `lsb_release -a`로 확인했다.
3. 서버 구성과 포트: 컨테이너 구성도, 포트별 공개 범위, 메모리 제한.
4. 환경 변수와 설정 파일: 서버 env 파일 위치·권한, 키 이름과 용도.
5. 로컬 빌드·실행: Docker 전체 실행, BE·AI·FE 단독 실행.
6. 서버 처음 구축 순서: 기본 준비 → Runner → Nginx·HTTPS → DB → S3 → env → 첫 배포 → DB 계정 비밀번호 → 백업·모니터링 → 확인.
7. CI/CD
8. 앱(APK) 빌드
9. DB 정보
10. 외부 서비스
11. 시연 계정과 시나리오
12. 배포 특이사항·문제 해결

결정과 그 이유:

- **비밀값은 적지 않았다.** 값 자리는 `<...>`나 "생성 방법"으로만 적었다. QA 계정 비밀번호도 매뉴얼에 옮기지 않고 `backend/src/main/resources/db/migration/README.md`를 가리키게 했다.
- **상세 절차는 기존 README에 두고 매뉴얼은 순서와 요점만 둔다.** 각 단계에 `infra/*/README.md` 링크를 달아 두 문서 내용이 어긋나지 않게 했다.
- **`exec/`에는 매뉴얼 하나만 둔다.** 사용자와 이렇게 결정했다. DB 정보, 외부 서비스, 시연 계정은 별도 파일로 만들지 않고 매뉴얼 9~11장에 담았다.
- **6.1 서버 기본 준비는 일반 절차로 적었다.** 저장소에 서버 준비 스크립트가 없기 때문이다(Docker 설치, 보안 그룹, DNS, 폴더 생성).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `grep -rhoE "postgres:…\|nginx:…\|certbot…\|prometheus…\|grafana…\|node-exporter…\|cadvisor…" infra compose.yaml` | 성공. PostgreSQL 18.6, Nginx 1.30.6-alpine, Certbot v5.8.0, Prometheus v3.15.1, Grafana 13.2.4, node-exporter v1.12.1, cAdvisor v0.60.6이 매뉴얼과 같다 |
| `backend/build.gradle`, `gradle-wrapper.properties`, `backend/Dockerfile`, `ai/Dockerfile`, `ai/pyproject.toml`, `frontend/package.json`, `.gitlab-ci.yml` grep | 성공. Spring Boot 4.1.2, Java 25, Gradle 9.8.2, Temurin 25.0.4.1_1, Python 3.12.15, uv 0.13.5, Expo ~57.0.30, RN 0.86.3, React 19.2.3, TS ~6.0.3, CI Node 24가 매뉴얼과 같다 |
| `grep -nEi "password\|passwd\|secret\|token\|api[_-]?key\|비밀번호" exec/포팅메뉴얼.md` | 성공. 걸린 줄은 모두 키 이름, `<...>` 자리표시자, 생성 방법, 위치 안내뿐이고 실제 값은 없다 |
| 매뉴얼의 저장소 경로를 추출해 `[ -e ]`·`ls`로 확인 | 성공. 3개를 뺀 경로는 모두 있다. 없는 3개(`ai/.env`, `frontend/.env`, `frontend/dist`)는 사용자가 직접 만들거나 빌드할 때 생기는 파일로 적혀 있다 |
| `git diff --check` | 성공. 공백 오류 없음 |
| 서버에서 `lsb_release -a`(사용자 실행) | `Ubuntu 24.04.4 LTS`, `noble`. 매뉴얼 2장과 6.1에 반영했다 |

- 생략 항목과 이유: 문서만 바뀐 티켓이라 FE·BE·AI 빌드·테스트는 실행하지 않았다. 매뉴얼의 절차를 새 서버에 처음부터 실제로 따라 해 보는 확인도 하지 않았다.
- 최신 기준 브랜치 반영: `origin/develop`(`22c0af97`)에서 브랜치를 만들었다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 develop Merge(사람이 진행).
- 남은 작업·위험
  - 매뉴얼에 적은 버전은 작성 시점 기준이다. 이후 이미지 태그나 의존성을 올리면 매뉴얼도 같이 고쳐야 한다.
  - 6.1 서버 기본 준비는 스크립트가 아닌 일반 절차라서, 실제 서버 구축 이력과 세부 명령이 다를 수 있다.
- 전달 상태: 미커밋·미push·MR 없음. 커밋과 push·MR은 각각 승인이 필요하다.
