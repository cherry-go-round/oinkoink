# S15P31A303-325 — 판정 응답 타입을 실제 BE 응답에 맞추기 (후속)

## 1. 머리말

- 티켓: [S15P31A303-325](https://ssafy.atlassian.net/browse/S15P31A303-325)
- 브랜치: `fix/S15P31A303-325-assessment-contract-sync` (origin/develop `b584f62`에서 분리)
- 계획서: [S15P31A303-325 후속 계획](../../plan/frontend/S15P31A303-325-assessment-contract-sync.md)
- 한 줄 요약: 개발 서버 OpenAPI(A1)와 develop의 BE 코드(A3, -251)에 FE 판정 타입을 맞췄다. `failureReason`을 받아 공고 분석 실패와 판정 요청 실패를 다르게 보인다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/announcementDetail/types.ts` | `AssessmentFailureReason`, `AnalysisResponse.failureReason`. A3 `basis.noticeDate`·`basis.profileUpdatedAt`·`conditions[].itemCode`·`postApplyConditions[].itemCode`를 null 가능으로 |
| `frontend/src/features/announcementDetail/labels.ts` | FAILED 히어로 설명을 원인별로. 조건 이름 함수가 `itemCode: null`을 받도록 |
| `frontend/src/features/announcementDetail/components/AnalysisStatePanel.tsx` | FAILED + `ANALYSIS_FAILED`면 '다시 시도' 대신 '공고 원문 보기' |
| `frontend/src/features/announcementDetail/mocks.ts` | 모든 시나리오에 `failureReason`. '분석 실패' → '요청 실패'(`REQUEST_FAILED`), '공고 분석 실패'(`ANALYSIS_FAILED`, 이전 결과 없음) 추가 |

## 3. 코드

- **대조 기준**: A1은 개발 서버 `https://oinkoink.kr/v3/api-docs`의 `AssessmentResponse`·`AssessmentTrack`·`TrackResult` 등, A3는 개발 서버에 아직 없어 develop의 `ConditionsResponse`·`AssessmentCondition` record(`@Nullable` 표시)를 봤다. 그 밖의 필드 이름·구조는 이미 같았다.
- **실패 원인 분기**: `ANALYSIS_FAILED`는 공고 분석 자체가 실패한 것이라 다시 시도해도 같다. 그래서 설명을 "공고 원문에서 직접 확인해 주세요"로, 버튼을 '공고 원문 보기'(분석 미지원과 같은 버튼)로 바꿨다. `REQUEST_FAILED`나 원인이 없으면 지금처럼 "잠시 후 다시 시도해 주세요" + '다시 시도'. 이전 결과를 흐리게 보이는 것은 두 경우 모두 그대로다.
- **null 칸**: 화면 코드는 이미 `itemCode?.`로 다뤄 런타임 동작은 바뀌지 않는다. 타입만 실제 응답과 맞췄다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` (`frontend/`) | 통과 |
| `npm run lint` (`frontend/`) | 통과(아래 참고) |
| `npm run format:check` (`frontend/`) | 통과 |
| Android 에뮬레이터(Expo Go, mock) '공고 분석 실패' | 히어로 "이 공고를 분석하지 못했어요 / 공고 원문에서 직접 확인해 주세요", 「내 분석」에 '공고 원문 보기' |
| 같은 화면 '요청 실패' | "잠시 후 다시 시도해 주세요", '다시 시도', 이전 결과 흐리게 |

- 참고: develop에 들어온 -193(로그인)이 `expo-secure-store`를 추가해 `npm install`을 다시 했다. 설치 전 결과가 `expo lint` 캐시에 남아 한 번 오류가 났고, `npx expo lint --no-cache`로 통과를 확인한 뒤 `npm run lint`도 통과했다.
- 생략·실행 불가 항목과 이유: 실제 서버 호출은 하지 않았다. 앱에 실제 토큰을 넣는 경로·실제 공고 ID(+ 판정 가능한 회원·프로필)가 아직 없고, A3는 개발 서버에 배포 전이다.
- 최신 기준 브랜치 반영 여부: origin/develop `b584f62`에서 분리, 작업 직후 새 커밋 없음.

## 5. 남은 것·위험

- 미충족 완료 기준(325 전체): '실제 API로 경로별 종합 판정이 보인다'·'경로를 바꾸면 조건별 판정이 실제 데이터로' — 실제 서버 확인 전. -193 로그인이 실제 카카오 로그인과 이어지고 BE가 A3를 배포하면, 판정 가능한 테스트 공고 ID를 받아 확인한다.
- 남은 작업·위험: 공고 분석 실패 문구는 Figma에 따로 없어 정한 문구다.
- 전달 상태: 커밋·push·MR 전. Jira 진행 중.
