# S15P31A303-133 — GitLab CI에 EAS 빌드 job 추가

## 티켓·완료 기준

- 티켓: [S15P31A303-133](https://ssafy.atlassian.net/browse/S15P31A303-133)
- 브랜치: `ci/S15P31A303-133-eas-build-job`
- 완료 기준:
  - [x] `EXPO_TOKEN`을 Masked·Protected CI/CD 변수로 등록 (-134에서 등록)
  - [ ] 기존 `.fe` 틀과 검사용 Runner를 재사용해 `eas build --non-interactive --no-wait` job 추가 (배포 Runner `deploy`는 사용하지 않음)
  - [x] EAS 무료 플랜 빌드 횟수를 확인해 트리거 조건 결정 → 자동 대신 develop·master 파이프라인의 수동 실행(10/26 결정)
  - [ ] `infra/deploy/README.md`에 FE 앱 빌드 절 추가

크기: 보통(작은 편). CI job 1개와 문서 절 1개.

## 왜 필요한가

지금은 APK를 만들려면 누군가 자기 PC에서 Expo에 로그인하고 명령을 쳐야 한다(-131·-134 때 가은 님 PC). 무료 빌드 횟수 때문에 자동으로 매번 만들 수는 없으니, 필요할 때 GitLab에서 버튼 하나로 누구나 같은 방식으로 만들 수 있게 한다.

## 할 일 — 파일 단위

- `.gitlab-ci.yml`: `fe-apk-build` job 추가.
  - `extends: .fe`(Node 24, `npm ci`), `stage: deploy`, 검사용 Runner(태그 없음).
  - 조건: develop·master 브랜치 파이프라인(push 또는 GitLab 화면의 "Run pipeline") + `frontend/package.json` 존재 → **`when: manual`**. `changes` 조건은 두지 않는다(FE가 안 바뀐 파이프라인에서도 버튼을 누를 수 있게).
  - `allow_failure: true`: 누르지 않은 수동 job 때문에 파이프라인이 "멈춤(blocked)"으로 남지 않게 한다.
  - 명령: `EXPO_TOKEN` 확인 → `npx --yes eas-cli@latest build -p android --profile preview --non-interactive --no-wait --message "$CI_COMMIT_TITLE"`. `--no-wait`라 Expo에 요청만 하고 바로 끝난다(Runner `concurrent = 1` 점유 최소화). 빌드 서명 키는 EAS 보관 키를 쓴다(-131).
  - 앱 서버 주소는 `eas.json` preview 프로필 `env`가 빌드 서버에서 쓰이므로 job 변수로 넣지 않는다(-131에서 확인).
- `infra/deploy/README.md`: "FE 앱 빌드(APK)" 절.
  - 언제 누르나: 네이티브가 바뀌었을 때(`frontend/README.md` "앱 업데이트(OTA)" 표), 새 테스터에게 줄 설치 파일이 필요할 때. 화면만 바뀐 경우는 누르지 않는다(웹·OTA로 충분).
  - 누르는 법: Build → Pipelines → develop(또는 master) 최신 파이프라인 → `fe-apk-build`의 ▶. 또는 Build → Pipelines → Run pipeline(develop) 후 ▶.
  - 결과 보는 법: job 로그의 Expo 빌드 링크, [Expo 빌드 목록](https://expo.dev/accounts/a303/projects/eodisalka/builds). 15~20분 뒤 APK 링크.
  - 무료 빌드 횟수를 쓴다는 주의.
- `docs/result/infra/S15P31A303-133-eas-build-job.md`: 결과 문서.

## 검증 — 단계 → 확인 방법

- CI 문법 → YAML 파싱, `fe-apk-build` 정의 출력(조건·`when: manual`·`allow_failure`).
- 명령 → 로컬에서 같은 명령을 `--no-wait`로 실행하지 않는다(빌드 횟수 사용). 대신 `npx eas-cli build --help`로 옵션 이름 확인, `npx eas-cli config --profile preview`로 프로필 확인.
- 머지 후(사람 확인) → develop 파이프라인에 `fe-apk-build` ▶ 버튼이 보이고 파이프라인은 초록색. 실제로 한 번 눌러 볼지는 열린 질문 1.
- 형식 → `git diff --check`.

## 하지 않을 것

- 자동 빌드(머지·스케줄). 17:30 스케줄은 -181에서 정한다.
- production 프로필 빌드·스토어 제출.
- MR 파이프라인에 버튼 두기(Protected 변수 `EXPO_TOKEN`을 받을 수 없음).
- 커밋·push·MR은 각각 허락 후. 머지는 사람이 한다.

## 열린 질문

1. ~~머지 후 버튼을 한 번 실제로 눌러 확인할까요?~~ → **누르기로 결정**(사용자 확인). 무료 빌드 1회를 쓰고, 결과 APK가 나오는지까지 확인한 뒤 Jira 완료.
