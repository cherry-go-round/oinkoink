# S15P31A303-730 — 백엔드 기준 용어 정렬

## 1. 머리말

- 티켓: [S15P31A303-730](https://ssafy.atlassian.net/browse/S15P31A303-730)
- 브랜치: `refactor/S15P31A303-730-align-domain-terms`
- 계획서: [계획](../../plan/frontend/S15P31A303-730-align-domain-terms.md)
- 한 줄 요약: 백엔드 업무 용어에 맞춰 용어사전, FE 기능 폴더와 내부 식별자를 정리했다.

## 2. 구조

- 공고 목록·상세는 `notice`, `noticeDetail`, 신청 관리·기록 입력은 `housingApplication`, `housingApplicationForm`에 둔다. 두 README에 실제 구조와 다섯 백엔드 업무 모듈의 대응을 설명했다.
- 용어사전에 `assessment`, `applicationrecord`, `housingApplicationForm`, `nextTask`의 코드 대응과 공고 분석·모집단위의 구분을 기록했다.

## 3. 코드

- 공고 관련 `Announcement` 식별자, 판정 결과 타입·주요 함수의 `Analysis`, 카드의 `NextAction`을 각각 `Notice`, `Assessment`, `NextTask`에 맞췄다. 서버의 다음 할 일 응답 타입과 FE 카드 표시 타입은 서로 다르므로 `NextTask`, `ApplicationCardNextTask`로 구분했다.
- 기존 `HousingUnit` 호출은 개별 주소가 아니라 A15 모집단위를 다루므로 `RecruitUnit`으로 정리했다.
- 외부 라우트, API 경로와 JSON 필드는 유지했다. 공고 분석 실패 코드, 서버 규칙 필드의 `announcement`, Expo 탭 식별자와 기존 쿼리 키·화면 내부 `analysis` 상태 이름은 해당 계약이나 사용 문맥을 유지한다. 공고 추출 분석과 회원 판정은 별개다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `git fetch origin`, `git rebase origin/develop` | 최신 `develop` (`13c3d0f3`) 반영. 공통 컴포넌트 README 충돌은 최신 키보드 설명과 변경된 기능 경로를 모두 유지 |
| `npm ci --no-audit --no-fund` | 기존 설치가 불완전해 재설치. 일반 권한 시 EPERM, 권한을 높여 재실행 성공 |
| `npm run typecheck` | rebase 후 통과 |
| `npm run lint` | rebase 후 통과 |
| `npm run format:check` | MR CI에서 10개 파일의 서식으로 실패한 뒤 해당 파일을 정리하고 재실행해 통과 |
| `npx expo export --platform android` | rebase 후 Android 번들 생성 성공 |
| `npm test -- --ci --runInBand` | rebase 후 91개 스위트·996개 테스트 통과 |
| `git diff --check`, 경로·코드값 검색 | 공백 오류 없음. 라우트 파일 경로와 API 관련 기존 문자열을 확인 |

- 브라우저·실기기 화면 검증은 실행하지 않았다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 실제 화면에서 공고 목록·상세와 신청 화면 이동을 수동 검증하지 않았다.
- 전달 상태: MR !551 생성 후 최신 develop으로 rebase했다. 서식 수정과 문서 갱신은 미커밋이며 rebase된 브랜치는 미push다. 추가 커밋과 push는 각각 별도 허락이 필요하다.
