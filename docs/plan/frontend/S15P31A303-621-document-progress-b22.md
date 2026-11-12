# S15P31A303-621 — [FE][PRE] 신청 목록·상세 「서류 준비 n / m」을 B22로 받기

## 티켓·완료 기준

- 티켓: [S15P31A303-621](https://ssafy.atlassian.net/browse/S15P31A303-621)
- 브랜치: `fix/S15P31A303-621-document-progress-b22` (`origin/develop` dd70f7f에서 분리)
- 완료 기준:
  - [ ] 실서버에서 신청 상세에 「서류 준비 n / m · 서류 체크 ›」가 보이고, 누르면 서류 체크로 간다
  - [ ] 목록의 서류 단계 카드에 「서류 준비 n / m」이 보인다
  - [ ] 서류 체크에서 체크한 뒤 돌아오면 숫자가 바뀌어 있다

크기: 보통. 화면 세 곳의 데이터 출처를 바꾸고 명세에 없는 값을 지운다.

## 왜 필요한가

- FE가 명세에 없는 B2·B17 `documentProgress`를 읽어서, 실서버에서는 「서류 준비 n / m」 줄이 세 곳 모두 보이지 않는다. mock에만 값이 있어 지금까지 드러나지 않았다(210 실서버 확인 중 발견).
- 명세 「신청 관리 호출 구성」: 서류 준비 n/m은 B22다. 목록은 서류 단계 카드(`DOCUMENT_TARGET`)만, 상세는 진입 때 부른다. B4·B12·B16 성공 뒤 다시 받고, 실패하면 n/m 자리만 숨긴다.

## 할 일 — 파일 단위

- `features/application/hooks/useDocumentProgress.ts`·`documentProgress.ts`(새 파일, 기능 간 import 규칙 -458에 맞춰 `application`에 둔다): B22를 부르는 hook. `progress`가 `READY`면 `{ prepared, total }`, 그 밖이나 실패면 `null`. 키는 기존 `documentCheckKeys.progress`(서류 체크 화면과 같은 캐시)
- `features/application/screens/ApplicationDetailScreen.tsx`: 위 hook으로 받은 값을 `NextTaskCard`·`ClosedRecordSection`에 넘긴다
- `features/application/components/NextTaskCard.tsx`: `nextTasks.documentProgress` 대신 prop `documentProgress`를 쓴다
- `features/application/components/ActiveApplicationCard.tsx`: `DOCUMENT_TARGET` 카드에서만 hook을 불러 「서류 n개 중 m개 준비」와 막대를 그린다
- `features/application/nextAction.ts`·`types.ts`: `NextAction.documents`와 B2·B17 `documentProgress` 타입을 지운다
- `features/application/hooks/useHousingApplications.ts`: 진행 단계 수정(B4) 성공 뒤 `documentCheckKeys.all`도 다시 받는다(단계가 바뀌면 대상 서류가 바뀐다). B16 뒤는 210에서 이미 다시 받는다. B12는 아직 화면이 없다
- `features/application/mocks.ts`: `documentProgress` 값과 210에서 더한 `withMockDocumentProgress`를 지운다. mock B22(서류 체크 mock)가 같은 숫자를 낸다
- 테스트: `nextAction.test.ts`·`api.test.ts`에서 `documentProgress`·`documents` 기대값을 지운다. hook의 READY 판단은 순수 함수로 빼서 테스트한다

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test -- --ci`
- 에뮬레이터 mock → 목록 서류 단계 카드·신청 상세·과거 신청 상세에 n/m이 보이고, 서류 체크에서 체크한 뒤 돌아오면 숫자가 바뀐다
- 에뮬레이터 실서버 → 210 확인 때 만든 테스트 기록(평택송화, 서류제출 대상)에서 목록·상세에 「서류 준비 1 / 1」, 「서류 체크 ›」로 서류 체크에 들어가고, 체크를 풀고 돌아오면 0 / 1

## 하지 않을 것

- B22 `groups`·`deadline`을 목록·상세에 더 보이기
- 목록 카드 수만큼 B22를 부르는 대신 BE에 B2 칸을 요청하기(명세가 카드별 B22로 정해 둠)
- 입력 내용 수정(B12) 화면

## 열린 질문

- 없음
