# S15P31A303-730 — 백엔드 기준 용어 정렬

## 티켓·완료 기준

- 티켓: [S15P31A303-730](https://ssafy.atlassian.net/browse/S15P31A303-730)
- 브랜치: `refactor/S15P31A303-730-align-domain-terms` (`origin/develop` 기준)
- 선행 작업: S15P31A303-734는 Jira에서 완료이고 그 커밋은 기준 브랜치에 포함되어 있다.
- 완료 기준: 백엔드와 대조한 이름 목록을 확정해 용어사전과 프런트엔드에 반영하고, 라우트 주소와 API 요청·응답 필드를 유지한다. 두 프런트엔드 README에 변경된 폴더와 백엔드 다섯 업무 모듈의 대응을 기록하고 lint·typecheck·test를 통과한다.

## 왜 필요한가

백엔드의 업무 모듈·영역과 프런트엔드 기능 폴더·식별자 및 용어사전 사이의 용어 차이로 같은 개념을 추적하기 어렵다. 개념을 먼저 대조하고 동일한 의미의 내부 이름을 맞춘다.

## 할 일 — 파일 단위

- `backend/src/main/java/com/oinkoink/domain/README.md` 및 관련 실제 타입·API: 다섯 업무 모듈과 `notice`, `housingapplication`, `applicationrecord`, `assessment`, `nextTask`, 주택 관련 이름의 의미를 기준으로 확인한다. 백엔드 코드는 변경하지 않는다.
- `docs/용어사전.md`: 백엔드 용어와 불일치하는 서비스 용어를 의미별로 정리한다. 공고 추출의 analysis와 회원별 assessment처럼 다른 개념, 현업 용어와 코드 이름은 구분한다. 출처와 정의를 보존한다.
- `frontend/src/features/` 및 참조하는 `frontend/src/` 파일: `announcements`·`announcementDetail`, `application`·`applicationRecord`를 티켓 후보에 따라 각각 `notice`·`noticeDetail`, `housingApplication`·`housingApplicationForm`으로 정렬하고 import와 관련 내부 식별자를 수정한다. `analysis`와 `nextAction`은 같은 개념인 부분만 각각 `assessment`, `nextTask`로 맞춘다. `housingUnit`은 실제 다루는 값과 백엔드 대응 타입을 확인해 의미가 일치할 때만 이름을 정한다.
- `frontend/README.md`, `frontend/src/features/README.md`: 실제 기능 폴더와 백엔드 `member`·`notice`·`judgment`·`housingapplication`·`notification` 대응을 기록한다. 여러 모듈을 쓰는 화면과 공통 기능은 실제 책임을 함께 표시한다.
- `docs/result/frontend/S15P31A303-730-align-domain-terms.md`: 확정한 이름과 예외, 검증 결과 및 남은 위험을 기록한다.
- 외부 계약인 라우트 경로·딥링크·API URL과 요청/응답 JSON 필드, 프레임워크 이름 및 의미가 다른 용어는 변경하지 않는다. 폴더 이동 시에도 라우트 파일 경로는 유지한다.

## 검증 — 단계 → 확인 방법

- 이름과 계약 대조 → 변경 전후 검색·diff로 남은 용례를 검토하고 라우트 주소·API URL·JSON 필드 유지 여부를 확인한다.
- 프런트엔드 검사 → `frontend`에서 `npm run lint`, `npm run typecheck`, `npm test -- --runInBand` 실행. 환경상 불가능하거나 실패한 항목은 원인과 함께 기록한다.
- MR CI 실패 후 추가 확인 → `npm run format:check`와 `npx expo export --platform android`를 실행하고, 최신 `develop` 반영 후 기존 검사도 다시 확인한다.
- 문서 → 용어의 의미, README 경로와 링크, 변경 diff를 점검한다.
- 커밋 전 최신 기준 브랜치를 확인·반영하고, 변경이 생기면 영향받은 검사를 다시 실행한다.

## 하지 않을 것

- 백엔드 패키지·비즈니스 동작·외부 계약 변경, 무관한 리팩터링, 의존성 추가.
- 비슷한 문자열을 의미 확인 없이 일괄 치환하거나 화면에 표시되는 문구를 임의로 변경하기.

## 열린 질문

- `housingUnit`의 정확한 대응 이름은 구현 전 코드 대조로 확정한다. 의미상 여러 선택지가 남으면 사용자에게 확인한다.
