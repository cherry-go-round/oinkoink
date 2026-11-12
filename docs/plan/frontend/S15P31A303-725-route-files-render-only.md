# S15P31A303-725 — 라우트 파일을 화면 연결만 하도록 정리

## 티켓·완료 기준

- 티켓: [S15P31A303-725](https://ssafy.atlassian.net/browse/S15P31A303-725)
- 브랜치: `refactor/S15P31A303-725-route-files-render-only` (`origin/develop` d469cc17 기준)
- 완료 기준:
  - [ ] 카카오 콜백 화면이 `features/auth/screens/` 아래에 있고, 라우트는 그 화면을 렌더링만 한다.
  - [ ] 약관 라우트 2개가 같은 화면 컴포넌트를 쓰고, 약관 찾기 로직이 한 곳에만 있다.
  - [ ] 수정 단계 값 검사와 신청 유형 문구 변환이 기능 폴더(`features/profile`, `features/announcementDetail`)에 있다.
  - [ ] 라우트 파일에는 파라미터 읽기와 화면 렌더링만 남는다.
  - [ ] 카카오 로그인(앱·웹), 약관 보기(로그인 전·후), 내 정보 수정, 주택 상세가 그대로 동작한다.

## 왜 필요한가

`frontend/src/app/README.md`는 라우트 파일이 `features/`의 화면을 가져와 렌더링만 한다고 정했다. 11/12 패키지 구조 점검(커밋 82ec70a1)에서 라우트 세 곳에 화면 코드나 판단 로직이 남아 있었다. 대상 파일 4개는 `origin/develop` d469cc17에서도 그때와 내용이 같다. 구조를 외부에 보여 주기 전에(-588) 문서와 실제를 맞춘다. 동작과 화면 모양은 바꾸지 않는다.

티켓 본문의 대상은 세 곳(파일 4개)이다. 계획을 쓰며 `src/app`의 코드 파일 30개(레이아웃 3개·`+native-intent.tsx` 포함)를 다시 훑어 같은 문제가 있는 라우트 2개를 더 찾았고, 사용자 요청으로 이 티켓에 넣는다. Jira 본문의 대상·완료 기준에도 적었다. 원본 세션에서 다른 티켓(718~730)·동시에 도는 세션(-718·-721·-729)의 파일과 겹치지 않는 것을 확인했다. 나중 티켓(-719·-720·-723·-726)이 `ProfileEditScreen.tsx`·`HousingDetailScreen.tsx`·`announcementDetail/labels.ts`를 다시 고치므로, 추가 대상은 이 큰 파일들을 건드리지 않고 작은 새 파일에 둔다.

## 할 일 — 파일 단위

카카오 콜백

- `frontend/src/features/auth/kakaoCallbackTarget.ts`(새 파일): 라우트에 있던 `getCallbackTarget`의 판단을 `getKakaoCallbackTarget(query)`로 옮긴다. 주소의 쿼리 문자열을 인자로 받아 `app`(앱으로 돌아가기)·`webPopup`(웹 팝업 닫기)·`invalid`(잘못된 주소) 중 하나를 돌려주는 순수 함수다. `window`·`Platform`을 읽지 않아 테스트할 수 있다.
- `frontend/src/features/auth/kakaoCallbackTarget.test.ts`(새 파일): 세 경우와 state가 없는 경우를 확인한다. 앱 주소에 code·state 쿼리가 그대로 붙는지도 확인한다.
- `frontend/src/features/auth/screens/KakaoCallbackScreen.tsx`(새 파일): 라우트에 있던 화면 UI·스타일·`useEffect`를 그대로 옮긴다. 앱(`Platform.OS !== 'web'`)에서는 지금처럼 `Redirect`로 `/`에 보낸다. 플랫폼 확인과 `window.location.search` 읽기는 화면에 둔다.
- `frontend/src/app/auth/kakao/callback.tsx`: `KakaoCallbackScreen`을 기본 내보내기로 넘기는 것만 남긴다(`(auth)/start.tsx`와 같은 모양).

약관

- `frontend/src/features/auth/screens/TermScreen.tsx`: props를 `term`·`content`에서 `termId: string`으로 바꾼다. 화면 안에서 `findTermById`로 찾고, 없으면 `PlaceholderScreen`(제목 「약관」), 있으면 지금 본문을 그린다. `TermScreen`을 쓰는 곳은 두 라우트뿐이다.
- `frontend/src/app/(auth)/terms/[termId].tsx`, `frontend/src/app/my-info/terms/[termId].tsx`: `termId`를 읽어 `<TermScreen termId={termId} />`만 그린다. 주소가 달라 두 파일은 그대로 둔다.

공고 목록 상태 탭

- `frontend/src/features/announcements/statusTab.ts`(새 파일): `parseStatusTab(value)`. 주소의 `status` 값이 세 탭 중 하나면 그 값을, 아니거나 없으면 `receiving`을 돌려준다. 라우트의 `STATUS_TABS`·`isStatusTab`·기본값 처리를 합친 것이다. 이름은 공고 상세 라우트가 쓰는 `parseFilterContext`에 맞췄다.
- `frontend/src/features/announcements/statusTab.test.ts`(새 파일): 세 탭 값, 모르는 값, 값 없음을 확인한다.
- `frontend/src/app/(tabs)/announcements/index.tsx`: `status`를 읽어 `parseStatusTab`으로 넘기고 화면을 그린다. 탭을 바꿀 때 `router.setParams`를 부르는 것은 주소를 다루는 일이라 라우트에 둔다.

내 정보 수정 단계(추가 대상)

- `frontend/src/features/profile/editStep.ts`(새 파일): `parseEditStep(step)`. 주소의 단계 값이 수정할 수 있는 영역 번호(1~8, `STEP_LABELS`에 있는 것)면 그 숫자를, 아니면 `null`을 돌려준다. 라우트의 `Number(step)`과 `STEP_LABELS` 검사를 옮긴 것이다.
- `frontend/src/features/profile/editStep.test.ts`(새 파일): 1·8, 범위 밖 숫자, 숫자가 아닌 값을 확인한다.
- `frontend/src/app/my-info/edit/[step].tsx`: `parseEditStep(step)`이 `null`이면 `PlaceholderScreen`, 아니면 `ProfileEditScreen`을 그린다. 어느 화면을 그릴지 고르는 분기는 라우트에 남긴다. `ProfileEditScreen`은 첫 줄에서 프로필을 조회하므로, 분기를 화면 안으로 옮기면 모르는 단계에서도 조회가 나가 동작이 달라진다. `ProfileEditScreen.tsx`는 고치지 않는다.

주택 상세 신청 유형(추가 대상)

- `frontend/src/features/announcementDetail/routeParams.ts`(새 파일): `readApplicantTypeLabel(applicantType)`. 주소의 신청 유형 값이 아는 유형이면 문구(예: 「청년」)를, 없거나 모르는 값이면 `null`을 돌려준다. 이미 있는 `isApplicantType`·`getApplicantTypeLabel`(`labels.ts`)을 불러 쓴다. 파일·함수 이름은 `features/evidence/routeParams.ts`의 `readEvidenceSubject`에 맞췄다.
- `frontend/src/features/announcementDetail/routeParams.test.ts`(새 파일): 아는 유형, 모르는 값, 값 없음을 확인한다.
- `frontend/src/app/announcements/[id]/houses/[unitId].tsx`: 파라미터를 읽어 `readApplicantTypeLabel`로 넘기고 화면을 그린다. `HousingDetailScreen.tsx`·`labels.ts`는 고치지 않는다.

문서

- `docs/result/frontend/S15P31A303-725-route-files-render-only.md`: 결과 문서. 확인한 것과 확인하지 못한 것을 나눠 적는다.

## 검증 — 단계 → 확인 방법

- 검사 묶음 → `frontend`에서 `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test`.
- 콜백 대상 판단·상태 탭 값·수정 단계 값·신청 유형 문구 → 새 단위 테스트 4개.
- 화면 동작 → mock 모드(`EXPO_PUBLIC_USE_MOCK=true`) 로컬 웹에서 주소를 직접 열어 고치기 전과 같은지 본다.
  - `/auth/kakao/callback?state=<무작위>`(웹 팝업 안내), `?state=<무작위>.eodisalka://auth/kakao/callback&code=1`(「앱으로 돌아가기」 버튼), `?state=<무작위>.https://example.com`(다시 시도 안내)
  - 로그인 전 `/terms/service`와 모르는 id, mock 로그인 뒤 `/my-info/terms/service`와 모르는 id
  - `/announcements?status=closed`, 모르는 값, 탭 눌러 이동
  - mock 로그인 뒤 `/my-info/edit/1`과 모르는 단계(`/my-info/edit/9`), 공고 상세 「주택」 탭에서 주택 상세로 들어가 신청 유형 문구가 그대로 나오는지
- 실제 카카오 로그인(앱 SDK, Expo Go → 콜백 페이지 → 앱 복귀, 배포 웹 팝업)은 기기·카카오 계정이 필요해 이 세션에서 확인하지 못한다. 결과 문서에 확인하지 못한 것으로 적는다.

## 하지 않을 것

- `src/app/_layout.tsx`(-729), README(-718), `eslint.config.js`(-721) 수정.
- 기능 폴더·식별자 이름 변경(-730).
- 동작 변경. 예: `TermScreen`의 뒤로 가기가 돌아갈 화면이 없을 때 `/signup`으로 가는 것, 세 탭 목록이 `StatusTabs.tsx`·`useNoticeSearch.ts`에 따로 또 있는 것은 그대로 둔다.
- 위 다섯 곳 밖의 라우트 정리. 나머지 라우트는 파라미터를 읽어 화면에 넘기기만 한다.

## 열린 질문

- 없음. `my-info/edit/[step].tsx`에서 자리 화면과 수정 화면 중 하나를 고르는 `if`는 라우트에 남기기로 정했다(11/12 사용자 확인).
