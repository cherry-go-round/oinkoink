# S15P31A303-134 — EAS Update(OTA) 연결 및 CI job 추가

## 티켓·완료 기준

- 티켓: [S15P31A303-134](https://ssafy.atlassian.net/browse/S15P31A303-134)
- 브랜치: `chore/S15P31A303-134-eas-update`
- 완료 기준:
  - [ ] `expo-updates` 설치, `runtimeVersion` 정책 결정
  - [ ] `preview` 채널 연결, develop 머지 시 `eas update --channel preview` 실행
  - [ ] "JS만 변경 → OTA, 네이티브 변경 → 재빌드" 기준을 README에 기록

크기: 보통. FE 의존성 1개와 CI job 1개가 늘고, 외부 자원(Expo 토큰)이 필요하다.

## 왜 필요한가

Expo 무료 플랜 빌드 횟수가 부족해 APK를 자주 만들 수 없다(10/26 결정). OTA를 연결하면 이미 설치한 APK가 앱을 다시 열 때 바뀐 화면 코드만 받아 와서, 대부분의 수정은 새 APK 없이 휴대폰에 반영된다. 빌드 횟수를 쓰지 않는다.

티켓 참고란은 "-133 이후"지만 -133은 수동 버튼으로 바꾸기로 해서 순서를 바꿨다. 두 티켓이 같이 쓰는 `EXPO_TOKEN` 등록은 이 티켓에서 한다.

## 할 일 — 파일 단위

1. `frontend/package.json`, `frontend/package-lock.json`: `npx expo install expo-updates`(SDK 57 호환 버전, 현재 57.0.26).
2. `npx eas-cli@latest update:configure`가 자동으로 넣는 값을 확인하고 정책에 맞게 다듬는다.
   - `frontend/app.json`: `updates.url`(`https://u.expo.dev/<projectId>`), `runtimeVersion`(정책은 열린 질문 1).
   - `frontend/eas.json`: 프로필마다 `channel`(`development`·`preview`·`production`). preview APK는 `preview` 채널의 업데이트만 받는다.
3. `.gitlab-ci.yml`: `fe-ota-update` job 추가.
   - 조건: **master** push + `frontend/**`·`.gitlab-ci.yml` 변경. (구현 중 사용자 요청으로 develop → master 변경: 테스터 APK는 릴리스 버전만 받고, develop 변경은 웹으로 확인. 티켓 완료 기준의 "develop 머지 시"도 함께 고친다) `.fe` 틀 재사용, 검사용 Runner(docker). 배포 Runner는 쓰지 않는다(서버를 바꾸지 않음).
   - 명령: `npx eas-cli@latest update --channel preview --environment preview --platform android --message "$CI_COMMIT_TITLE" --non-interactive`. (`--environment`는 구현 중 확인: non-interactive에서 필수)
   - `EXPO_PUBLIC_API_URL=https://oinkoink.kr/api`를 job 변수로 넣는다. `eas update`는 `eas.json`의 빌드 프로필 `env`를 쓰지 않으므로 여기서 넣지 않으면 앱이 서버 주소를 잃는다.
   - `EXPO_TOKEN`이 없으면 이유를 출력하고 실패한다(조용히 넘어가지 않음).
4. `frontend/README.md`: "앱 업데이트(OTA)" 절.
   - JS·화면·이미지만 바뀜 → develop 머지 때 자동 OTA, 앱을 **두 번** 열면 반영(첫 실행에 내려받고 다음 실행에 적용).
   - 네이티브가 바뀜(네이티브 패키지 추가·`app.json`의 권한·플러그인·아이콘·SDK 업그레이드) → 새 APK 빌드 필요. runtimeVersion 정책에 따라 옛 APK에는 업데이트가 가지 않는다.
   - 이 티켓 이전에 만든 APK(-131, `expo-updates` 없음)는 OTA를 받지 못한다 → 새 preview APK를 한 번 빌드해 팀에 다시 배포.
5. `infra/deploy/README.md`: FE 웹 배포 절 옆에 OTA job 한 줄 안내(흐름 표에 추가).
6. `docs/result/infra/S15P31A303-134-eas-update.md`: 결과 문서.

**사람이 해야 하는 일**(토큰은 비밀값이라 AI가 입력하지 않는다)

1. Expo 토큰 만들기: expo.dev → 조직 `a303` → Settings → Access tokens(가능하면 Robot 사용자 토큰).
2. GitLab → Settings → CI/CD → Variables에 `EXPO_TOKEN` 등록(Masked, Protected). develop은 보호 브랜치라 Protected 변수를 받는다.
3. 1·2번을 머지 전에 끝낸다. 없으면 머지 후 `fe-ota-update`가 실패한다.

## 검증 — 단계 → 확인 방법

- 의존성 → `npx expo install --check`에 `expo-updates` 관련 경고 없음, `npm ci` 성공.
- FE 검사 → `npm run lint`, `npm run format:check`, `npm run typecheck`, `npx expo export --platform android`·`--platform web`(CI `fe-build`·`fe-web-export`와 같은 명령).
- 설정 → `npx eas-cli@latest config --platform android --profile preview`에 `channel: preview`, `updates.url`, `runtimeVersion` 확인.
- CI 문법 → YAML 파싱, job 정의 출력(-136과 같은 방식).
- 실제 OTA(사용자와 함께, 머지 전에 이 브랜치에서)
  1. 이 브랜치로 preview APK 1회 빌드(무료 빌드 1회 사용) → 휴대폰에 설치.
  2. 첫 화면 문구만 임시로 바꾼 상태에서 `eas update --channel preview` 실행(이 변경은 커밋하지 않음) → 앱을 두 번 열어 바뀐 문구 확인.
  3. 원래 코드로 다시 `eas update` → 앱을 두 번 열어 원래 문구로 돌아오는지 확인.
- 형식 → `git diff --check`.

## 하지 않을 것

- APK 빌드 CI job(-133), 17:30 스케줄(-181).
- `expo-router` 패치 버전 경고(57.0.28 → 57.0.29) 정리. 이 티켓과 무관하다.
- iOS 업데이트, production 채널 자동 배포(스토어 출시 전).
- 업데이트를 받는 시점·방식 변경(기본값: 앱 실행 때 확인). 강제 즉시 적용 같은 코드는 FE 범위.
- 커밋·push·MR은 각각 허락 후. 머지는 사람이 한다.

## 열린 질문

1. ~~`runtimeVersion` 정책~~ → **`fingerprint`로 결정**(사용자 진행 승인, 권장안). 네이티브 쪽이 바뀌면 값이 자동으로 바뀌어 맞지 않는 옛 APK에는 업데이트가 가지 않는다.
2. ~~FE 공유 방법~~ → **MR에 FE 담당을 리뷰어로 지정**(권장안). Expo Go 개발 흐름은 바뀌지 않는다.
