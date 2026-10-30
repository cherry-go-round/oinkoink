# S15P31A303-196 — [FE][NTC·ELG] NTC-01 공고 목록 화면 (01·01-1)

## 1. 머리말

- 티켓: [S15P31A303-196](https://ssafy.atlassian.net/browse/S15P31A303-196)
- 브랜치: `feat/S15P31A303-196-notice-list` (`origin/develop` 512d3a9에서 분리)
- 계획서: [S15P31A303-196 계획](../../plan/frontend/S15P31A303-196-notice-list.md)
- 한 줄 요약: Figma 공고 목록 모음(`349:109`)을 목 데이터로 동작하는 화면으로 옮겼다. 탭 3개·필터 칩·전체 필터 시트·공고 카드·상태 배지·빈 화면이 동작하고, 명세·DB에 없거나 백엔드와 다른 요소는 옮기지 않았다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/announcements/types.ts` | 새 파일. 탭·카드·배지·접수일·필터 타입 |
| `frontend/src/features/announcements/labels.ts` | 새 파일. 코드 → 화면 문구, 필터 선택지 순서, 탭별 정렬 문구 |
| `frontend/src/features/announcements/mocks.ts` | 새 파일. Figma 카드 9장 + 제주 청년매입 카드, 처음 관심 지역 |
| `frontend/src/features/announcements/filters.ts` | 새 파일. 목 데이터 거르기, 지역 칩 문구, 선택 토글 |
| `frontend/src/features/announcements/screens/AnnouncementListScreen.tsx` | 새 파일. 목록 화면과 빈 화면 분기 |
| `frontend/src/features/announcements/components/` | 새 파일 4개: `StatusTabs`, `FilterChips`, `FilterSheet`, `AnnouncementCard` |
| `frontend/src/components/Badge.tsx` | 새 공통 컴포넌트. Figma Badge Small의 Info·Error |
| `frontend/src/components/EmptyState.tsx` | 새 공통 컴포넌트. 빈 화면 문구와 버튼 1~2개 |
| `frontend/src/components/Button.tsx` | Light 변형 추가 |
| `frontend/src/components/BottomNavigation.tsx` | 탭별 활성·비활성 아이콘 분리 |
| `frontend/src/app/announcements/index.tsx` | Placeholder → 목록 화면. `status` 파라미터로 첫 탭을 정한다 |
| `frontend/src/theme/colors.ts`, `spacing.ts` | 탭 밑줄 색, 탭·시트 칩·빈 화면 크기 추가 |
| `frontend/assets/icons/tab-home.svg`, `tab-announcement-active.svg` | Figma에서 받은 하단 탭 아이콘 |

## 3. 코드

- **타입을 한 파일에 모음**: 홈(-195)과 같이 `types.ts`만 API 응답에 맞춰 바꾸면 되게 했다. 카드에는 목 데이터 필터용 값(지역·신청대상·공급유형)도 있는데, API를 연결하면 서버가 거르므로 주석으로 구분했다.
- **배지는 계산하지 않음**: 목 데이터가 배지 종류와 값(D-n, 마감 시각)을 갖고, 카드는 종류 → 문구·색만 바꾼다. 마감 D-n은 Figma 배지 모음(10/28 결정)대로 D-2부터 빨간색이다.
- **일정 미확정 표시**: Figma 카드 예시처럼 배지가 아니라 접수일 줄에 '유형별 접수일 상이' 등을 쓴다(`ReceiptSchedule`).
- **필터**: 지역은 관심 지역을 쓰고, 칩을 누르면 전체 필터 시트가 열린다(칩별 선택창은 Figma에 없음). 시트에서 고르는 동안 '공고 n건 보기' 건수가 바로 바뀌고, 적용해야 목록에 반영된다. '초기화'는 지역을 두고 나머지만 비운다.
- **지역 변경**: 홈의 관심 지역 선택 시트를 그대로 재사용했다. 저장하지 않으므로 이 화면 안에서만 바뀐다.
- **빈 화면**: 신청대상·공급유형·공급주체를 골랐으면 '필터 초기화', 아니면 탭별 관심 지역 안내(+다른 탭 보기·지역 변경). 마감 탭 지역 안내는 Figma에 없어 같은 형식으로 맞췄다.
- **처음 관심 지역**: Figma 칩은 '서울 외 1'이고 시트에는 '서울 전체 · 경기 구리시'지만, 카드에 경기 여러 시가 나와 엄격히 거르면 카드가 숨는다. 그래서 '서울 전체 · 경기 전체'로 두었다. 칩 문구는 Figma와 같다.

옮기지 않은 요소(스크랩, 조회수, 단지 이미지, 알림, 추가 정렬, 비코드 신청대상·공급주체, 마감 조회기간, 내 판정, 모집호수)와 근거는 계획서 표에 있다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm ci` | 잠금 파일 그대로 설치. 새 의존성 추가 없음. 로컬 Node가 v22.23.2라 `engines`(>=24.3) 경고가 나옴 |
| `npm run typecheck` | 통과 |
| `npm run lint` | 통과 |
| `npm run format:check` | 통과 |
| Expo 웹(`npx expo start --web`, 375×812) — 접수 중 탭 | 카드 3장, '마감 임박순', 배지 '오늘 17:00 마감'·'마감 D-2'(빨강)·'마감 D-5' 확인 |
| 필터 시트 → 영구임대 선택 | '공고 0건 보기'로 바로 바뀜, 적용 시 '현재 조건에 해당하는 접수 중 공고가 없어요' + '필터 초기화' |
| '필터 초기화' | '접수 중 공고 3건'으로 돌아옴 |
| 접수 전 탭 | 카드 3장, '내일 접수 시작!'·'접수 시작 D-8', 셋째 카드 '유형별 접수일 상이' |
| 지역 칩 → 필터 시트 '변경 ›' → 관심 지역 시트에서 전국 적용 | 칩이 '전국'으로, 접수 중 4건에 제주 청년매입 카드('마감 D-7'·'정정') 표시 |
| 제주 청년매입 카드 누름 | `/announcements/lh-jeju-youth-purchase`(공고 상세 Placeholder)로 이동 |
| 홈 '접수 전' 칸 누름 | `/announcements?status=beforeReceipt`로 접수 전 탭이 열림 |
| 마감 탭 | 카드 3장, '최근 마감순', 성북 카드 '공고 취소' |

- 생략·실행 불가 항목과 이유: Android 실기기·에뮬레이터 실행은 하지 않았다(웹으로만 확인). 화면 단위 자동 테스트는 저장소에 테스트 환경이 없어(S15P31A303-56 미진행) 작성하지 않았다.
- 최신 기준 브랜치 반영 여부: `git fetch` 후 `origin/develop`이 분리 시점과 같은 512d3a9임을 확인했다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - Jira "앱을 다시 켜도 필터 유지": 기기 저장소를 추가하지 않기로 해(계획서 열린 질문 1) 충족하지 않는다.
  - Jira 본문의 "내 판정 결과 뱃지"(ELG-03)·판정 필터(NTC-03): 보류. Figma에도 '보류·숨김'으로 표시돼 있다.
- 남은 작업·위험:
  - 백엔드 답변(탭 구조, 전체 건수, 모집호수, 관심 지역 저장 위치, 공급유형 코드 이름)에 따라 `types.ts`·`labels.ts`·목 데이터를 고쳐야 한다. 특히 `SupplyDisplayType` 코드는 임시값이다.
  - 하단 탭 문구가 '신청 관리'인데 Figma는 '내 신청'이다. 하단 탭(S15P31A303-192) 범위라 고치지 않았다.
  - 관심 지역이 홈과 공고 목록에서 따로 관리된다. 저장 API가 생기면 한 곳에서 불러와야 한다.
  - 검색 아이콘은 누름 동작이 없다(검색 화면 미정).
- 전달 상태: 로컬 브랜치에 커밋했다(화면 코드 1개, 계획서·결과 문서 1개). push·MR은 별도 승인이 필요하고, 머지는 사람이 한다.
