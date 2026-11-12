# S15P31A303-661 — 직접 확인 목록 줄 이름을 원문으로 바꿔 「국적」 중복 없애기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-661
- 브랜치: `fix/S15P31A303-661-direct-check-row-names`
- 계획서: [S15P31A303-661-direct-check-row-names.md](../../plan/frontend/S15P31A303-661-direct-check-row-names.md)
- 한 줄 요약: 「신청 전에 직접 확인하세요」 목록의 줄 이름과 근거 시트 제목이 항목 이름(「국적」) 대신 원문 대상(「외국인 신청 불가」, 「배우자 미등록 외국인·재외국민 신청 불가」)으로 나온다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `frontend/src/features/announcementDetail/labels.ts` | `getConditionName` 맨 앞에 직접 확인 줄 분기, 입력 타입 `NamedCondition`에 `reasonCode` 선택 칸, `isDirectCheckCondition`이 `reasonCode`만 받게 넓힘 |
| `frontend/src/features/announcementDetail/labels.test.ts` | 「직접 확인 줄 이름(-661)」 시험 4개 |
| `frontend/src/features/announcementDetail/mocks.ts` | 목업 직접 확인 줄의 원문 대상을 실제와 비슷한 문장으로, 배우자 외국인 줄 추가 |
| `docs/api/notice-analysis-api.md` | A3 `subjectLabel` 줄·`itemCode` 표 `OTHER_…` 줄에 직접 확인 줄 이름 규칙, 변경 이력 11/11 |

`DirectCheckList.tsx`·`ConditionDetails.tsx`는 고치지 않았다. 둘 다 `getConditionName`을 부르므로 목록 줄 이름과 근거 시트 제목이 함께 바뀐다. -485가 고칠 `DirectCheckList.tsx`와 겹치지 않는다.

## 3. 코드

D1은 A안(공용 함수 `getConditionName`에서 고르기)으로 정했다(11/11).

```ts
const directCheckName = subjectLabel.trim();
if (isDirectCheckCondition(condition) && directCheckName) {
  return directCheckName;
}
```

- 왜 원문 대상인가: 직접 확인 줄은 판정에 들어가지 않고 사용자가 원문을 읽고 스스로 확인하는 줄이다. 외국인 규칙과 배우자 규칙이 둘 다 항목 코드 `FOREIGNER`라 항목 이름으로는 구분되지 않는다.
- 「기타 」 접두: 칸이 없는 직접 확인 규칙(`OTHER_…`)도 원문 대상을 그대로 쓴다. 분기가 `OTHER_` 검사보다 앞에 있다.
- 원문 대상이 비면(옛 판정 기록 등) 분기를 건너뛰어 전처럼 항목 이름을 쓴다.
- 다른 곳은 바뀌지 않는다. 일반 조건 줄·순위 줄은 사유가 `DIRECT_CHECK`가 아니다. 막힌 조건(`BlockingCondition`)에는 `reasonCode` 칸이 없어 분기에 걸리지 않는다. 순위 범위의 직접 확인 줄은 원래 순위 단계에서 빠져 이 목록에 모인다(`JourneyArea`).
- `reasonCode`를 선택 칸으로 둔 이유: `getConditionName`은 `BlockingCondition`처럼 `reasonCode`가 없는 객체도 받는다.
- 「직접 확인 줄인지」는 기존 `isDirectCheckCondition` 하나로 판별한다. 이 함수가 `EligibilityCondition` 전체 대신 `reasonCode`만 받게 넓혀 `getConditionName`에서도 쓴다. 판별 기준이 바뀌면(새 사유 코드 등) 한 곳만 고치면 된다. 기존 호출처는 `EligibilityCondition`을 그대로 넘겨 바뀌지 않는다.

### 커밋 전 규칙 대조(11/11)

지영 요청으로 커밋 전에 규칙 문서를 다시 읽고 바뀐 코드와 대조했다. 읽은 것: 루트·`frontend/AGENTS.md`, [FE 함수 네이밍](../../conventions/frontend/function-naming.md), `frontend/README.md`(코드 규칙·테스트·커밋 전 검사), `frontend/src/features/README.md`(파일 역할·기능 사이 import), [티켓 작업 절차](../../workflows/ticket-workflow.md), [Git 컨벤션](../../conventions/git-convention.md).

| 규칙 | 처음 코드 | 조치 |
| --- | --- | --- |
| 같은 개념에는 같은 용어·한 곳의 판별(네이밍 1장, 공통 「최소·단순」) | `getConditionName`이 `reasonCode === DIRECT_CHECK_REASON_CODE`를 다시 비교해 `isDirectCheckCondition`과 판별이 두 곳 | `isDirectCheckCondition`을 `Pick<NamedCondition, 'reasonCode'>`로 넓혀 재사용 |
| 외부 API 이름 유지 | 입력 칸 이름 `reasonCode`는 A3 칸 이름 그대로 | 그대로 |
| 새 함수·변수 이름(동사+대상, camelCase) | 새 함수 없음. 지역 변수 `directCheckName` | 그대로 |
| 파일 역할(`labels.ts` 화면 문구, `mocks.ts` mock 응답) | 이름 규칙은 `labels.ts`, 목업 값은 `mocks.ts` | 그대로 |
| 테스트: 대상 옆 `.test.ts`, 순수 함수, 시험하려고 export 안 함 | `labels.test.ts`에 공개 함수 `getConditionName`으로 시험 | 그대로 |
| 커밋 전 검사 `lint`·`typecheck`·`format:check`·`test` | `format:check` 대신 바꾼 파일만 `npx prettier --check` | `npm run format:check` 전체 실행(통과) |
| Prettier(작은따옴표, 100칸)·LF | 시험 파일 줄바꿈 하나 어긋남 | `prettier --write`로 맞춤, 바꾼 파일 6개 CRLF 0 확인 |

백엔드 규칙은 이 티켓에 해당하지 않는다. `backend/`를 바꾸지 않았다. 석호님 리팩터링(-436 하위 패키지, -443·-434 모듈 순서·Port, -610 애그리거트 루트, -611 Card 이름·조회 서비스, -625·-626 `*QueryRepository` 필드 이름)은 모두 `backend/` 코드다. 그중 -611이 `docs/api/notice-analysis-api.md`를 고쳤지만 Card 이름 부분이라 이 티켓이 고친 A3 줄과 겹치지 않는다.

### 개발 DB 원문 대상 확인

원문 대상이 「신청자」처럼 짧으면 바꾼 뒤가 더 나빠질 수 있어 개발 DB(`housing.assessment_rule`)에서 막는 효과(`CANNOT_APPLY`·`VOID`) 규칙의 `subject_label`을 읽었다.

- 직접 확인으로 가는 규칙(방법 `SELF_CHECK`·`UNSUPPORTED`)은 대부분 「외국인 신청 불가」, 「기 거주 임차인의 배우자 중복입주 불가」, 「불법양도·전대자 재입주 제한」처럼 문장형이다.
- 「신청자」·「외국인」처럼 짧은 값은 공고 판본 1(옛 샘플 공고)의 규칙 5개뿐이다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm ci` (`frontend/`) | 성공. 새 워크트리 의존성 설치 |
| `npx jest src/features/announcementDetail/labels.test.ts` | 성공. 95개 통과, 그중 새 시험 4개(`-t "661"`로 따로 돌려 4개 통과 확인) |
| `npm test` | 성공. 64개 묶음, 801개 통과(목업 수정 뒤, 규칙 대조로 고친 뒤 다시 실행) |
| `npm run typecheck` | 성공. 오류 없음 |
| `npm run lint` | 성공. 경고·오류 없음 |
| `npm run format:check` | 성공. 처음에는 바꾼 TS 파일만 `npx prettier --check`로 봤고(시험 파일 줄바꿈 하나를 `--write`로 맞춤), 규칙 대조 뒤 전체로 다시 실행 |
| `git diff --check`, 바꾼 파일 CRLF 검사 | 공백 오류 없음, CRLF 0 |
| 웹 목업 화면(`expo start --web`, `.env` 없음 → 목업 모드) | 「제주 청년 매입임대주택」 우선공급·청년: 목록 줄이 「외국인 신청 불가」·「배우자 미등록 외국인·재외국민 신청 불가」·「공공임대 부정 입주자 신청 불가」로 나온다. 「외국인 신청 불가」 줄을 펼쳐 「공고문에서 보기 ›」를 누르면 근거 시트 제목도 「외국인 신청 불가」다. 위의 일반 조건 줄(「공공임대 계약 이력」, 「거주 지역」)과 순위 줄(「1순위 · 거주 지역」)은 그대로다 |
| 명세 diff 검토 | A3 표 두 줄과 변경 이력 한 절만 바뀜 |

- 생략·실행 불가 항목과 이유: 개발 서버 실데이터 화면은 보지 않았다. 로컬 웹은 서버 CORS 설정이 없어 실 API를 부를 수 없다(`.env.example` 안내). 머지·배포 뒤 개발 서버에서 외국인·배우자 줄이 있는 공고로 확인한다. 화면 확인용으로 만든 `.claude/launch.json`은 확인 뒤 지웠다.
- 최신 기준 브랜치 반영 여부: 브랜치는 develop `809b11ba`에서 땄다. 11/11 fetch 기준 develop은 `590f15a3`이고, 그 사이 커밋은 이 티켓이 바꾼 파일(`frontend/src/features/announcementDetail/`, `docs/api/notice-analysis-api.md`)을 건드리지 않는다.

## 5. 남은 것·위험

- 미충족 완료 기준: FE 담당 확인(`labels.ts`는 공용 코드라 머지 전 은진님 허락), 리뷰와 develop Merge.
- 남은 작업·위험:
  - 목록 체크박스·펼치기·확인 상태와 「해당하면 신청이 제한될 수 있어요」 안내를 목록 전체에 한 번만 두는 일은 -485에서 한다. -485는 11/11 지영이 가져갔고(BE -665도 지영), 지영 의견은 계획서 「-485 화면 의견」 절과 Jira -485 설명에 적었다. 줄을 펼치지 않게 되면 근거 시트를 어디서 열지 -485에서 정해야 한다.
  - 노션 FE-BE API 명세는 지영이 고친다(A3 `subjectLabel` 줄).
- 전달 상태: 커밋 전. 커밋·push·MR은 각각 허락을 받는다.
