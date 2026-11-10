# S15P31A303-334 — [FE][PRE] 서류 목록·발급 기준·체크리스트 API 연동

## 티켓·완료 기준

- 티켓: [S15P31A303-334](https://ssafy.atlassian.net/browse/S15P31A303-334)
- 브랜치: `feat/S15P31A303-334-document-api-connect` (`origin/develop` e6dd373에서 분리, worktree `.claude/worktrees/S15P31A303-334`)
- 완료 기준:
  - [ ] 10이 실제 데이터로 보인다(10-1·10-3은 11/10 [S15P31A303-630](https://ssafy.atlassian.net/browse/S15P31A303-630)으로 분리)
  - [ ] 체크하면 진행률이 오르고, 다시 로그인해도 유지된다
  - [ ] 저장 실패 시 체크가 되돌아가고 안내가 나온다
- 영향 범위: 주 담당은 FE. BE 공고 근거 A8에 대상 하나를 더한다(-187 B20 담당 이가은, A8 최근 확장 -377 홍석호에게 알림)

## 왜 필요한가

서류 체크(10)는 210에서 B20·B16·B22 호출까지 만들었지만 mock으로만 확인했어요. 실서버로 확인하면서 B20 응답 원본을 화면과 필드 하나씩 대조하니, 응답에는 있는데 화면이 놓치는 값이 있었어요(11/10).

- 한 사람 서류가 확인 필요(`decision: CHECK_NEEDED`)여도 「준비 전」 칩만 보여요. 210 계획서는 Figma 07 `1415:11`을 기준으로 했지만, 「10 서류 체크 · 아래쪽」의 빨간 「확인 필요」 칩이 할 일에서 빠졌어요(mock 「한부모가족증명서」도 같은 경우). 실서버 기록(평택송화 국민임대)은 판정 기록이 없어(`judged: false`) 서류가 `CHECK_NEEDED`·`NOT_JUDGED`로 오는데, 사용자는 확인이 필요하다는 걸 알 수 없어요
- `copies`(부수)를 표시하지 않아요. 티켓 작업 내용의 「세대원별 부수」예요
- `evidenceClauseIds`(원문 근거)를 쓰지 않아요. 왜 이 서류를 내야 하는지 공고 조항으로 보여 줄 수 있는데, 서류를 근거 대상으로 받는 API가 없어요
- 빠진 정보 줄의 「입력하기 ›」(→ 내 정보, 210에서 사람별 줄에 만듦)는 입력해도 서류 체크에 반영되지 않아요. B20은 저장된 판정을 읽어서, 그 공고 상세(02)를 다시 열어 판정이 돌기 전까지 계속 「확인 필요」로 남아요. 입력하라고 보내 놓고 결과가 안 바뀌어 혼란만 주므로 없앤다(11/10 결정)
- mock은 `reasonText`에 Figma 같은 요약(「공고문 첨부 양식 · 본인 작성」)을 넣었지만, 실서버 `reasonText`는 공고 원문 조건 문장이에요. mock이 실서버와 달라 차이가 가려졌어요

10-1(B21)·10-3(B20 `stage`)은 붙일 화면(211·212, 해야 할 일)이 없어 -630으로 분리했어요(11/10).

## 할 일 — 파일 단위

### BE — A8에 서류 근거 대상 추가

- `backend/src/main/java/com/oinkoink/domain/notice/application/NoticeEvidenceService.java`: 대상 `DOCUMENT_REQUIREMENT`(대상 id = B20 `requirementId`)를 더한다. 현재 공고 버전·규칙 차수에서 `evidence_link`의 `owner_kind = doc_requirement` 조항을 찾는다(`findOwnerClauseIds`, -377 `DUPLICATE_RESTRICTION`과 같은 방식). 그 요건이 없으면 `404 SUBJECT_NOT_FOUND`
- `backend/src/main/java/com/oinkoink/domain/notice/presentation/api/NoticeEvidenceApi.java`: OpenAPI 설명에 대상 추가
- `backend/src/test/java/com/oinkoink/domain/notice/…`: 서류 근거를 찾는 경우·없는 요건 404 테스트(기존 `NoticeEvidenceServiceTest`·`NoticeEvidenceControllerTest` 방식)
- `docs/api/notice-analysis-api.md`: A8 대상 표에 `DOCUMENT_REQUIREMENT`, B20 `evidenceClauseIds` 설명에 「A8 `DOCUMENT_REQUIREMENT`로 연다」, 변경 기록(11/10 -334)

### FE — 서류 체크

- `frontend/src/features/documentCheck/checklist.ts`
  - 한 줄 칩: 한 사람 서류가 확인 필요이고 아직 준비 전이면 「확인 필요」. 준비 완료·마이데이터로 바꾸면 그 상태가 이긴다
  - 확인 필요 이유: `NOT_JUDGED`는 「조건을 확인하고 제출 필요 여부를 확인해 주세요」(11/10 결정), `INFO_MISSING`은 지금 문구 「정보가 없어 확인이 필요해요」 유지
  - 부수 문구: `copies`가 2 이상이면 「n부」, 아니면 없음
- `frontend/src/features/documentCheck/checklist.test.ts`: 위 세 가지 테스트
- `frontend/src/features/documentCheck/screens/DocumentChecklistScreen.tsx`
  - 「확인 필요」 칩 스타일(Figma 「10 서류 체크 · 아래쪽」의 빨간 칩)
  - 한 사람 서류도 확인 필요면 줄 아래에 이유 한 줄(사람별 줄과 같은 문구)
  - 「입력하기 ›」 제거(한 사람 줄·사람별 줄 모두)
  - 이름 옆 부수(「3부」, Figma 「10 서류 체크 · 서류제출 대상」)
  - `evidenceClauseIds`가 있고 공고에 연결된 기록이면 「공고문에서 보기 ›」. 누르면 근거 시트(`features/evidence`의 `EvidenceSheet`, 기능 사이 import 규칙상 가져와도 되는 컴포넌트)를 `DOCUMENT_REQUIREMENT`·`noticeId`(B3 상세, 이미 화면이 부름)로 연다. 원문 보기는 다른 화면처럼 `/documents/[documentId]`로 간다
- `frontend/src/features/evidence/types.ts`·`routeParams.ts`: 대상 종류와 A8 대상 목록에 `DOCUMENT_REQUIREMENT`
- `frontend/src/features/documentCheck/mocks.ts`: `reasonText`를 실서버처럼 공고 원문 문장으로, 확인 필요 한 사람 서류(`NOT_JUDGED`), `copies` 있는 서류, `evidenceClauseIds` 있는 서류
- `frontend/src/features/evidence/mocks.ts`·`frontend/src/api/mocks/index.ts`: A8 `DOCUMENT_REQUIREMENT` mock 응답(필요한 만큼)

## 검증 — 단계 → 확인 방법

1. BE: 저장소 wrapper로 테스트(`backend/` `./gradlew test`, Windows는 UTF-8 설정 필요). 새 테스트 포함 통과
2. FE: `npm run typecheck`·`npm run lint`·`npm run format:check`·`npm test -- --ci`
3. 에뮬레이터 mock → 확인 필요 칩·이유 줄, 「3부」, 체크하면 칩이 준비 완료로, 「공고문에서 보기 ›」로 근거 시트·원문 뷰어가 열린다, 「입력하기 ›」가 없다
4. 에뮬레이터 실서버(평택송화 기록) → 「본인 행정정보 제공요구서」에 「확인 필요」 칩과 이유 줄, 체크하면 준비 완료. 이 서류는 `evidenceClauseIds: []`라 「공고문에서 보기 ›」가 없는 것이 맞다
5. 실서버 A8 `DOCUMENT_REQUIREMENT`는 배포 전이라 로컬 BE로만 확인할 수 있다. 로컬 BE를 띄울 수 없으면 테스트로 갈음하고 결과 문서에 적는다
6. 실서버 확인 결과(11/10, 코드 변경 전)는 결과 문서에 이미 적었다: 목록·체크·진행률·재시작 유지·제출 뒤 읽기 전용·제출 취소

## 하지 않을 것

- **판정 자동 요청(A2)**: 판정 기록이 없을 때 서류 체크가 판정을 돌리면, 틀리거나 오래된 내 정보로 「불필요」가 된 서류가 접혀 사용자가 놓칠 수 있어요. 판정 전에는 모두 확인 필요로 두는 쪽이 안전해 하지 않는다(11/10 결정)
- **창(시트)에서 답하기·「당시 상황으로 하기」**: `checkQuestion`은 -392·-415 이후 AI가 만들지 않아 항상 비어요. 서류 빠진 칸을 시트로 묻는 것과 공고 전용 답 저장은 02 판정과 ADR 0020에 걸친 정책 결정이라 따로 정한다
- 서류 근거 전용 API — A8 확장으로 한다(11/10 결정). 「신청 당시 공고 버전」 원문이 필요해지면 그때 검토
- 판정 결과로 「불필요」 서류를 접을지 보일지(이미 판정된 경우 포함) — 기획 결정
- 서류 줄 아래 문구를 Figma 요약 모양으로 바꾸기 — 실서버 `reasonText`(원문)를 그대로 쓴다(11/10 결정)
- 오프라인 저장 실패 때 오류 화면 — 앱 전체 방식과 같아 그대로 둔다(11/10 결정)
- 10-1 서류 상세(B21)·10-3 미리 보기, B16 `warnings`, B22 `basis`·`groups`(07 카드 몫)
- 테스트 기록 정리(삭제) 여부 결정

## 담당자에게 알릴 것(결과 문서에 남김)

- 이가은(-187 B20, ADR 0020 결정): A8 `DOCUMENT_REQUIREMENT` 추가, 평택송화 추출 데이터(서류 1건, `nextStage`·근거 없음), 미룬 판정 시점 정책(자동 판정·빠진 칸 반영·「당시 상황으로」 답·불필요 서류 접기), ADR 0020 구현 상태(`send-fact-history`, 「신청일 기준」 신청일 처리 — 엔진이면 임지영과 함께)
- 홍석호(A8 -377): A8 `DOCUMENT_REQUIREMENT` 리뷰
- 김예원(-210·211·212): 한 사람 확인 필요 칩 추가, 「입력하기 ›」 제거, mock `reasonText` 실서버 모양으로 변경

## 전달 방식

커밋은 BE(feat)·FE(feat)·문서(docs)로 나눠요. A8 변경을 BE 담당자가 빨리 볼 수 있게 10까지 MR로 올리고, 10-1·10-3은 -630에서 새 브랜치로 이어 가요(11/10 결정).

## 열린 질문

- 없음. 문구는 11/10에 정했다(`NOT_JUDGED` 이유 「조건을 확인하고 제출 필요 여부를 확인해 주세요」, 근거 링크 「공고문에서 보기 ›」). 원문 열기(A9)는 원문 뷰어가 근거의 파일 id로 이미 부르므로 바꾸지 않는다
