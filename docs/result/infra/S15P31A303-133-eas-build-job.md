# S15P31A303-133 — GitLab CI에 EAS 빌드 job 추가

## 1. 머리말

- 티켓: [S15P31A303-133](https://ssafy.atlassian.net/browse/S15P31A303-133)
- 브랜치: `ci/S15P31A303-133-eas-build-job`
- 계획서: [S15P31A303-133-eas-build-job.md](../../plan/infra/S15P31A303-133-eas-build-job.md)
- 한 줄 요약: develop·master 파이프라인에 수동 실행 job `fe-apk-build`를 추가해, 버튼 하나로 EAS에 preview APK 빌드를 요청하게 했다.

## 2. 구조

- `.gitlab-ci.yml`: `fe-apk-build`(deploy 단계, `.fe` 틀, 검사용 Runner, `when: manual`, `allow_failure: true`, `dependencies: []`).
- `infra/deploy/README.md`: "FE 앱 빌드(APK)" 절(언제 누르나·누르는 법·결과 보는 법).

## 3. 코드

- **자동이 아니라 버튼**: Expo 무료 플랜 빌드 횟수가 적어 머지·스케줄로 돌리지 않는다(10/26 결정). 화면 변경은 웹(-136)과 OTA(-134)로 반영하고, APK는 네이티브가 바뀌었거나 새 설치 파일이 필요할 때만 만든다.
- **develop·master의 push·web 파이프라인에만**: `EXPO_TOKEN`이 Protected 변수라 보호 브랜치에서만 받는다. MR 파이프라인에는 만들지 않는다. GitLab 화면의 Run pipeline(`web`)도 포함해, 마침 파이프라인이 없어도 버튼을 쓸 수 있게 했다. FE가 바뀌지 않은 파이프라인에서도 누를 수 있도록 `changes` 조건은 두지 않았다.
- **`allow_failure: true`**: 누르지 않은 수동 job 때문에 파이프라인이 "blocked"로 남지 않고 성공으로 끝난다.
- **deploy 단계**: 앞 단계 검사(lint·build·test)가 끝난 뒤에 버튼이 활성화된다. 검사가 깨진 커밋으로 APK를 만들지 않게 한다. 웹 파일 artifact는 필요 없어 `dependencies: []`.
- **`--no-wait`**: Expo에 요청만 하고 바로 끝나 검사용 Runner(동시 1개)를 15~20분 붙잡지 않는다.
- **서버 주소**: `eas build`는 `eas.json` preview 프로필의 `env`(`EXPO_PUBLIC_API_URL`)를 빌드 서버에서 쓰므로 job 변수로 넣지 않았다(-131에서 APK로 확인). OTA job(`eas update`)과 다른 점이다.
- **`EXPO_TOKEN` 없으면 바로 실패**: OTA job과 같은 확인 줄을 쓴다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npx js-yaml .gitlab-ci.yml` + `fe-apk-build` 정의 출력 | 파싱 성공. `extends: .fe`, deploy 단계, 태그 없음(검사용 Runner), develop·master + push·web 조건, `when: manual`, `allow_failure: true`, `dependencies: []` |
| `npx eas-cli build --help` | `--no-wait`(`--[no-]wait`), `--non-interactive`, `--profile`, `--message`, `-p` 옵션 확인 |
| `npx eas-cli config --platform android --profile preview` | `distribution: internal`, `channel: preview`, `buildType: apk` |
| 같은 명령(`eas build -p android --profile preview --non-interactive --no-wait`)을 -134 때 로컬에서 실행 | 요청 성공, 빌드 FINISHED |
| `git diff --check` | 문제 없음 |

- 생략·실행 불가 항목과 이유: CI에서의 실제 실행(버튼 클릭 → Expo 빌드 요청 → APK)은 머지 후 develop 파이프라인에서만 가능하다. 사용자가 직접 한 번 눌러 확인하기로 했다(무료 빌드 1회 사용). 로컬에서 같은 명령을 다시 돌리지 않은 이유는 빌드 횟수를 아끼기 위해서다.
- 최신 기준 브랜치 반영 여부: 작업 시작 시 `origin/develop`(4602cbc)에서 브랜치를 만들었다.

## 5. 남은 것·위험

- 미충족 완료 기준: "eas build job 추가"는 job을 만들었지만 CI에서 실제로 눌러 본 결과는 머지 후에 확인한다. 버튼 → Expo 빌드 FINISHED·APK 링크를 확인한 뒤 Jira 완료.
- 위험: 누구나(Developer 이상) 버튼을 누를 수 있어 무료 빌드 횟수를 소모할 수 있다. README에 "언제 누르나"를 적었다.
- 전달 상태: 사용자 승인 후 커밋함(CI·README 1개, 계획서·결과 문서 1개, 이 전달 상태 수정 1개). push·MR은 별도 승인 후 진행하고, 머지는 사람이 한다. 머지 후 사용자가 develop 파이프라인에서 `fe-apk-build`를 눌러 Expo 빌드 FINISHED를 확인한 뒤 Jira 완료 처리.
