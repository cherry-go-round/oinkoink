# S15P31A303-842 — 신청 기록 등록 화면을 11/16 확정 시안으로 바꾸기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-842
- 브랜치: `feat/S15P31A303-842-record-form-redesign` (-803 브랜치 위에서 땄다. -803이 먼저 머지되어야 한다)
- 계획서: [S15P31A303-842-record-form-redesign.md](../../plan/frontend/S15P31A303-842-record-form-redesign.md)
- 한 줄 요약: 기록 등록 ②·③·④를 Figma 08 「APP-01 신청 기록 등록 · 공고 상세에서 진입 · 확정 (11/16 새 버전)」대로 바꿨다. ②는 칸 하나를 한 화면에 고르기 줄로 묻고, ③은 토스페이스 아이콘과 풀이, ④는 「이대로 기록할까요?」와 흰 카드·빨간 중복신청 줄이다.

## 2. 구조

새 파일

| 파일 | 하는 일 |
| --- | --- |
| `housingApplicationForm/components/RecordChoiceRow.tsx` | 이 흐름의 고르기 줄. Choice Row 모양 + 풀이 한 줄 + 앞 토스페이스, 고른 줄만 하늘 바탕·굵은 남색·✓. 글자 Body/14 |
| `housingApplicationForm/hooks/useStepSlide.ts` | 화면이 바뀔 때 본문만 옆으로 밀리며 나타남(24px + 페이드, 200ms, 뒤로는 반대, 첫 화면·「동작 줄이기」는 그대로) |
| `assets/icons/tossface/u1F4DD.svg`·`u1F4C4.svg`·`u23F3.svg`·`u1F3E1.svg` | 토스페이스 원본(📝📄⏳🏡). 출처 표 `LICENSE.md`에 적었다 |
| `assets/images/mascot/pig-documents.png` | ④ 확인 돼지(Figma `Brand/Mascot · Pose=Documents` 원본 1254px) |

바뀐 파일

| 파일 | 바뀐 것 |
| --- | --- |
| `screens/ApplicationRecordScreen.tsx` | 위 단계 표시 「1/3」(Body/16 Bold), 뒤로 버튼은 공통 `Icon`(`chevron-left`), 본문 밀림, ② 칸별 화면 연결 |
| `hooks/useApplicationRecordFlow.ts` | ② 지금 칸·다음 칸·이전 칸(`itemField`, `goToNextItem`, `answerAndGoNext`), 뒤로 가기가 ② 칸을 거꾸로 거친다 |
| `flow.ts`·`flow.test.ts` | ②에서 물을 칸 목록(`listItemFields`: 자동으로 채운 칸은 묻지 않음), 칸 답 여부(`isFieldAnswered`)와 테스트 2개 |
| `labels.ts` | 칸 제목, 신청자 유형 풀이(FE 고정), 진행 단계 풀이, 선정순위 자격 이름·순위 목록 |
| `components/RecordItemStep.tsx` | 드롭다운 + 시트 → 칸 하나 화면(공고 줄은 첫 화면만, 「기억나지 않아요 ›」), 선정순위는 순위 탭 + 자격 목록 + 「여기에 없거나 잘 모르겠어요」 |
| `components/CurrentStatusStep.tsx` | 「지금 어느 단계인가요?」, 토스페이스 + 풀이, 「이 외」 미선정·취소·포기 반쪽 칸. 「그 외 종료」·「잘 모르겠어요」 없음 |
| `components/RecordConfirmStep.tsx` | 「이대로 기록할까요?」 + 돼지, 흰 카드(공고 로고·이름·부제, 줄 사이 구분선·화살표 없음), 버튼 「기록하기」 |
| `components/RecordCards.tsx` | 그라데이션 중복신청 상자 → 빨간 안내 줄(`DuplicateNoticeLine`). 직접 입력이 쓰는 카드는 그대로 |
| `components/StepLayout.tsx` | 제목 위 줄(`topContent`)·제목 옆 그림(`headerImage`) 자리 |
| `components/Tossface.tsx`, `theme/spacing.ts` | 토스페이스 이름 4개, `recordConfirmMascot: 80` |

## 3. 코드

- **칸 하나 = 화면 하나.** 기존 B9 규칙(칸 표시·앞 칸에 따른 활성·하나뿐이면 자동 선택)을 그대로 두고, 「지금 물을 칸」만 `listItemFields`로 계산한다. 앞 칸을 고르면 뒤 칸이 생기거나(공급구분) 빠지므로(자동 선택) 매번 다시 센다. 처음부터 물을 칸이 없으면 ②를 건너뛴다.
- **「기억나지 않아요」는 바로 다음 화면.** 답을 바꾸고 다음 칸을 세는 일을 한 번에 해야 해서(`answerAndGoNext`) 바뀐 답으로 다음 칸을 센다. 값을 고르면 「다음」을 눌러 넘어간다.
- **선정순위.** 순위가 같은 자격이 하나면 탭을 누르는 것이 곧 그 자격을 고르는 것이고, 여럿이면 「어떤 자격으로 n순위가 됐나요?」 목록을 보인다. 「모름」 탭과 「여기에 없거나 잘 모르겠어요」는 모름 답이다.
- **글자 크기.** 앱 글자 규칙(Foundations 단계만, -697)에 따라 시안의 15는 14, 단계 숫자 SemiBold는 Bold로 바꾸고 Figma 확정 시안도 같은 값으로 고쳤다.
- **중복신청 안내(열린 질문 1).** 기록 전에는 공고별 계산 문구(B15)를 받을 API가 없어, 진행 중 기록이 있을 때만 고정 문구 「공고의 중복신청 조항을 꼭 확인해 주세요」를 빨간 줄로 보이고 누를 곳은 두지 않았다.
- **유형 풀이(열린 질문 2).** 서버 값이 아니라 FE 고정 문구다(`APPLICANT_DESCRIPTIONS`).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` | 통과 |
| `npm run lint` | 통과 |
| `npm run format:check` | 통과 |
| `npm test` | 109개 묶음 1221개 통과(`flow.test.ts`에 2개 추가) |
| 웹 목(8087) `mock-record-seoul` | 1/3 유형(청년·신혼부부 + 풀이) → 1/3 공급구분 → 1/3 선정순위(자격 하나뿐인 1순위는 탭으로 바로 선택) → 2/3 현재 상태(토스페이스, 「이 외」) → 3/3 「이대로 기록할까요?」(돼지, 흰 카드, 빨간 중복신청 줄, 같은 기록 카드) |
| 웹 목 `mock-record-jeju` | 첫 화면 LH 로고 + 회색 공고 이름, 추천 청년 선택됨, 공급구분(자동)은 묻지 않음, 1순위 자격 셋 + 「여기에 없거나 잘 모르겠어요」, 뒤로 가기로 유형 화면 |

- 생략·실행 불가 항목과 이유
  - 본문이 밀리는 움직임(200ms)은 웹 목에서 눈으로만 넘겨 봤고, 「동작 줄이기」 켠 상태는 확인하지 못했다
  - 실기기(안드로이드) 확인은 하지 않았다
- 최신 기준 브랜치 반영 여부: -803 브랜치(`origin/develop` 0bd5f68d 위) 위에서 작업했다. 검사 직전 develop은 그대로다

## 5. 남은 것·위험

- 미충족 완료 기준: 없음
- 남은 작업·위험
  - -803이 먼저 머지되어야 한다(같은 화면 파일의 「등록 뒤 공고 상세로 돌아가기」를 이어 씀)
  - ④ 확인 화면의 위쪽 연분홍 그라데이션 배경은 넣지 않았다(다른 단계와 같은 흰 바탕). 시안과 맞추려면 따로 정한다
  - 중복신청 빨간 줄의 공고별 계산 문구는 BE 지원이 생기면 따로
  - 직접 입력 흐름(①에서 「직접 입력」)은 모양을 바꾸지 않았다(단계 숫자 표시만 같이 바뀜)
- 전달 상태: 커밋·push·MR 전
