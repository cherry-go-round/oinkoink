# S15P31A303-211 — [FE][PRE] PRE-03 서류 상세 화면 (10-1a·10-1b)

## 1. 머리말

- 티켓: [S15P31A303-211](https://ssafy.atlassian.net/browse/S15P31A303-211)
- 브랜치: `feat/S15P31A303-211-document-detail`
- 계획서: [S15P31A303-211-document-detail.md](../../plan/frontend/S15P31A303-211-document-detail.md)
- 한 줄 요약: 서류 체크에서 서류 이름을 누르면 서류 상세(10-1a 공고문 양식·10-1b 외부 발급)가 열린다. B21 API와 mock을 붙였다. 실서버 확인은 -630에서 한다.

## 2. 구조

- 라우트: `frontend/src/app/applications/[applicationId]/documents/[requirementId].tsx` → `DocumentDetailScreen`
- `frontend/src/features/documentCheck/`
  - `types.ts`: B21 `DocumentDetailResponse`, `IssueCriteria`. mock 전용 `generalGuides`(TODO: 서류 사전)
  - `api.ts`: `getDocumentDetail` — B21
  - `queryKeys.ts`: `detail(applicationId, requirementId)`
  - `documentDetail.ts`(새 파일): 기준일 문구, 10-1b 행·출처(공고 기준·일반 안내), 양식 서류 판별, 작성 요령 항목
  - `mocks.ts`: B21 mock. mock-record-1 서류마다 기준 종류를 하나씩 둔다
  - `screens/DocumentDetailScreen.tsx`(새 파일)
  - `screens/DocumentChecklistScreen.tsx`: 서류 이름을 누르면 상세로 간다(체크 칸·상태 칩은 그대로)
  - 테스트: `documentDetail.test.ts`
- `api/mocks/index.ts`: B21 경로를 B20 목록 경로보다 먼저 연결

## 3. 코드

- **기준일은 만들지 않는다:** 발급 기준일은 B21 `issueCriteria.text`를 그대로 보인다(완료 기준 1).
  - 공고일 기준은 BE가 이미 날짜를 넣어 준다.
  - 신청일·제출일 기준은 「신청일 기준 14일 이내 발급분」처럼 문구만 있다.
  - 기준이 없거나 `missing`이면 「발급 기준일 공고 미기재 — 공급기관 확인 필요」를 칩 없이 보인다.
- **공고 기준 · 일반 안내:** 10-1b 행 값 아래에 칩을 붙인다(완료 기준 2).
  - 공고 값이 있으면 「공고 기준」(하늘색), 없고 서류 사전 값이 있으면 「일반 안내」(회색·테두리), 둘 다 없으면 행을 숨긴다.
  - B21에는 서류 사전이 없어(명세 「미정(데이터 없음)」) `generalGuides`는 mock만 채운다(결정 1). 실서버에서는 모든 값이 「공고 기준」이다.
- **실격 경고:** `disqualifyNotes`가 있으면 빨간 상자 「이렇게 내면 실격될 수 있어요」(완료 기준 3). 양식 서류·발급 서류 모두.
- **10-1a / 10-1b 나누기:** `acquireTypes`에 `NOTICE_FORM`·`POST_FORM`이 있으면 10-1a(왜 필요해요?·작성 요령·양식)이고, 그 밖은 10-1b(행 표)다.
  - 양식 파일이 있으면 하단 「양식 받기」(원문 뷰어, 파일 처음부터)다.
  - 없으면 「공고문 안에 양식이 있어요」 + 「공고문 열기 ›」(B21 `sourceUrl`)를 보인다.
- **「왜 필요해요?」·대상·부수:** B21에 없어 B20 목록(같은 캐시 키)에서 같은 `requirementId`를 찾는다.
- **준비 완료로 표시:** 그 서류의 모든 대상을 B16 `PREPARED`로 저장하고 목록으로 돌아간다(결정 2).
  - 이미 모두 준비했으면 「준비 완료」로 비활성이다.
  - 그 단계를 「제출했어요」로 기록했으면(읽기 전용) 버튼이 없다.
  - 저장 뒤 서류 목록·진행률·다음 할 일·신청 목록을 다시 받는다.
- **체크리스트 진입:** 서류 이름 글자를 링크(`accessibilityRole="link"`)로 했다. 줄 전체를 누르게 하면 안쪽 체크 칸·상태 칩·「공고문에서 보기」와 겹치기 때문이다.

### Figma와 다른 점

- 「공고문 열기 ›」는 공고 원문 파일 뷰어가 아니라 B21 `sourceUrl`(기관 공고 페이지)을 연다. B21에 공고문 파일 id가 없다.
- 10-1b에도 실격 경고가 있으면 보이고, 10-1a에서도 실격 사유가 있으면 보인다(mock 동의서 「서명이 하나라도 빠지면…」).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` (`frontend/`) | 성공 |
| `npm run typecheck` (`frontend/`) | 이번 변경 파일은 오류 없음. 오류는 추적하지 않는 기존 중복 파일(`* 2.ts`·`* 3.ts`)에서만 난다 |
| `npm run format:check` (`frontend/`) | 이번 변경 파일은 통과. 추적하지 않는 기존 파일 `announcementDetail/types 3.ts`만 경고 |
| `npm test` (`frontend/`) | 58개 스위트, 726개 테스트 통과(새 `documentDetail.test.ts` 10건 포함, develop 반영 뒤 다시 실행) |
| 웹 mock(375×812) 국민기초생활수급자 증명서 | Figma `1642:1766`과 같은 배치. 발급처·기준일·제출 방법 「공고 기준」, 온라인 발급 「일반 안내」, 실격 경고 상자(완료 기준 2·3). 「해당하면 내는 서류」 목록에서 들어감 |
| 웹 mock 가족관계증명서 | 발급 기준일 「신청일 기준 14일 이내 발급분」, 날짜 없음(완료 기준 1) |
| 웹 mock 개인정보 동의서 | 10-1a 양식 파일 없음(Figma `1721:3759`): 왜 필요해요?·작성 요령 3줄·「공고문 안에 양식이 있어요」·실격 경고 |
| 웹 mock 금융정보 제공 동의서 | 10-1a 양식 파일 있음: 하단 「양식 받기」 + 「준비 완료로 표시」 |
| 웹 mock 준비 완료로 표시 | rebase 전 mock에서 동의서(본인만 준비)를 누르면 목록으로 돌아가 「준비 완료」, 진행률 4/10 → 5/10. rebase 뒤에는 다시 누르지 않았다(저장 코드는 바뀌지 않음) |

- 생략·실행 불가 항목과 이유:
  - 실서버 B21: mock 모드만 확인했다(-630 범위). 로그인이 필요하고 로컬 BE를 띄우지 않았다.
  - 「양식 받기」로 원문 뷰어를 여는 것은 누르지 않았다. mock 파일 id가 A9 mock에 없을 수 있어서다. 기존 원문 뷰어 라우트에 `documentId`만 넘긴다.
  - iOS·Android는 확인하지 않았다.
  - 시작 전 로컬 `node_modules`에 develop의 새 의존성(카카오 SDK)이 없어 `npm ci`로 설치했다. `package-lock.json`은 바꾸지 않았다.
- 최신 기준 브랜치 반영 여부: 처음 push 뒤 develop에 -638(서류 목록을 서류 묶음으로 나누기)이 먼저 머지되어 MR이 충돌했다. `origin/develop` 74bf090f로 rebase했다.
  - 충돌 2곳(`documentCheck/mocks.ts` 머리 주석·import, `DocumentChecklistScreen.tsx` 서류 이름 글자)은 양쪽을 합쳤다.
  - -638이 mock 서류를 바꿔, 상세 mock을 새 서류에 다시 붙였다(양식 있음 → 금융정보 제공 동의서, 일반 안내·실격 → 국민기초생활수급자 증명서). 목록 API의 `includeNotRequired` 인자가 없어진 것도 맞췄다.
  - -638이 더한 「해당하면 내는 서류」 목록 줄에도 상세 링크를 붙였다.
  - rebase 뒤 lint·typecheck·format:check·전체 테스트와 웹 확인(위 표)을 다시 했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음(mock 기준). 단, 「일반 안내」는 서류 사전 데이터가 생기기 전까지 mock에서만 보인다.
- 남은 작업·위험:
  - -630: B21 실서버 연동 확인
  - 서류 사전(일반 안내) 데이터·API 담당이 정해지지 않았다(명세 「B20·B21 추가 확인」)
  - 양식 쪽으로 바로 열기(1차 범위 밖), 10-3 단계별 미리 보기(-212)
- 전달 상태: 커밋·push·MR 전. 커밋 허락이 필요하다.
