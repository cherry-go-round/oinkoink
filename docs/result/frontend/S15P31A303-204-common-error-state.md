# S15P31A303-204 — [FE][COM] COM-04 공통 오류·빈 화면

## 1. 머리말

- 티켓: [S15P31A303-204](https://ssafy.atlassian.net/browse/S15P31A303-204)
- 브랜치: `feat/S15P31A303-204-common-error-state` (origin/develop `93128e0`에서 분리)
- 계획서: [S15P31A303-204 계획](../../plan/frontend/S15P31A303-204-common-error-state.md)
- 한 줄 요약: Figma에 공통 오류·빈 화면 시안(COM-04, `869:1273`)을 만들고, 그대로 공용 `EmptyState`(데이터 없음)·`ErrorState`(네트워크 오류·처리 실패·점검 중)로 구현해 01 공고 목록과 02 공고 상세·주택 상세의 임시 실패 문구를 바꿨다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| Figma `06 최종 Wireframes` › `공통 · 오류·빈 화면 (COM-04)` (`869:1273`) | 새 섹션. 상태 4종 블록(언제 쓰는지 설명 포함) + 01 공고 목록 네트워크 오류·처리 실패·점검 중 + 02 공고 정보 탭 처리 실패(탭 안) |
| `frontend/src/components/EmptyState.tsx` (공용) | 설명 한 줄(`description`)과 크기(`size: 'screen' \| 'inline'`) 선택 추가. 기존 호출은 그대로 |
| `frontend/src/components/ErrorState.tsx` (공용, 새 파일) | `getErrorStateKind`(status 0 → 네트워크, 503 → 점검 중, 그 밖 → 처리 실패)와 종류별 문구·'다시 시도' |
| `frontend/src/features/announcements/screens/AnnouncementListScreen.tsx` | 목록 실패(화면)·다음 쪽 실패(탭 안 크기) → `ErrorState`. 임시 `ListErrorView` 삭제 |
| `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx` | 공고 요약 실패(화면), 공고 정보·일정·주택 탭 실패(탭 안) → `ErrorState` |
| `frontend/src/features/announcementDetail/screens/HousingDetailScreen.tsx` | 주택 상세 실패(화면) → `ErrorState` |
| `frontend/src/features/announcementDetail/components/JourneyArea.tsx` | 판정 영역 다시 시도의 TODO를 -342로만 가리키게 고침(동작 변화 없음) |

## 3. 코드

- **데이터 없음은 기존 `EmptyState`**: 공고 목록 빈 화면은 이미 Figma 문구(탭별 안내·필터 초기화)를 쓰고 있어 그대로 두고, 설명 한 줄과 크기만 더해 공통으로 쓸 수 있게 했다.
- **오류 종류 고르기**: `ApiError.status`가 0이면(서버에 닿지 못함) 네트워크 오류, 503이면 점검 중, 그 밖(4xx·5xx·응답 형식 오류)은 처리 실패. 점검 중은 버튼 없이 안내만. 점검 응답 형식은 아직 BE와 정하지 않아 503으로 임시로 두고 TODO(-342)를 남겼다.
- **크기 2가지**: 화면(내용 자리 전체, 위 여백 96)과 탭 안(위아래 여백 40). 목록 다음 쪽 실패는 받은 카드를 두고 아래에 탭 안 크기로 띄운다.
- **범위 밖으로 둔 것**: 「내 분석」 판정 영역(판정 결과·조건별 판정·순위 불러오기 실패)은 판정 화면 규칙(325·342) 범위라 그대로 두었다. 07 신청 관리는 아직 빈 자리 화면(-206)이라 적용할 곳이 없다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` (`frontend/`) | 통과 |
| `npx expo lint --no-cache` (`frontend/`) | 통과 |
| `npm run format:check` (`frontend/`) | 통과 |
| Android 에뮬레이터 + 로컬 가짜 API(A11만 답함, 응답을 바꿔 가며) — 정상 | 「접수 중 공고 25건」, 카드 표시 |
| 같은 환경 — 500 | 「잠시 문제가 생겼어요. / 잠시 후 다시 시도해 주세요.」 + 다시 시도 (Figma와 같음) |
| 같은 환경 — 503 | 「지금은 서비스 점검 중이에요. / 점검이 끝나면 다시 이용할 수 있어요.」, 버튼 없음 |
| 같은 환경 — 가짜 API를 끔 | 「인터넷에 연결되지 않았어요. / 연결 상태를 확인하고 다시 시도해 주세요.」 → 다시 켜고 '다시 시도'를 누르니 25건이 다시 보임 |
| 같은 환경 — 1쪽을 받은 뒤 500으로 바꾸고 끝까지 내림 | 20건은 그대로, 아래에 탭 안 크기 처리 실패 → 정상으로 돌리고 '다시 시도'를 누르니 21~25번째가 붙음 |

- 확인용 설정: 로컬 `frontend/.env`를 잠시 `EXPO_PUBLIC_USE_MOCK=false`·`EXPO_PUBLIC_API_URL=http://10.0.2.2:8095`(작업 폴더 밖의 가짜 API)로 두었다가 확인 뒤 지웠다. 커밋하지 않는다.
- 생략·실행 불가 항목과 이유:
  - 02 공고 정보·일정·주택 탭과 주택 상세의 실패 화면: 이 데이터는 아직 서버 호출 없이 화면 목 데이터에서 바로 와서(연동 -328·-345·-346·-347 전) 실패를 만들 수 없었다. 같은 `ErrorState`를 쓰고, 탭 안 크기는 목록 다음 쪽 실패로 화면을 확인했다.
  - 네트워크 끊기는 에뮬레이터 Wi-Fi를 끄는 대신 가짜 API를 꺼서 확인했다. Wi-Fi를 끄면 개발 서버(Metro) 연결도 끊겨서다. 앱이 받는 오류는 같다(연결 실패 → status 0).
- 최신 기준 브랜치 반영 여부: origin/develop `93128e0`에서 분리, 작업 직후 새 커밋 여부는 커밋 전에 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준: '07에 적용' — 07 신청 관리 화면이 아직 없다(-206에서 이 컴포넌트를 쓴다).
- 남은 작업·위험:
  - 점검 중 판단(503)은 임시다. 점검 응답 형식은 -342에서 BE와 정한다.
  - 문구는 Figma 시안 문구다. 바꾸면 Figma와 함께 고친다.
  - 공용 코드(`components/EmptyState.tsx`·`components/ErrorState.tsx`)라 담당자 승인이 필요하다.
- 전달 상태: 커밋·push·MR 전. Jira 진행 중.
