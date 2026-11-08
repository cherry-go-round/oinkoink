# S15P31A303-206 — [FE][APP] 신청 목록·현재 상태 관리 구현

## 티켓·완료 기준

- 티켓: [S15P31A303-206](https://ssafy.atlassian.net/browse/S15P31A303-206)
- 브랜치: `feat/S15P31A303-206-application-list` (`origin/develop` d912b9b에서 분리)
- 완료 기준(Jira):
  - [ ] 진행 중 / 종료 목록을 구분해 볼 수 있다.
  - [ ] 기록이 없을 때 이력 등록 / 신청한 적 없음 / 잘 모름 선택지가 표시된다.
  - [ ] 상태 모름 기록에서 상태 등록 흐름으로 진입할 수 있다.
  - [ ] 공고 미연결 기록과 미정 일정을 구분해 표시한다.
- 범위: 화면·상태만 mock으로 만든다. 실제 API 연동은 별도 Story다.

크기: 큼. 새 화면이고, 홈과 같이 쓰는 진행 단계 표·팝오버를 공용으로 옮긴다.

## 왜 필요한가

- 신청 관리 탭은 지금 「준비 중인 화면이에요」 자리만 있다(`app/(tabs)/applications/index.tsx`).
- 11/08에 Figma 07 「APP-02·03·05 신청 목록·상세·상태 변경」을 다듬었다. 이 Story에서 그 목록 화면을 코드로 옮긴다.
  - 진행 중 카드 C1: 진행 단계 + 「수정 ⌄」, 다음 할 일 상자, 중복신청 안내
  - 종료 카드: 「…로 기록」 줄과 진행 막대 없음
- 기준 Figma: 07 신청 관리 `982:1590`
  - `983:1606` 목록 · 진행 중
  - `983:1731` 목록 · 종료
  - `1033:2573`·`1033:2593` 0건
  - `983:1901` 불러오기 실패
  - `982:1776` 5.2/신청 카드

## 할 일 — 파일 단위

### 새 기능 폴더 `src/features/application/` (신청 관리)

- `types.ts`: B2 응답 타입(`HousingApplicationListResponse`)과 화면용 카드 타입(`ApplicationListItem`).
- `api.ts`: `getHousingApplications(scope)`. B2를 부르고 화면용 타입으로 바꾼다.
  - `noticeId` 없음 → 「직접 입력」
  - `nextSchedule` 날짜 상태 FIXED / TBD / INDIVIDUAL_NOTICE → 「10.30 (금) 마감」 / 「추후 공지」 / 「개별 안내」
  - D-day 계산
- `nextAction.ts`: 상태별 「다음 할 일」 문구 표. B2의 「다음 일정 없음이면 FE가 statusFlow·status로 안내 문구를 만든다」 규칙을 따른다.
  - 서류제출 대상 → 「서류 제출하기」
  - 입주대상자 선정 → 「지원 가능한 주택 찾기」
  - 예비입주자 → 「순번 연락 기다리기」
  - 상태 모름 → 「진행 단계 알려 주기 ›」
- `hooks/useHousingApplications.ts`: 탭별 React Query 훅(`scope` = ACTIVE·CLOSED).
- `queryKeys.ts`: 쿼리 키.
- `components/ApplicationTabs.tsx`: 「진행 중 | 종료」 탭(Figma `982:1662`).
- `components/ActiveApplicationCard.tsx`: 진행 중 카드(Figma `982:1776` C1).
  - 공고명·상태 배지·경로, 「진행 단계 · 수정 ⌄」, 진행 막대
  - 다음 할 일 상자: 할 일·마감·D-day·서류 준비 막대
  - 중복신청 안내 · 자세히 보기 ›
  - 직접 입력 기록은 진행 막대 대신 현재 상태 줄로 보이고, 일정 줄이 없다.
- `components/ClosedApplicationCard.tsx`: 종료 카드. 공고명·배지(계약 완료·미선정·취소·포기)·경로만.
- `components/ApplicationListEmpty.tsx`: 0건 화면.
  - 진행 중: 「신청 기록 등록」 / 「신청한 적 없음」 / 「잘 모르겠어요」 (열린 질문 1)
  - 종료: 안내 문구만
- `screens/ApplicationListScreen.tsx`: 상단 「신청 관리 + 추가」, 탭, 목록, 로딩·불러오기 실패(`ErrorState`)·빈 화면.
- `mocks.ts`: 시나리오별 B2 mock.
  - 서류제출 대상·D-7, 입주대상자 선정(기한 별도 안내), 예비입주자, 상태 모름, 직접 입력
  - 종료 3건, 0건, 조회 실패

### 공용으로 옮기기 (홈과 같이 씀)

- `src/features/home/statusFlow.ts` → `src/utils/statusFlow.ts`
  - 진행 막대·진행 단계 수정 선택지 표. 내용은 그대로 옮기고 홈 import만 바꾼다.
- `src/features/home/components/ProgressEditMenu.tsx` → `src/components/ProgressEditMenu.tsx`
  - 「진행 단계 수정」 팝오버. 목록 카드의 「수정 ⌄」도 같은 팝오버를 연다.
- 관련 타입(`StatusFlow`·`HousingApplicationStatus`·`ProgressOption`·`TerminationReason`)은 `src/utils/statusFlow.ts`로 옮기고, `features/home/types.ts`는 거기서 가져와 다시 내보낸다.
- 홈 화면 동작은 바꾸지 않는다.

### 라우트·mock 연결

- `src/app/(tabs)/applications/index.tsx`: 자리표시 화면을 `ApplicationListScreen`으로 바꾼다.
- `src/api/mocks/index.ts`: `GET /me/housing-applications`를 `scope`별 mock으로 바꾼다.
  - 신청 기록 등록(-205·-207)의 중복 확인이 쓰는 `mock-record-1`은 그대로 남겨 그 흐름을 깨지 않는다.

### 진행 단계 수정 (목록에서)

- 「수정 ⌄」 → 팝오버에서 고르면 mock 상태만 바꾼다(쿼리 캐시 갱신). 실제 저장(B4)은 별도 Story다.
- 상태 모름 카드의 「진행 단계 알려 주기 ›」도 같은 팝오버를 연다(완료 기준 3).
- 「계약 완료」를 고르면 축하 시트 → 종료 탭(Figma 시안 C)은 -208에서 한다. 이 Story에서는 고른 상태만 반영한다.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test`
- 단위 테스트
  - `api.ts` 변환: 직접 입력, 날짜 상태 3종, D-day
  - `nextAction.ts`: 상태별 문구
- 웹(375×812) mock 모드 스크린샷
  - 진행 중 목록: 4종 카드 + 직접 입력
  - 종료 목록
  - 0건 2종, 불러오기 실패
  - 「수정 ⌄」 팝오버
- 홈 → 「전체 보기」로 신청 관리 탭에 오는지 확인. 홈 진행 단계 팝오버가 그대로 동작하는지도 확인(공용 이동 회귀).

## 하지 않을 것

- 실제 API 연동(B2·B4), 상태 저장
- 신청 상세(-208), 과거 신청 상세(-209), 계약 완료 축하 시트(-208)
- 신청 기록 등록 화면 새 디자인(APP-01 v3), 하단 탭 5개(⑰). 별도 티켓
- 공고별 기록 목록(`noticeId`로 거른 목록, Figma `1092:3503`). 공고 상세에서 들어오는 경로라 -208 이후로 미룬다

## 열린 질문

1. **0건 화면의 세 선택지:** 완료 기준은 「이력 등록 / 신청한 적 없음 / 잘 모름」 선택지인데, Figma 0건 화면(`1033:2573`)은 안내 문구만 있어요.
   - 「신청한 적 없음」·「잘 모름」을 고르면 무엇을 저장하는지 API에도 없어요. 지금은 고른 값만 화면에서 기억하고 안내 문구를 바꾸려고 해요.
   - 이대로 괜찮을까요? 아니면 Figma처럼 「신청 기록 등록」 하나만 둘까요?
2. **계약 완료 기록의 위치:** B2 명세는 계약 완료를 진행 중 탭에 두고 「종료 목록으로 옮기기」를 보여 줘요(이전 결정 B). 11/08 Figma는 저장하면 바로 종료로 옮겨요(시안 C).
   - mock은 C로 만들고, B2 명세 수정은 BE에 따로 알리는 걸로 할까요?
3. **기능 폴더 이름:** 신청 관리 목록·상세(-208·-209)를 함께 담을 폴더를 `src/features/application/`으로 하려고 해요. 기존 `applicationRecord`(등록)는 그대로 둬요.
