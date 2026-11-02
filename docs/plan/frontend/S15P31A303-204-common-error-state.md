# S15P31A303-204 — [FE][COM] COM-04 공통 오류·빈 화면

## 티켓·완료 기준

- 티켓: [S15P31A303-204](https://ssafy.atlassian.net/browse/S15P31A303-204)
- 브랜치: `feat/S15P31A303-204-common-error-state` (origin/develop `93128e0`에서 분리)
- 완료 기준(Jira):
  - [ ] 4종 컴포넌트
  - [ ] 01·02·07에 적용
  - [ ] 네트워크를 끊었다가 '다시 시도'로 복구됨
- 크기: 보통. 공용 컴포넌트(`components/`)를 추가·수정한다.

## 왜 필요한가

목록·상세의 불러오기 실패가 화면마다 임시 문구("…를 불러오지 못했어요" + 다시 시도)로 따로 있다(`TODO(S15P31A303-204)` 9곳). 원인(네트워크·서버·점검)과 상관없이 같은 문구라 사용자가 무엇을 해야 할지 모른다.

## 디자인 기준

Figma `06 최종 Wireframes` › `공통 · 오류·빈 화면 (COM-04)` 섹션(`869:1273`, 11/02 작성). 공고 목록 빈 화면(`355:240`)과 같은 모양(가운데 굵은 제목 + 회색 설명 + 남색 알약 버튼).

| 종류 | 제목 | 설명 | 버튼 | 언제 |
| --- | --- | --- | --- | --- |
| 데이터 없음 | 조건에 맞는 공고가 없어요. | 필터를 바꾸면 더 많은 공고를 볼 수 있어요. | 필터 바꾸기 | 정상 응답인데 목록이 빔 |
| 네트워크 오류 | 인터넷에 연결되지 않았어요. | 연결 상태를 확인하고 다시 시도해 주세요. | 다시 시도 | 서버에 닿지 못함(`ApiError.status` 0) |
| 처리 실패 | 잠시 문제가 생겼어요. | 잠시 후 다시 시도해 주세요. | 다시 시도 | 그 밖의 실패(4xx·5xx·응답 오류) |
| 점검 중 | 지금은 서비스 점검 중이에요. | 점검이 끝나면 다시 이용할 수 있어요. | 없음 | 503 (임시. 점검 응답 형식은 -342에서 BE와 확인) |

- 크기 2가지: 화면(목록·상세 내용 자리, 위 여백 96) / 탭 안(위아래 여백 40).
- 판정 업무 상태(`FAILED`·`UPDATING` 등, HTTP 200)는 여기 말고 판정 화면 문구를 쓴다(325에서 처리).

## 할 일 — 파일 단위

- `frontend/src/components/EmptyState.tsx`(공용): 설명 한 줄(`description`)과 크기(`size: 'screen' | 'inline'`)를 선택으로 더한다. 기존 호출은 그대로 동작.
- `frontend/src/components/ErrorState.tsx`(새 파일, 공용): `error`와 `onRetryPress`를 받아 종류(네트워크·처리 실패·점검 중)를 고르고 `EmptyState`로 그린다. 종류 고르기 `getErrorStateKind(error)`도 여기 둔다.
- 적용(임시 문구 교체):
  - 01 `features/announcements/screens/AnnouncementListScreen.tsx`: 목록 실패·다음 쪽 실패 → `ErrorState`.
  - 02 `features/announcementDetail/screens/AnnouncementDetailScreen.tsx`: 공고 요약 실패(화면) / 공고 정보·일정·주택 탭 실패(탭 안).
  - 02 `features/announcementDetail/screens/HousingDetailScreen.tsx`: 주택 상세 실패(화면).
- 결과 문서: `docs/result/frontend/S15P31A303-204-common-error-state.md`.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run typecheck`, `npm run lint`, `npm run format:check`.
- 처리 실패 → 로컬 `.env`를 잠시 실제 개발 서버(`EXPO_PUBLIC_USE_MOCK=false`)로 바꾸면 아직 없는 A11(`/notices`) 등이 실패하므로 01·02에서 처리 실패 화면을 본다. 확인 뒤 `.env`는 되돌린다(커밋하지 않음).
- 네트워크 오류·복구 → 같은 상태에서 에뮬레이터 Wi-Fi·데이터를 끄고(`adb shell svc wifi disable` 등) 네트워크 오류를 본 뒤, 다시 켜고 '다시 시도'로 다시 부르는지 본다.
- 점검 중 → 서버로 만들 수 없어 화면 확인은 Figma 시안으로 대신하고, 종류 고르기(503 → 점검 중)는 코드로만 확인한다.

## 하지 않을 것

- 07 신청 관리: 아직 빈 자리 화면(-206)이라 적용할 내용이 없다. -206에서 이 컴포넌트를 쓴다.
- 「내 분석」 판정 영역의 조건·순위 다시 시도(JourneyArea): 판정 영역 실패 처리는 325·342 범위라 두고, 문구도 그대로 둔다.
- 점검 응답 형식 확정·화면마다 공통 처리로 묶기: -342.
- 자동 재시도: 횟수가 정해지지 않았다(-160). 이번에는 '다시 시도' 버튼만.

## 열린 질문

- 없음(문구는 Figma 시안대로. 바꾸면 Figma와 함께 고친다).
