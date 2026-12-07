# S0 공고 상세 · 판정·근거 API 요약 명세

- 버전: v0.3
- 기준일: 2026-10-30 (11/02 이름 변경 반영, 11/02 Notion 구조로 재배치·홈 추가, 11/04 신청 기록 API 추가)
- 대상: 공고 탐색(NTC-01~03, A11·A13), 공고 상세(NTC-04, A14~A16), 내 분석(기획 4.3·4.5·4.6·4.8, A1~A6), 근거·원문(A7~A10), 임대조건·계산(NTC-05·06, A17~A19), 홈(NTC-03·PRE-04, A20·A21), 추가 질문(USR-05·06, A22~A27), 신청 기록(APP-01~05·DUP-01, B1~B14)의 FE-BE API
- 원본: Notion 「FE-BE API 명세서(11/02)」. 구조는 Notion과 같게 두고, 저장소에서 먼저 바뀐 내용(BE 구현 반영분 등)은 Notion에도 옮긴다

## 사용 원칙

- 이 문서는 FE-BE API 계약의 기준이다. 구현하려는 화면·기능은 [빠른 탐색](#빠른-탐색)에서 찾는다.
- 엔드포인트·필드·코드 이름은 FE와 BE가 합의했다. 바뀌는 내용이 생기면 그때그때 공유하고, 공유된 변경은 이 파일에 반영한다.
- 화면 문구나 화면 구조를 이 문서와 똑같이 맞추라는 뜻은 아니다. 해당 화면을 실제 데이터로 구현할 수 있는지 확인하는 기준으로 쓴다.
- BE 구현·저장 구조와 맞지 않거나 더 적절한 방식이 있으면 이 문서를 고치고 변경 사항을 공유한다.
- [결정 기록](#reference--결정-기록)의 "답변에서 새로 나온 것"과 본문의 `검토 필요`·`미정` 항목은 확정 전에 추측으로 구현하지 않고 담당자에게 묻는다.
- 이 문서는 목표 계약이다. 현재 백엔드 구현(예: `GET /api/notices/{noticeVersionId}/judgment`)과 경로·응답 모양이 다를 수 있다.

## FUT-01 푸시 토큰·설정 계약 (-597)

토큰 API는 -598, 설정 API는 -599에서 구현했다. FE 푸시 연동은 -558·-559·-592다. 회원은 JWT에서 식별하며 OS 알림 권한 상태는 기기에서 관리한다. [알림 정책](../notification-policy.md), [백엔드 설계](../../backend/docs/notification-design.md), [발송 경로 ADR](../../backend/docs/adr/0018-push-delivery-provider.md)을 참고한다.

| 기능 | 경로 | 성공 | 설명 |
| --- | --- | --- | --- |
| 기기 등록·갱신 | `PUT /api/me/push-devices/{installationId}` | 200 | 현재 설치의 Expo 토큰과 플랫폼을 등록하거나 갱신 |
| 기기 해제 | `DELETE /api/me/push-devices/{installationId}` | 200 | 로그인한 회원의 해당 설치만 해제. 이미 해제된 경우도 성공 |
| 설정 조회 | `GET /api/me/notification-preferences` | 200 | 선택 여부와 세 항목을 조회 |
| 설정 저장 | `PUT /api/me/notification-preferences` | 200 | 세 항목 전체를 저장하고 선택 완료로 표시 |

모든 요청은 인증이 필요하다. 등록·해제 성공 응답은 `{ "success": true }`다. FE는 앱 설치별 무작위 UUID를 보관하고 토큰 변경 시 같은 설치 id로 재등록한다. 재설치·로컬 데이터 삭제 시 새 식별자가 생길 수 있다. 같은 토큰이 다른 회원으로 등록되면 기존 연결을 원자적으로 해제한다. 해제는 현재 회원 소유만 대상으로 하며 다른 회원의 설치와 없는 설치 모두 성공으로 응답한다.

등록 시 `refreshToken`은 같은 회원의 유효한 로그인 세션을 확인하고 해당 세션과 설치를 연결하는 데 사용한다. refresh token 회전에도 세션 연결은 유지된다. 로그아웃은 refresh token 폐기와 연결된 설치 해제를 한 트랜잭션에서 처리하며 다른 기기는 유지한다. FE는 서버 성공을 확인한 뒤 기기 토큰을 지운다. 이미 외부 서비스에 전달된 푸시는 회수할 수 없다.

등록 요청 예시 (`installationId`는 UUID):

```json
{ "pushToken": "ExponentPushToken[example]", "platform": "ANDROID", "refreshToken": "현재 세션의 refresh token" }
```

`platform`은 `ANDROID` 또는 `IOS`. 토큰은 Expo 토큰만 허용하며 서버는 원문을 로그에 남기지 않는다. Expo 토큰의 유효성은 외형 검사만으로 보장할 수 없다. 토큰은 발송에 필요하므로 조회 응답에 노출하지 않는다.

필수 필드 누락·지원하지 않는 플랫폼 또는 토큰 형식은 `400 VALIDATION_FAILED`, 잘못된 UUID는 `400 TYPE_MISMATCH`, 미인증은 `401 UNAUTHORIZED`, 회원이 다르거나 유효하지 않은 refresh token은 `401 REFRESH_TOKEN_INVALID`다. 다른 회원의 설치 id를 다른 토큰으로 등록하려면 `403 FORBIDDEN`이다. 오류 본문에는 회원 정보나 소유 사유를 포함하지 않지만 등록 성공 응답과 비교해 설치 id의 등록 여부를 추론할 수 있다. 동일 푸시 토큰 제출에 따른 연결 이전은 허용한다. 저장 실패는 공통 서버 오류를 따른다. 토큰은 기기 소유권을 암호학적으로 보장하지 않으므로 비밀로 취급한다.

설정 조회·저장 성공 응답의 `data` 예시:

```json
{
  "selectionCompleted": true,
  "applicationSchedule": true,
  "documentDeadline": false,
  "noticeChange": true
}
```

저장 요청은 `selectionCompleted` 없이 세 boolean을 모두 보낸다. 첫 조회는 `selectionCompleted: false`와 모두 `false`를 반환하고 푸시를 보내지 않는다. 세 항목을 모두 `false`로 저장하면 `selectionCompleted: true`이므로 미선택과 구별된다. 선택 화면을 닫거나 OS 권한을 거절한 것만으로 서버 설정을 켜지 않는다. `applicationSchedule`은 신청 일정과 지난 일정의 진행 상태 확인 푸시를 함께 제어하며 화면에는 ‘신청 일정 및 진행 상태 확인’으로 설명한다.

설정 API는 로그인한 회원의 값만 읽고 전체 교체한다. 누락·`null` 필드는 `400 VALIDATION_FAILED`, 읽을 수 없는 JSON은 `400 MALFORMED_REQUEST`, 미인증은 `401 UNAUTHORIZED`다. 회원 삭제 시 설정도 삭제된다. 동시 저장은 마지막으로 DB에 반영된 전체 값을 따른다.

푸시 `data` 예시:

```json
{ "version": 1, "type": "APPLICATION_DEADLINE", "applicationId": "123", "noticeId": "N-example" }
```

`applicationId`는 신청 기록 화면 이동에, `noticeId`는 공고 화면 이동에 쓴다. 연결 대상이 없는 필드는 `null`을 허용하며 FE는 종류와 유효한 식별자를 확인한다. 푸시를 누른 후에는 로그인 및 기존 API의 소유권 검사를 거치고, 삭제·접근 불가 대상은 안전한 화면에서 안내한다. id 형식은 해당 기존 API 계약을 따른다.

발송 접수와 receipt 성공은 기기 표시를 보장하지 않는다. 외부 응답 유실 시 제한적 재시도로 중복될 가능성은 [ADR 0022](../../backend/docs/adr/0022-push-retry-and-retention.md)에 기록한다.

| `type` | 필수 id | 이동 |
| --- | --- | --- |
| `APPLICATION_DEADLINE`, `DOCUMENT_DEADLINE`, `STATUS_CONFIRMATION` | `applicationId` | 신청 기록 화면 |

정정·취소 알림 종류와 이동 계약은 이번에 정하지 않고 후속 검토한다. `noticeChange` 설정 필드는 세 항목으로 계획된 FE 화면을 위한 자리이며 실제 발송을 뜻하지 않는다.

그 외 id는 없으면 `null`이다. 알 수 없는 `version`이나 `type`, 누락된 필수 id는 임의 화면으로 이동하지 않고 앱의 안전한 기본 화면을 연다. 로그인 전 알림을 눌렀을 때 로그인 후 원래 대상을 재개할지 여부는 FE와 확인이 필요하다.

이 버전은 **화면 문장은 FE가 생성한다**는 결정과 추출·판정 담당 답변(10/30)을 반영했다.

---

## 변경 이력

### v0.3에서 바뀐 것

- 비교 재료의 비교 방식·단위·집계를 추출 쪽 조건식 표기(`<=`, `KRW/month`, `sum`)로 맞춤
- 대상 항목 코드 목록 추가(5장, 소득·자산을 묶은 조건은 `INCOME_ASSET`), `OTHER_…` 조건 표시용 `subjectLabel` 추가
- 지역 값은 행정구역 코드가 아니라 지역 이름 문자열
- 기준표에서 찾은 기준값이면 `threshold.ref`에 기준표 ID·축 값·원문 이름이 온다
- 나이는 FE가 기준일로 만 나이를 계산한다
- 가점 항목에 만점·사유·빠진 칸이 들어온다(판정 275)
- 선정 방식 `rankLevels`를 순위별로 묶음(한 순위에 규칙이 여럿일 수 있음)
- 예비입주자 기간 코드 수정(`MONTHS`, `WINNER_ANNOUNCE`)
- 근거 위치의 표 행·엑셀 행 모양을 추출 데이터에 맞춤

### 11/02 용어사전·추출 코드에 맞춘 것

BE 구현 전 이름 변경이다. 용어는 [용어](#용어) 참고.

- 자격 판정 이름을 용어사전 영문(Assessment)으로 통일: `/analysis` → `/assessment`, `/me/evaluations/{evaluationId}` → `/me/assessments/{assessmentId}`, `judgmentState` → `assessmentState`, `JUDGMENT_NOT_FOUND` → `ASSESSMENT_NOT_FOUND`, `EVALUATION_NOT_FOUND` → `ASSESSMENT_RECORD_NOT_FOUND`. 용어사전의 「공고 분석 결과」(공고 추출 결과)와 이름이 겹치지 않게 했다
- 「신청 경로」·「경로」·「유형」을 용어사전의 「신청 구분」으로 통일. 필드 이름 `track`은 유지
- `nextAction` → `linkAction`: 용어사전 「다음 행동」(신청 상태별 할 일 안내)과 이름이 겹쳐서
- `assessmentState` 값 `READY` → `JUDGED`, `UNSUPPORTED` → `NOT_SUPPORTED`: develop에 머지된 BE 코드(-176)와 맞춤. 용어사전 판정 처리 축에는 두 값이 아직 없다
- `noticeDate` 설명을 「공고 버전」에서 「공고일」로 바로잡음
- 13장에 종합 결과 표 추가, 14장 정상 상태 목록을 종합 결과·판정 처리로 나눔
- 문서 `kind`·`format`을 추출 코드에 맞춤(`ANNEX` → `APPENDIX` 등). `document.label`을 빼고 기관 라벨 원문 `categoryLabel`(없으면 `null`)로 바꿈. 표시명은 FE가 `kind`로 만든다
- A10 공고 첨부 목록(`GET /notices/{noticeId}/files`, NTC-07) 추가. `openAction` 값을 `PDF_VIEWER`·`DOWNLOAD`·`EXTERNAL_LINK`로 정함(A7·A8 공통). 이후 장 번호가 하나씩 밀림(위 13·14장은 지금 14·15장)

### 11/02 BE 결정 (-352)

열린 결정을 정해 본문에 반영하고 15장 「열린 결정」을 「결정 기록」으로 바꿨다(A10이 들어오며 16장). A2 동기, A1 재사용 기준, `assessmentId` 형식(`{판정 기록 ID}:{trackId}`), `checkGuide`는 v1 `null`, 전환 대상 ID는 추출 코드가 채운 뒤 BE가 `trackId`로 바꿈, A7은 판정 기록의 공고 버전·A8은 현재 공고 버전 기준. AI 답변: `topic_code` 둠, 기준표 칸 1차 없음, 선정 단계 코드 8개 고정, 전환 대상 ID 추출 코드로 연결(DB 마이그레이션 없음).

### 11/02 공고 목록·상세 추가 (-316)

Notion 명세서의 A11~A13 공고 목록(NTC-01~03)과 A14~A16 공고 상세(NTC-04: 요약·모집단위·일정)를 17~22장으로 옮겼다. Notion은 결정 기록 장이 없어 같은 내용이 16~21장이다. A11·A14는 비로그인도 조회할 수 있고 나머지는 로그인 필요다(-738). 접수 상태 코드 `UPCOMING`·`OPEN`·`CLOSED`와 기준 시각 `asOf`(D-day는 FE 계산)는 A11·A14가 같이 쓴다. NTC-05·06(임대조건·보증금 전환)은 Notion에서 완성된 뒤 옮긴다.

### 11/02 Notion 구조로 재배치·임대조건·홈 추가 (-361)

- Notion 구조 변경에 맞춰 장 번호를 없애고 「빠른 탐색」(화면·기능별 영역 표)·A번호 섹션·Reference로 재배치했다. 다른 문서·코드 주석의 「n장」 참조는 A번호나 섹션 이름으로 바꿨다
- Notion에만 있던 A17 임대조건·A18 보증금 전환·A19 전세임대 예상 금액(NTC-05·06)을 옮겼다. BE 티켓은 -299(임대조건)·-314(계산)
- 홈 A20 공고 건수·A21 공고 일정·A22 신청 기록 카드 추가(NTC-03·APP-05·PRE-04). 다른 화면처럼 컴포넌트별로 나눴다. 구현된 홈 화면(-195) 기준이고 스크랩·공급계획은 뺐다. 관심 지역은 기기에 저장하고 `region`으로 보낸다. BE 티켓은 -247

### 11/02 공고 상세 구현 (-299)

A14~A17을 구현하며 정한 것을 각 섹션의 「BE 구현(-299)」에 적었다. A16 `timeQualifier`·`condition`은 늘 `null`이다. `sourceText`는 TBD·개별 안내 일정에만 채운다(-613).

### 11/03 근거·파일 구현 (-301)

A7~A10을 구현하며 정한 것을 각 섹션 「BE 구현(-301)」에 적었다. 노션에서 비어 있던 A9 응답 JSON을 정했고, A8 `subjectType`에 `RENT_CONDITION`을, 오류 코드에 `FILE_NOT_FOUND`를 더했다.

### 11/03 가점 구현 (-275)

A4 `points`를 채웠다(「BE 구현(-275)」). `itemId`는 항목 코드와 같은 값이고, `proofDocumentNames`는 서류 요건 원문 이름이다. A7 `POINTS_ITEM`은 이 `itemId`로 찾는다. 판정 엔진 버전은 `0.2.0`이다.

### 11/03 적용 대상 조건 (-386)

판정 엔진이 `applies`를 채워 A17 `condition.appliesToMe`가 나온다(A17 「BE 구현」의 엔진 쪽 줄). `RANK`·`INCOME` 키만 판단하고, 그 밖의 키는 `null`이다. 판정 엔진 버전은 `0.3.0`이다.

### 11/03 서류 선별 (-385)

판정 엔진이 신청 구분마다 서류 선별(`documents`: 지금 단계·다음 단계, 서류별 필요·불필요·확인 필요와 사유)을 내고 판정 기록에 함께 저장된다. **서류 화면 API는 이 명세에 아직 없다.** FE 서류 연동(-334)에 앞서 화면 API 모양을 정해야 한다. 판정 엔진 버전은 `0.4.0`이다.


### 11/03 기간 경계 (-308)

「N년·N개월 이내」는 `date_diff` `<` N(만 N년이 되기 전)이다. 3.2 `threshold.op`에 `<` → 「미만」을 더했다.

### 11/04 신청 기록 API (-317)

- 신청 기록 API를 Notion에서 옮겼다. S2 단계 API는 B번호를 쓴다. B는 단계 이름 S2-B와 다르다. A22는 B1로 바꿨다. B1 내용은 -375 구현을 따른다
- 신청 관리 B2~B7(APP-02·03·05)과 신청 기록 등록 B8~B11(APP-01), 입력 내용 수정 B12·B13(APP-03)을 더했다. BE 티켓은 -252·-186·-242다. -375와 다른 곳은 「B2~B13 구현 전 맞출 것」에 적었다
- 계약 완료는 「종료 목록으로 옮기기」를 눌러야 종료된다
- 전체 단위 「신청한 적 없음 / 잘 모름」과 07-4를 뺐다. 공고 단위 「현재 상태 모름」은 `UNKNOWN`이다
- 공고 상세의 기록 버튼은 B2 `noticeId`로 정한다. 직접 입력 기록의 공고 연결은 1차에서 빼고 표시를 「직접 입력」으로 바꿨다

### 11/06 신청 기록 등록 구현 (-310)

- B10·B11을 구현하며 -375(ADR 0008)에 맞췄다. 요청의 `status`는 진행 상태 7개만 받고 `CLOSED`는 없다. `terminationReason`을 보내면 종료 목록 기록(`completed: true`)이다. 「종료」만 고른 기록은 `status: UNKNOWN` + 사유로 보낸다. 계약 완료로 종료는 등록에서 받지 않는다(`CONTRACTED`로 등록 뒤 B4)
- B10 선정순위 값 칸 이름을 FE에 맞춰 `optionId` → `value`로 바꿨다. 값은 그대로 B9 `optionId`다
- 신청 구분(`trackId`)은 두 칸으로 하나로 정해지거나 고른 선정순위가 가리킬 때 저장한다. B9가 숨긴 칸(공고에 값이 하나뿐)은 미입력이어도 그 값으로 본다
- 칸별 답을 `housing_application_record.answers_json`에 저장한다. B3 `answers`, B2·B3 `priorityCategory`가 이 값으로 채워진다. 응답의 선정순위 칸은 `{answerState, rank, conditionId, optionId, basis}`이고 빈 칸은 JSON에서 뺀다
- 응답(201)에 `completed`·`terminationReason`을 더했다. B10·B11 응답은 같은 모양이고, 해당하지 않는 칸은 `null`이다
- 경로는 `/api/me/housing-applications`(B10)·`/api/me/housing-applications/manual`(B11)

### 11/06 입력 내용 수정·앱 기록 삭제 구현 (-242)

- B7·B12·B13을 구현했다. 과거 신청 상세는 B3이 이미 내린다(-252). B12·B13은 상태를 받지 않는다(상태는 B4)
- B7은 `completed: true` 기록만 지운다. 진행 중이면 409 `APPLICATION_NOT_CLOSED`. 삭제 확인 문구는 FE 고정이다
- B12는 공고 현재 버전의 B9 선택지로 검사하고 기록도 현재 버전·규칙 차수를 가리키게 바꾼다(「B8~B13 추가 확인」 답). 요청의 선정순위 칸 이름은 B10과 같이 `value`다
- 종료 목록 기록을 판정 요청 `person.history.records`에 싣는다. 판정에서 쓰는 규칙은 판정 담당이 정한다. 그래서 회원 입력 버전은 종료 기록이 바뀔 때만 오른다: 종료 기록 등록(B10·B11에 사유)·종료 기록 수정(값이 바뀔 때)·삭제. 진행 중 기록 수정은 올리지 않는다. B4로 종료할 때 올리는 일은 -186 몫이다
- 경로는 `PUT /api/me/housing-applications/{applicationId}/answers`(B12)·`…/manual-notice`(B13)·`DELETE /api/me/housing-applications/{applicationId}`(B7)

### 11/08 신청 상태 변경·제출 기록 구현 (-186)

- B4·B5·B6을 구현했다. 상태 변경은 등록·수정과 별도 서비스(`HousingApplicationStatusService`)에 두었다. 저장할 때 판정·중복 대조를 돌리지 않는다
- B4의 `status`는 그 기록 절차의 진행 상태와 `CLOSED`를 받는다. `CLOSED`는 진행 상태로 저장하지 않고(-375/ADR 0008) `is_completed=true`와 종료 사유로 저장하며 진행 상태는 마지막 값을 둔다. `CONTRACT_COMPLETED`는 지금 상태가 `CONTRACTED`일 때만 받아 사유를 비우고 `CONTRACTED`를 둔다. 절차에 없는 상태나 `CONTRACTED`가 아닌데 `CONTRACT_COMPLETED`면 400 `STATUS_NOT_IN_FLOW`
- 직접 입력·공급 틀 미상 기록은 절차를 `STANDARD`로 보아 상태를 검증한다(가장 넓은 선택지)
- `SELECTED`·`RESERVE`·`HOUSING_SELECTED`로 바뀌면 `selection_facts_json`에, `CONTRACTED`로 바뀌면 `contract_facts_json`에 `{status, recordedAt}` 한 건을 더한다. 날짜·예비순번은 받지 않고 되돌릴 때 사실을 지우지 않는다
- 입력 버전은 값이 실제로 바뀔 때만 +1 한다(B4 상태·완료·사유 변경, B5 새 제출, B6 제출 삭제). 같은 값·이미 있는 제출·없는 제출 삭제는 올리지 않는다
- B5·B6은 `document_submission_fact`에 한 기록·한 단계 1건을 두고 지운다. 종료 기록(`completed: true`)이면 409 `APPLICATION_CLOSED`. `submitted_on`은 `null`로 두고 `recorded_at`은 DB 기본값이 남긴다
- 티켓 2번(서류제출 마감 후 취소 1회 안내 문구)은 명세 v0.3의 B4 응답(`{success:true}`, `data` 없음)을 따라 넣지 않는다(결정 2026-11-08)
- 경로는 `PUT /api/me/housing-applications/{applicationId}/status`(B4)·`…/submissions/{stage}`(B5)·`DELETE …/submissions/{stage}`(B6)

### 11/08 신청 기록 명세를 BE 구현에 맞춤 (-207)

- B2~B13 본문을 develop 구현에 맞췄다. 계약 의미는 바꾸지 않았다. 「B2~B13 구현 전 맞출 것」 표는 모두 정해 지웠다
- 오류 코드 이름을 적었다: 쿼리·경로의 모르는 값은 `TYPE_MISMATCH`(B2·B5·B6), 본문의 모르는 값·JSON 오류는 `MALFORMED_REQUEST`(B4·B10~B13). B8 오류 표, B12 `404 NOTICE_NOT_FOUND`를 더했다
- 검사 한도를 적었다: B8 `q`·`page`·`size`, B9·B10 `noticeId` 형식, B11·B13 `name` 200자·`url` 2048자
- `statusFlow`가 `null`인 기록(직접 입력·절차 미상)의 선택지는 「위 상태 전부」로 둔다. B4가 이런 기록을 `STANDARD`로 검사해 `HOUSING_SELECTED`가 400이던 것을, 절차가 없으면 진행 상태를 모두 받게 고쳤다(11/09). B10·B11은 상태를 절차와 대조하지 않는다
- B10 응답 예시에 `basis`를 더했다. B10 「입력 버전도 올리지 않는다」를 「저장 뒤 BE 처리」(종료 기록만 +1)에 맞췄다
- 「신청 관리 FE 고정 항목」의 계약 완료 판별을 `completed && status == CONTRACTED`로 고쳤다. 응답에는 `CONTRACT_COMPLETED`가 없다(B4 요청에만 있다)
- B10·B11 Endpoint의 `/api`를 빼 다른 API 표기와 맞췄다
- 「B8~B13 추가 확인」에 BE가 정한 답을 적었다. 중간 저장과 제주 예비 공고의 「당첨」 숨김은 남겼다

### 11/08 다음 할 일 (-243)

- B17을 더했다. 07-6의 상태 안내 코드·기한과, 공고 행동·직접 추가 할 일을 한 목록으로 내린다. 저장하지 않고 조회할 때마다 계산한다. 경로는 `GET /api/me/housing-applications/{applicationId}/next-tasks`
- 07-6 「전체 일정」은 새 API 없이 A16을 쓴다(A16 「07-6 전체 일정」). 「신청 관리 호출 구성」에 B17·A16 줄을 더했다
- B17 `due`는 B2 `nextSchedule`과 같은 후보 규칙에 제출 기록을 더 본다. 그래서 「제출했어요」 뒤와 당첨 먼저 공고의 당첨 뒤에는 B2와 다를 수 있다(B17 「`due` 규칙」). 안내 코드는 11/16(-837)에 B2 `nextTaskGuide`로 맞췄고, 기한은 그대로 다를 수 있다
- 화면 문장은 FE가 만든다. B17은 안내 코드 `guide`와 값만 내린다

### 11/10 SH·GH 단지 위치 (-507)

- A28 `complexes[]`에 GH 공고 상세의 지구(`name`=지구명, 지번 주소로 찾음)와 SH 모집단위의 SH주택정보 단지(`name`=SH주택정보 단지명, 도로명 주소)가 온다. 응답 모양은 그대로다. GH는 `moveInMonth`(입주예정월 원값, 「별도안내」도 그대로)가 있고, SH·GH 모두 `householdCount`는 없다.
- SH주택정보에서 못 찾은 SH 모집단위(-623 평면도와 같은 규칙)는 단지가 없다. 2차 행복 31곳 중 25곳을 찾았다.

### 11/10 매입임대 건물 위치 (-506)

- A28 `complexes[]`에 매입임대 주택목록의 건물이 단지처럼 온다. 같은 도로명+건물번호의 주택은 한 곳이다. 응답 모양은 그대로이고, 건물은 `householdCount`·`moveInMonth`가 없다.
- 공고 상세 지도에 매입임대 건물 핀과 주변 시설이 보인다. 주택 상세(모집단위 「전체」)는 건물이 여럿이라 지금 규칙상 단지를 고르지 않는다.

### 11/10 직접 추가 할 일 삭제 (-635)

- 팀 결정으로 직접 추가 할 일 기능을 폐기했다. 대신할 기능은 없다
- 「직접 추가 할 일 API (-379)」의 `/api/me/custom-tasks` 경로 6개와 오류 코드 `CUSTOM_TASK_NOT_FOUND`를 지웠다
- B17 `tasks[]`에 `source: CUSTOM` 항목이 더는 오지 않고 `taskId`·`memo` 필드가 빠졌다. 정렬은 지금 할 공고 행동 → 그 밖의 공고 행동이다
- 일정 달력(-254) `events[]`에 `source: CUSTOM` 일정이 더는 오지 않고 `taskId` 필드가 빠졌다

### 11/08 지난 일정의 상태 확인 건 (-313)

- B18(상태 확인 건 목록)·B19(확인 건 숨김)를 더했다. 07-5 팝업과 홈 알림(종)의 「확인할 것」 목록용이다. 경로는 `GET /api/me/housing-applications/status-confirmations`·`PUT /api/me/housing-applications/{applicationId}/status-confirmations/hidden`
- 확인 건은 저장하지 않고 조회할 때마다 상태·제출 기록·현재 공고 일정으로 계산한다. B4·B5로 답을 저장하면 다음 조회에서 그 건이 빠진다(B4·B5 규칙에 적음). `confirmation_preference.resolved_at`은 쓰지 않는다
- 정정 건은 B18에 없다. FE가 정정 API와 합친다(「홈 호출 구성」)
- 확인 건 키는 `상태:일정 종류`이고 날짜가 없다. 정정으로 날짜만 바뀌면 숨김이 유지된다

### 11/08 HWP·HWPX 보기용 PDF (-523)

- A10: HWP·HWPX를 보기용 PDF로 바꿨으면 그 줄은 `format: PDF`, `openAction: PDF_VIEWER`다. `fileId`는 원래 문서 id 그대로라 A7·A8 근거도 같은 PDF를 연다. 원본은 `originalFile`(`<문서 id>-original`, `DOWNLOAD`)에 둔다. FE는 바꿀 것이 없다
- A9: `<문서 id>`는 보기용 PDF가 있으면 그것을, `<문서 id>-original`은 원본을 서명한다
- 바꾸지 못한 파일(변환 실패, ZIP 안 양식 등)은 지금처럼 그 줄이 `DOWNLOAD`다

### 11/10 A5 예비자 유효기간 없음 (-497)

- A5 `tracks[].waitlistValidity.noLimit` 추가. 공고가 「예비입주자 유효기간은 별도로 없음·영구」라고 하면 `{value: null, unit: null, startEvent: null, noLimit: true}`이다. 기간이 있는 공고는 지금과 같고 `noLimit: false`가 붙는다
- FE: `noLimit`이면 「유효기간 없음」을 보인다(예원님). 중복신청 대조(-188)는 지금처럼 끝 날짜가 없는 것으로 보아 예비자 보류가 이어진다

### 11/10 A14 공고문 id에 보기용 PDF 포함 (-552)

- A14 `noticeFileId`: 원래 PDF 공고문이 없으면 보기용 PDF가 있는 HWP·HWPX 공고문 id를 준다. 원래 PDF가 있으면 그것이 먼저다. 바꾸지 못한 HWP뿐이면 지금처럼 `null`이다. FE는 바꿀 것이 없다

### 11/04 내 신청 목록·상세 구현 (-252)

- B2·B3를 구현하며 -375 구현(ADR 0008)에 맞췄다. 종료는 `status: CLOSED`가 아니라 `completed: true`다. `status`는 종료한 기록도 마지막 진행 상태를 그대로 준다. `terminationReason`에 `CONTRACT_COMPLETED`는 없다. 계약 완료로 종료한 기록은 `completed: true` + `status: CONTRACTED` + 사유 `null`이다
- `statusFlow`의 `STANDARD_NO_DOC_TARGET`을 BE에 넣었다. B1 홈 카드도 같은 규칙을 쓴다. 「DOC_SUBMIT이 WINNER_ANNOUNCE보다 앞」은 두 일정이 모두 확정 날짜면 시작 날짜로, 아니면 공고 기재 순서로 비교한다
- B2 `nextSchedule` 규칙을 정했다(B2 「`nextSchedule` 규칙」)
- 저장 칸이 없는 값: `statusRecordedAt`은 지금 기록의 마지막 수정 시각(`updated_at`)이다. `priorityCategory`·`answers`는 등록(B10, -310)이 저장을 만들 때까지 `null`이다(-310에서 채움)
- B4~B13의 `CLOSED` 표현은 쓰기 API(-186·-310) 구현 때 맞춘다

### 11/04 신청 기록 입력 정보 구현 (-241)

B9를 구현하며 정한 것을 B9 「BE 구현(-241)」에 적었다. `statusFlow`는 -252의 `ApplicationFlowRule`을 그대로 써서 B1·B2·B3와 같은 값이 나온다.

---

### 11/06 서류 체크 저장 (-253)

- B16을 더했다. 서류 체크 한 항목의 준비 상태·발급일을 저장한다. 진행률은 -382, 단계·경로·정정에 따른 재조정은 -378이다
- 체크 항목 식별자는 `requirementId`·`stage`·`targetKey`다. -187 서류 목록이 같은 값과 현재 체크 값을 내려야 한다
- 「신청일 기준」 기간은 실제 신청일 칸이 없어 저장 시점의 오늘(KST)로 판단한다

### 11/09 서류 준비 진행률 (-382)

- B22를 더했다. 07·07-6 서류 카드의 「서류 준비 n/m」·단계 근거·제출 마감 재료다. B17의 「서류 카드 값은 -382가 내린다」를 채운다
- 대상은 B20의 지금 단계 사람별 항목과 같다. `total`은 사람별 대상 수라 B20 `totalCount`(서류 수)와 단위가 다르다
- 0건은 `progress`(`READY`·`NO_TARGETS`·`DOCUMENT_INFO_MISSING`)로 구분하고 비율은 내리지 않는다

### 11/09 서류 체크 단계·재분석 (-378)

- B16에 `409 DOCUMENT_STAGE_NOT_CURRENT`를 더했다. 지금 서류 단계만 저장한다. 지난 단계는 읽기 전용, 다음 단계(미리 보기)는 체크하지 않는다
- B20(B22도 같다)은 같은 공고를 다시 분석해 요건 id가 밀려도 저장한 체크를 같은 서류에 붙인다(B20 「다시 분석한 공고의 체크」). 응답 모양은 바뀌지 않는다
- B16 `requirementId`의 「재추출에도 유지된다」는 틀린 설명이라 고쳤다
- 공고 정정(새 판본) 때의 체크 처리와 「이전 단계에서 준비함」 표시는 하지 않는다

### 11/09 서류 목록·발급 기준 (-187)

- B20(서류 목록)·B21(발급 기준 상세)을 더했다. 11/03 「서류 화면 API는 이 명세에 아직 없다」를 채운다. 경로는 `GET /api/me/housing-applications/{applicationId}/documents`·`…/documents/{requirementId}`
- 어떤 서류가 필요한지는 저장된 판정 기록의 `documents.items`를 읽는다. 판정은 다시 하지 않는다. 지금 서류 단계는 엔진이 아니라 신청 상태로 정한다(B20 「서류 단계」)
- 판정 기록이 없거나 그 신청 구분이 지원 불가라 서류 결과가 없으면 모든 서류를 확인 필요(`reason: NOT_JUDGED`)로 내린다
- B16 `targetKey`에 `SPOUSE`(배우자)를 더했다. 배우자는 세대원 행이 없어 판정 엔진이 `SPOUSE`로 낸다(-253 담당과 합의)
- 서류 사전이 없어 발급처·온라인 발급은 공고에 적힌 값만 내린다. 「일반 안내」 라벨·기관 대표 링크·「세대원 전원 동의 필요」 문구는 근거 데이터가 없어 이번에 넣지 않았다

### 11/09 서류 양식 파일 (-614)

- B21에 `formFile`을 더했다. 10-1 「양식 받기」 버튼 재료다. 추출이 저장한 `document_requirement.payload_json.form_ref`(-286)를 읽는다. AI·DB는 바뀌지 않았다
- 모양은 A10 `files[]` 한 줄에 `pageFrom`을 더한 것이다. FE는 `fileId`로 A9를 불러 연다
- 기록이 가리키는 공고 버전에 없는 문서를 가리키면 `null`이다. -286 이전에 추출한 공고는 재추출 전까지 모두 `null`이다

### 11/10 서류 근거 열기 (-334)

- A8 대상에 `DOCUMENT_REQUIREMENT`를 더했다. `subjectId`는 B20 `documents[].requirementId`다. 10 서류 줄의 「공고문에서 보기 ›」가 이 서류를 왜 내야 하는지 공고 조항으로 연다
- 추출이 저장한 `evidence_link`(`owner_kind = doc_requirement`)를 읽는다. AI·DB는 바뀌지 않았다. 지금 공고 버전에 그 요건의 근거가 없으면 `404 SUBJECT_NOT_FOUND`다. FE는 B20 `evidenceClauseIds`가 빈 서류에는 링크를 두지 않는다
- B20 `evidenceClauseIds` 설명의 「A7 근거 열기」를 A8로 고쳤다. B20은 판정 근거가 아니라 공고 서류표의 근거라서다

### 11/10 공고 상세의 이미 신청한 공고 (-333)

- B14: 보는 공고에 내 진행 중 신청 기록이 있으면 `DOC_SUBMITTED`·`RESERVE_HOLD` 안내를 고친다. 앱에 실제 신청일이 없어 신청 순서를 알 수 없기 때문이다
  - 아직 서류를 내지 않은 앞으로 영향(`WILL_RESTRICT`·`MAY_RESTRICT`)은 내지 않는다. 이 공고 신청이 먼저이고 원문에 처리가 없다(DUP 결정 47 미기재)
  - 이미 걸린 제한(`RESTRICTED`·`MAY_BE_RESTRICTED`)은 `label: STATUS_CHECK`, 새 문형 `ALREADY_APPLIED_MAY_NOT_COUNT`로 바꾼다. 다른 값은 그대로다
  - 상태 모름·날짜 경과, 기록 간 대조 안내(`SAME_NOTICE_DATE`·`RESERVE_REPLACED`)는 그대로다
- B1·B15는 바뀌지 않는다

### 11/10 서류 목록을 판정 대신 서류 묶음으로 (-638)

- B20은 판정 기록을 읽지 않는다. 필수인지 해당자 서류인지는 추출의 서류 묶음(`payload_json.requirement_group`)으로 정한다. `COMMON`·`ELIGIBILITY`·`POST_SELECTION`은 `REQUIRED`, `EXTRA`·없음은 `CONDITIONAL`이다. 11/09 -187의 「판정 기록의 `documents.items`를 읽는다」·「판정 기록이 없으면 모두 확인 필요」를 바꾼다
- 이유: 판정이 없는 기록은 서류가 모두 확인 필요였고, 신청한 날이 아니라 공고 상세를 마지막으로 연 날의 판정을 써서 내 정보를 고친 뒤 상세를 열기만 해도 서류가 바뀌었다
- `documents[].decision`은 `REQUIRED`·`CONDITIONAL` 두 값이다. `CHECK_NEEDED`·`NOT_REQUIRED`는 더 나오지 않는다
- 체크 항목은 세대원별 서류면 `HOUSEHOLD`(「세대원 수만큼」) 하나, 아니면 `SELF` 하나다. 사람별(`PERSON:{id}`·`SPOUSE`)로 펼치지 않는다. B16은 그대로 이 키들을 받는다
- 뺀 것: B20 `judged`·`targets[].decision`·`targets[].reason`·`targets[].missingFields`, B22 `judged`. `includeNotRequired` 쿼리는 무시한다(불필요 서류가 없다)
- B22와 10 화면의 진행률은 필수 서류 대상을 늘 세고, 해당자 서류 대상은 준비 전(`UNPREPARED`)이 아닐 때만 센다
- B20·B21 `evidenceClauseIds`를 `evidence_link`(`owner_kind = doc_requirement`)에서 읽는다. -187부터 `payload_json.evidence_clause_ids`를 읽었는데 추출은 근거를 그 칸에 두지 않아 모든 공고에서 비어 「공고문에서 보기」가 뜨지 않았다. A8과 같은 연결이다

### 11/10 해당하면 내는 서류의 대상 유형 (-642)

- B20 `documents[].conditionGroup`을 더했다. 해당자 서류(`CONDITIONAL`)의 대상 유형 이름(「신혼부부·신생아」, 「차상위계층」, 「대리 신청」 등)이다. 필수 서류는 `null`이다
- 추출에 대상 유형 칸이 없어 BE가 서류 이름과 원문 조건 글(`reason_text`)의 단어로 정한다(B20 「BE 구현」). 못 정하면 「그 밖의 경우」다
- 10 화면은 「해당하면 내는 서류」 안을 이 이름의 소제목으로 묶는다. 줄마다 붙던 「해당 시」 칩은 뺐다
- B20 `myConditionGroups`를 더했다. 신청 기록의 선정순위(순위 규칙 이름)와 신청자 유형에 맞는 묶음 이름 목록이다. 화면은 이 묶음을 맨 위에 「내 신청 유형」으로 펼치고 나머지는 접는다

### 11/11 해당자 서류만 있는 단계의 진행률 (-649)

- B22 `progress`를 셀 대상이 아니라 지금 단계의 서류 수(B20 `totalCount`)로 정한다. 서류가 1건 이상이면 `READY`라 해당자 서류만 있는 단계는 `READY`에 `total` `0`이 된다
- B22 `conditionalCount`를 더했다. 지금 단계의 해당자 서류 수다. 화면은 `total`이 `0`이면 「해당하면 내는 서류 n개」로 서류 체크 입구를 보인다
- 전에는 해당자 서류만 있는 단계가 `NO_TARGETS`라 신청 상세의 서류 체크 입구가 사라졌다

### 11/11 같은 순위 선정순위 선택지의 거주 지역 (-672)

- B9 `priorityCategoryOptions[].regionLabel`을 더했다. 순위 규칙 조건식의 거주지(`residence_sido`·`residence_sigungu`) 지역 요약이다. 1곳이면 「대전광역시 유성구 거주」, 여러 곳이면 「천안시·아산시 외 4곳 거주」, `not` 안에만 있으면 「그 밖의 지역 거주」, 거주지 조건이 없으면 `null`
- 같은 순위 선택지의 표기는 항목 이름(수급자 등) → `regionLabel` → `sourceLabel` 순서다. 공주시 국민임대처럼 같은 순위의 원문 표기가 같아 선택지를 구분할 수 없던 문제를 고친다
- B9 `priorityCategoryOptions[].subjectLabel`을 더했다. 순위 규칙 대상 이름(`subject_label`)에서 앞의 「n순위 」와 끝의 괄호 설명을 뗀 값이다(「장애인(소득·자산 충족)」 → 「장애인」). 「일반공급 1순위」, 「2순위 신청자」처럼 순위만 말하는 이름은 `null`. 표기 순서는 항목 이름 → `regionLabel` → `subjectLabel` → `sourceLabel`이다. 광주오치1·여수미평1 영구임대처럼 원문 표기가 「일반공급 1순위 나.」뿐인 공고를 고친다
- B20 `myConditionGroups`는 순위 규칙 원문 이름 대신 다듬은 대상 이름 + 원문 이름의 단어로 묶음을 찾는다. 오치1에서 국가유공자 순위를 고르면 「국가유공자 등」이 펼쳐진다

### 11/11 대상자별 자격 증빙 (-680)

- B20 `decision`: 서류 묶음이 `ELIGIBILITY`(자격 증빙)이고 대상 유형(`conditionGroup`)이 사람의 자격 유형(신혼부부·신생아, 한부모가족, 차상위계층, 수급자, 장애인, 국가유공자 등, 아동복지시설 퇴소자, 다자녀, 고령자·부양, 청년·대학생)이면 `myConditionGroups`에 있을 때만 `REQUIRED`, 아니면 `CONDITIONAL`이고 그 유형 묶음에 들어간다. 유형을 못 정했거나(「그 밖의 경우」) 절차·소득 확인 같은 묶음이면 전처럼 `REQUIRED`
- 영구임대처럼 자격 증빙이 「대상자: 북한이탈주민」 등 대상자별 증명서인 공고에서, 다른 유형 증명서까지 필수로 세어 B22가 100%가 될 수 없던 문제를 고친다. B22는 B20 결정을 그대로 센다
- 대상 유형은 원문 조건이 「대상자: X로서 …」 모양이면 X로 먼저 찾는다. 「…부양하는 자로서 생계·의료급여수급자 선정기준…」은 수급자가 아니라 고령자·부양이다. 해당자 서류 묶음에도 같이 적용된다
- (범위 추가) 원문 조건에 「대상자: …」가 있는 자격 증빙은 단어표로 유형을 못 정해도 대상자별 서류로 보고, 내 유형이 아니면 해당자 서류다. 광주우산 「귀환용사증 사본(대상자: 귀환국군포로)」, 「해당증빙서류(대상자: 국토교통부장관 … 인정하는 자)」가 필수로 세지던 것을 고친다. 단어표에 「귀환국군포로」·「귀환용사」(국가유공자 등)와 새 묶음 「입주 필요 인정자」를 더했다

### 11/05 카드 중복신청 안내와 문장 위치 (-376)

- B15를 더했다. 07·07-6 카드의 안내다. 목록·상세 호출과 분리해 대조 실패가 목록을 막지 않는다
- 중복신청 안내도 「화면 문장은 FE가 생성한다」를 따른다. B1 `multipleApplicationNotice`와 B14 `items[]`에서 `message`를 지우고 문형 코드 `wording`과 값을 내린다. 같은 판단이라도 02와 카드의 문장이 다르기 때문이다(ADR 0013)

### 11/09 입주에 따른 대기명부 제외 안내 (-380)

- B1 `multipleApplicationNotice`·B15 `items[]`에 `restrictionCode: "MOVE_IN_CLEAR"` 안내가 생긴다. 건설형 4종(국민·영구·행복·통합공공) 중 한 곳에 당첨·계약 완료한 기록이 있을 때 다른 4종 공고의 예비 카드에 「입주하면 이 대기명부에서 빠진다」고 알린다. 문형 `MOVE_IN_WILL_CLEAR`·`MOVE_IN_MAY_CLEAR`와 필드 `counterpartStatus`를 더했다. `counterpartNoticeId`·`counterpartNoticeName`은 상대(당첨·계약 완료) 공고를 가리킨다. B14에는 나오지 않는다(공고 상세 안내는 -612)
- 당첨·계약 완료는 입주 영향 확인 신호일 뿐이며 실제 입주나 예비 지위 소멸을 확정하지 않는다

- B1 `multipleApplicationNotice`·B15 `items[]`에 같은 법정 유형(국민·영구·행복·통합공공)의 예비입주자 기록 두 건을 짝지은 안내가 생긴다. 문형 `RESERVE_MAY_BE_REPLACED`·`RESERVE_ONE_OF_TWO`와 필드 `counterpartNoticeId`·`counterpartNoticeName`을 더했다. B14는 대상 공고에서 예비 선정될 때의 영향을 별도 미래 문형과 영향 공고 필드로 낸다(-612)
- 순서 기준은 공고일 → 접수 시작일 → 발표일이다. Notion 결정 50(공고일만)과 달라 Notion 갱신이 필요하다

### 11/05 공고 상세 중복신청 안내 (-377)

- B14를 더했다. A14는 `notice` 모듈이라 신청 기록을 참조할 수 없고 대조 실패가 공고 상세를 막으면 안 되어 별도 호출로 뒀다
- A8 대상에 `DUPLICATE_RESTRICTION`을 더했다

### 11/04 온보딩·내 프로필 (-281)

- 온보딩 단계 저장 U1, 완료 U2, 내 프로필 U3를 더했다. 회원 API라 경로가 `/members/me/...`다(약관 동의 내역과 같은 묶음)
- 프로필은 카탈로그 항목별 칼럼에 값과 응답 상태로 저장한다(ADR 0009). 키는 컬럼 카탈로그 확정본(11/04)의 컬럼명이다. 위 A3·A7의 「U1 확정 전 임시안」 칸 이름(`residence_sido` 등)도 이 키를 쓴다

---

### 11/05 사람별 소득·자산·자동차·주택 저장 칸 (-456)

- Q22의 질문 ID와 저장 위치를 확정했다(「추가 질문 핵심 원칙」 「질문 = 사람마다 한 건」). A22·A23 모양은 그대로다.
- 같은 등본 부모·세대원(부모 제외)은 몇 분이든 `{코드}:parents-together`·`{코드}:members-together` 한 건이고, 합친 값을 회원 한 칸에 저장한다. 따로 사는 가족은 `{코드}:{memberId}`이고 세대원 행에 저장한다. 묶음은 같은 등본 여부(`isResidentTogether`)로 가른다.
- 같은 등본 세대원도 5-2 「예」면 Q22-11을 한 건으로 묻는다(초안의 「Q22-11은 묻지 않는다」를 바꿈).
- `fieldKey`는 카탈로그 식별자다. 묶음은 `co_registered_parents_monthly_income` 꼴, 따로 사는 가족은 `household_members[].monthly_income` 꼴이다.
- 「추가 질문 구현 전 맞출 것」 5·32번을 지웠다.

### 11/05 추가 질문 구현 (-309)

- A22·A23을 구현했다. 「추가 질문 구현 전 맞출 것」 1·15·39~43번을 정하고 표를 지웠다. 자세한 규칙은 「A22·A23 BE 구현(-309)」이다.
- A23은 저장한 뒤 A2와 같은 판정을 돌리고 남은 질문 ID(`remainingQuestionIds`)를 응답에 더한다(1·39번, -270 D28 유지). 판정 기록이 생기므로 시트를 닫은 뒤 A1이 404 없이 바로 결과를 준다. 판정하지 못하면 `null`이고 화면은 처음 받은 목록을 이어 묻는다.
- REGION 값은 5자리 지역 코드다(15번, 온보딩과 같음).
- 뒤 질문이 둘인 선행은 첫 뒤 질문을 저장하면 다음 뒤 질문을 `followUpQuestion`으로 준다(41번).
- 공고 전용 답은 입력 버전을 올리지 않는다(37번). 판정 요청 본문이 바뀌어 그 공고만 다시 판정된다.
- A1·A3·A4 `linkAction.questionIds`와 A3 `checkGuide`를 채운다.

### 11/05 추가 질문 API 초안 (-417)

- 추가 질문 A22~A27을 더했다. 구현 전 초안이고 BE 티켓은 -309(A22·A23)와 -455(A24~A27)다.
- 질문은 116개다. 검토 후보 7개는 나오지 않는다. 질문 정의는 -454에서 카탈로그 파일로 옮긴다.
- BE가 정하는 중인 항목은 「추가 질문 구현 전 맞출 것」에 있다.
- 같은 등본 부모의 Q22는 몇 분이든 질문 한 건으로 묻는다(`Q22-1:parents-together`). 따로 사는 가족으로 더한 부모만 한 분씩 묻는다. 같은 등본 세대원(부모 제외)도 Q22-8·Q22-9·Q22-10p·Q22-10을 한 건으로 묻는다(`Q22-8:members-together`). A22·A23 모양은 그대로다. ID·저장 위치와 Q22-11은 -456에서 확정했다(위 항목).

### 11/06 추출 값이 빌 때 (-493)

- 추출 값이 빌 수 있는 칸과 그 뜻을 [Reference · 추출 값이 빌 때](#reference--추출-값이-빌-때)에 모았다. 응답 필드 설명의 `null` 처리는 바꾸지 않았다.
- `schedule_pattern`을 AI가 채운다(서류 먼저·당첨 먼저·신청할 때 서류). 정하지 못하면 비운다. 신청 흐름 `statusFlow`는 지금처럼 일정 순서로 정한다.

### 11/06 A12 필터 선택지 삭제 (-480)

- A12 `GET /notices/filter-options`를 지웠다. 번호는 다시 쓰지 않는다.
- 01 전체 필터 시트는 FE 고정 목록을 항상 보여 준다: 공급유형 8개, 신청대상 6개(`GENERAL`·`OTHER` 제외), 공급주체 3개. 코드는 A11 파라미터 표와 같다.
- 지운 이유: A12는 전국·세 탭 전체에서 공고가 있는 값만 줘서, 화면(현재 탭·관심 지역)에서 0건인 값을 걸러 주지 못했고 선택지가 빠져 보였다. 공고가 없는 값은 A13 건수 0으로 알린다.
- 같은 코드 목록이 FE(`frontend/src/features/announcements/labels.ts`)와 BE 입력 검증(`NoticeListService`)에 있다. 코드를 더하거나 빼면 양쪽과 A11 파라미터 표를 함께 고친다.

---

### 11/07 단지 위치·생활환경 (-505)

- A28 `GET /notices/{noticeId}/complexes`를 더했다. 주택 탭 지도용 기관 단지 목록(이름·주소·좌표·세대수·입주 예정월)과 반경 1km 생활시설 요약이다.
- 단지 목록은 LH 공고 상세 API의 단지 정보에서 온다. 매입·전세임대와 SH·GH 공고는 지금 빈 목록이다(-506·-507).
- 좌표·주변 시설은 AI 배치가 미리 구해 저장한다. BE는 외부 API를 부르지 않는다. 지도 타일은 FE가 OSM으로 그린다.
- A15 모집단위와는 아직 잇지 않는다. 기관 단지명과 추출 모집단위 이름이 다르다.

### 11/08 생활시설 10종 (-520)

- A28 `nearby.categories[]`가 5종에서 10종으로 늘었다. 편의점 `CS2`·카페 `CE7`·약국 `PM9`·은행 `BK9`·공공기관 `PO3`가 더해졌다. 응답 모양과 반경(1km)·종류별 개수(가까운 5곳)는 그대로다.
- 배열 순서가 화면 칩 순서다. FE는 종류 하나를 골라 지도와 목록에 그 종류만 보인다.
- 이미 저장한 단지는 AI `refresh-nearby`로 다시 채운다. 그 전에는 옛 5종이 그대로 온다.

### 11/08 버스 정류장 (-522)

- A28 `nearby.categories[]`에 버스 정류장(`BUS`)이 지하철역 바로 다음에 올 수 있다. 서울은 서울시 정류소정보조회, 그 밖은 국토교통부 TAGO에서 온다.
- 종류에 `radiusM`이 더해졌다. 버스 정류장만 `500`이고 다른 종류는 `null`이다(단지 `nearby.radiusM` 1000을 쓴다).
- 반경 안에 정류장이 없거나 정보를 받지 못한 지역(TAGO 미연계, 예: 강원 정선)은 버스 종류가 아예 없다. 「없음」으로 보이지 않게 하려는 것이다.
- 길 건너 같은 이름 정류장은 하나로 센다. 서울시 정보는 공공누리 제1유형이라 FE가 목록 아래에 출처(국토교통부·서울특별시)를 표시한다.

### 11/09 내 정보 영역 수정 (-244·-517)

- U4(내 정보 영역 수정)·U5(저장 전 확인)를 적었다. 구현은 -244, 추가 질문 칸은 -517이다.
- U4는 U1과 같은 `answers`·`children`에 `additionalAnswers`를 더한다. 그 영역에서 고친 본인 추가 질문 칸(프로필에 저장하는 칸)을 공고 없이 저장한다. U1은 추가 질문 칸을 받지 않는다.
- U3에 `additionalAnswers`를 더했다. 본인 추가 질문 칸 중 미입력이 아닌 칸 전부다. `noticeAnswers`는 「공고에서 답한 정보」 그대로다. 내 정보에서 고친 칸은 `noticeAnswers`에서 빠진다.
- U5는 아직 온보딩 칸만 본다. FE는 S3 뒤에 붙인다.

### 11/09 이전 기준 결과 규칙 (-574)

- A2가 이전 판정 기록을 `freshness: PREVIOUS`로 함께 내리는 경우를 줄였다. `UPDATING`(공고 분석·정정 반영 중)과 `FAILED` + `ANALYSIS_FAILED`(공고 분석 실패)만 내린다. 판정 요청 실패(`FAILED` + `REQUEST_FAILED`)는 이전 기록이 있어도 결과 없이 상태만 내린다(통합 요구사항 COM-04 「판정 API 요청 실패: 이전 판정 결과를 대신 보여 주지 않는다」)
- 이전 기록은 지금 회원 입력 버전으로 판정한 기록만 쓴다. 내 정보를 바꾼 뒤 공고가 반영 중이면 결과 없이 `UPDATING`만 내린다(6.4). 판정을 다시 연 시각 이전 기록도 쓰지 않는다(재사용 규칙과 같음)
- FE mock의 「요청 실패」 경우(`FAILED` + `REQUEST_FAILED` + `PREVIOUS`)는 더는 오지 않는 응답이다
- 내 정보를 저장할 때 판정을 미리 만들지 않고, 공고를 다시 볼 때 새 입력 버전으로 판정한다(6.1). 따로 부를 재확인 API는 없다. A1은 404 `ASSESSMENT_NOT_FOUND`, A2가 다시 판정한다. 목록·Home은 기록을 재사용하지 않고 볼 때마다 판정한다

### 11/09 카카오톡 공유 링크 (-576)

- 공고 카카오톡 공유(FE -564)는 새 API 없이 A14로 메시지를 만든다. 웹 링크 형식과 앱 실행 파라미터(`noticeId`)를 「A14 카카오톡 공유 메시지」에 적었다. App Links·nginx 설정은 두지 않는다

### 11/09 내 정보 시점별 값 (-578)

- 소득·자산·자동차·무주택·거주지·세대주·수급 자격 칸은 값이 바뀌면 덮어쓰지 않고, 바뀐 날부터의 값을 더한다(통합 요구사항 6.1). 9/3에 소득 250만 원, 10/15에 300만 원으로 고치면 기준일이 10/14 이전인 공고는 250만 원으로 판정한다
- 수정은 모두 「현실이 바뀜」으로 보고 저장한 날부터 적용한다. 잘못 입력 정정을 묻는 화면·요청 칸은 없다. U1·U4·A23 요청·응답 모양은 그대로다
- 기준일에 맞는 값은 판정 엔진이 고른다. BE는 판정 요청 `person.fact_history`에 값이 바뀐 칸의 시점별 값을 싣는다(BE 내부 계약, judgment README). 엔진이 이 칸을 받게 배포될 때까지 BE 설정으로 보내기를 꺼 두므로, 그 전까지 판정은 지금 값으로 한다

### 11/14 저장된 주택형 키로 탭·찜·평면도 맞추기 (-799)

- A15 `units[]`에 `houseTypeKeys`(주택형 → 키)를 더했다. AI가 배정 주택형을 LH 공급 주택형에 맞춰 저장한 키(-784)다. `houseTypes`에 있는 주택형 중 키가 있는 것만 들고, 키가 없는 공고(SH·GH·매입)는 `{}`다.
- A17 `rows[]`에 `houseTypeKey`를 더했다. 공고 단위 행은 요청 모집단위가 이어진 단지의 키다. 키가 없으면 `null`이다.
- A30 `floorPlans[]`에 `houseTypeKey`를 더했다. AI가 평면도 문서(`payload_json.house_type_key`)에 저장한 키다.
- 키는 표기가 달라도 같은 주택형을 같은 값으로 묶는다(「16AS (주거약자)」·「16AS」 → `16AS`, 「16A」·「16(수급자,고령자)」 → `16`). 키를 `/`·`,`로 나눈 조각이 한쪽에 모두 들어 있으면 같은 주택형으로 본다(「25A」 ↔ `25A,25B`). 범위 표기 「44A-S~44R-S」는 한 조각이라 「44A」와 다르다.
- F1 금액은 주택형 글자가 같은 행 → 키가 같은 행 → 주택형 없는 행 순서로 고른다.
- FE 주택형 탭·찜 시트는 묶음 키가 같은 행 → 키가 같은 행 순서로 고르고, 배정에 키가 있으면 앞 숫자 규칙(「17」 ↔ 「17A1」)을 쓰지 않는다. 평면도는 묶음 키 → 키 → 주택형 없는 평면도 순서다.
- 다른 칸은 그대로다.

### 11/14 단지 순번으로 모집단위·사진·평면도 잇기 (-785)

- A28 `complexes[]`에 `complexIndex`(기관 목록 순번, 0부터)를 더했다.
- A15 `units[]`에 `complexIndex`를 더했다. AI가 적재 때 이은 기관 단지(-784)의 A28 순번이고, 잇지 못했거나 단지 목록이 없는 공고(SH·GH·매입)는 `null`이다. 화면은 이 값이 있으면 이름으로 맞추지 않고 그 단지를 쓴다.
- A30 `floorPlans[]`에 `complexIndex`를 더했다. `complexName`이 기관 단지명과 글자까지 같을 때만 온다.
- A28 `photo`는 단지가 여럿인 LH 공고에도 단지마다 온다. 이미지 문서의 기관 단지명(783)이 그 단지 이름과 같은 이미지에서 고른다.
- F1 `complex`는 A15 `complexIndex`가 있으면 그 단지이고, 없으면 지금처럼 이름으로 잇는다.
- 다른 칸은 그대로다.

### 11/13 보증금 전환 방향별 끝점 (-755)

- A18은 방향마다 따로 계산한다. 한 방향을 확정하지 못해도 다른 방향은 `AVAILABLE`로 보이고, 확정하지 못한 방향은 새 칸 `incompleteDirections`(방향 코드 목록)에 온다. 모든 방향을 확정하지 못해야 `RULE_INCOMPLETE`다. 지금까지는 한 방향만 실패해도 전체가 `RULE_INCOMPLETE`였다.
- `TABLE` 한도는 그 방향의 끝점을 쓴다. 증액은 기본 보증금보다 큰 끝점, 감액은 작은 끝점이다(-754 추출의 `max_conversion_*`·`min_conversion_*`, 그 전 추출은 끝점 한 칸을 크기로 나눔).
- A17 행에 `minConversion`(감액 끝 「최대 전환 시」 `{deposit, monthlyRent}`)을 더했다. `maxConversion`은 증액 끝이다.
- `steps`의 끝점 단계(공고 표 끝점 보증금에 닿은 단계)는 공고 표 월임대료가 있으면 그 값이다. 계산은 원 미만 버림이라 표의 10원 끊기와 몇 원 다를 수 있어 공고를 따른다. 중간 단계는 계산값이다.

### 11/12 A28 단지 사진 (-737)

- A28 `complexes[]` 끝에 `photo`(단지 사진 한 장)를 더했다. 고르는 규칙은 F1 `complex.photo`(-608)와 같아서, 단지가 하나인 LH 공고만 「전경사진」 → 「단지조감도」 첫 장이 온다. 그 밖은 생략한다. 다른 칸은 그대로다.
- 주택 상세 위쪽 사진 묶음(-739)이 단지 사진과 A30 평면도를 함께 넘겨 보이는 데 쓴다.

### 11/10 공고 평면도 (-628)

- A30 `GET /notices/{noticeId}/floor-plans`를 더했다. 현재 공고 버전의 주택형별 평면도 이미지(-623 수집)를 준다. 주택 상세 「평면도」 칸이 쓴다.
- A10 원문 파일 목록에서는 평면도 행을 뺀다.

### 11/09 출퇴근 경로·내 장소 (-508)

- A29 `POST /me/commutes`를 더했다. 단지·매물 좌표(여러 개 가능)에서 회원이 저장한 장소까지 대중교통 경로(시간·환승·도보·요금·구간)를 준다. 매물 상세·공고 상세 생활정보의 「출퇴근」 칩이 쓴다.
- U6~U9 내 장소(`/me/places`)를 더했다. 직장·학교 등 도착 장소를 회원 정보에 저장한다(회원당 5개). U10 장소 찾기(카카오 로컬 검색, -627)로 좌표를 얻는다. 개인정보 수집·이용 동의에 선택 항목 「출퇴근 장소」를 더했다(2026-11-10 판).
- 경로는 BE가 요청 때 TMAP 대중교통(SK open API)으로 구한다. 칸마다 실패할 수 있어 `status`로 알린다. 하루 호출 상한(예산)에 걸리면 `UNAVAILABLE`이다.

### 11/10 공고별 찜 (-534)

- S4-A(찜 → 이상형 월드컵 → 저장됨)용 F1~F3을 더했다. F는 FUT(2차 기능) 번호다. 저장한 주택(저장됨) API는 -535에서 F4부터 더한다
- 찜은 「단지 × 주택형」 단위다. 주소에는 A15 `recruitUnitId`와 A17 `houseType`을 그대로 쓴다. BE는 재추출에도 같은 단지를 찾도록 모집단위 이름표로 저장한다(ADR 0021)
- 어필 한 마디(생활환경 말풍선) 문장은 FE가 만든다(ADR 0013과 같은 원칙). 비교할 생활환경 값은 아직 없다. 시연 단지 좌표·주변 시설을 채우는 -608에서 F1에 칸을 더한다

### 11/10 저장한 주택 (-535)

- F4 저장하기·다시 고르기, F5 저장 취소, F6 저장한 주택 목록(신청 관리 「저장됨」 카드)을 더했다. 저장은 찜한 주택에만, 공고마다 하나다
- B2·B3 응답 끝에 `house: {recruitUnitId, houseType}` 칸을 더했다(「주택 바로보기 ›」). 다른 칸은 그대로라 지금 FE는 바뀌지 않는다. 값은 B10 등록 때 그 공고의 저장한 주택을 기록에 옮겨 적은 것이고 B10 요청·응답은 그대로다
- 신청 기록이 생긴 공고는 F6에서 빠지고 B2 카드로 보인다

### 11/10 찜 카드 단지 생활환경·사진 (-608)

- F1 `likes[]` 끝에 `complex` 칸을 더했다. 찜한 주택(모집단위)을 기관 단지(A28)에 이어 단지 이름·주소·좌표, 주변 시설 종류별 가장 가까운 곳(어필 한 마디 재료), 단지 사진 한 장을 싣는다. 다른 칸은 그대로다
- 지금은 기관 단지 목록이 있는 LH 공고만 채워진다. SH·GH는 -636(백로그)
- 평면도는 F1에 싣지 않는다. A30 평면도(-628)를 FE가 F1 `complex.name`·`houseType`으로 골라 쓴다

### 11/10 찜·저장한 주택 여러 공고 확인, F1 금액 고르기 (-536)

- API 모양은 그대로다. F6 `items[]` 순서 설명에 「다시 고르면 그 공고가 맨 뒤로 간다」를 적었다(지금 동작)
- F1 금액 고르기를 고쳤다(값만 바뀜): 신청 구분에 붙은 임대조건 행은 F1을 그 `trackId`로 부를 때만 해당 여부를 따진다. `trackId` 없이 부르면 「모름」이라, 예를 들어 과천 S12 26A 카드가 주거급여수급자 금액(8,250만 / 33만)이 아니라 「조건에 따라 달라요」 8,250만~9,900만으로 보인다

### 11/11 SH·GH 찜 카드 단지 생활환경 (-636)

- API 모양은 그대로다. -507이 SH·GH 단지를 A28에 넣어, F1 `complex`가 SH·GH 공고에서도 채워진다(좌표·주변 시설 요약). 사진은 SH·GH에 없다(`photo: null`)
- 모집단위와 단지 잇기에 「전체 이름이 같으면 그 단지」 단계를 맨 앞에 더했다. 「강동리엔파크 11단지」·「14단지」처럼 숫자·영문만 다른 단지를 가른다. FE 주택 상세 지명 규칙에는 이 단계가 없다
- 개발 DB: N-SH428 28곳 중 22곳(나머지 6곳은 단지 정보 없음), GH 경기행복주택 22곳 모두가 이어진다

### 11/11 S4-A 대결 카드 항목 (-538)

- API 모양은 그대로다. 「F1~F3 공고별 찜」 FE 연동 메모 04·04-1 행에 11/10 카드 항목 결정을 적었다: 대결 카드에 보증금·월세와 **출퇴근 시간**을 보이고, 어필 한 마디 말풍선은 생활환경만 비교한다
- 출퇴근 시간은 F1에 싣지 않는다(A29는 요청마다 대중교통 경로를 부르고 하루 호출 상한이 있다). FE가 월드컵 시작 때 `complex` 좌표로 A29를 한 번 부른다

### 11/11 직접 확인 줄 이름 (-661)

- API 모양은 그대로다. A3 FE 표시 규칙만 더했다: 직접 확인 줄(`reasonCode` `DIRECT_CHECK`)은 `itemCode`와 상관없이 `subjectLabel`을 그대로 줄 이름으로 쓴다. 「외국인 신청 불가」와 「배우자 미등록 외국인·재외국민 신청 불가」가 둘 다 `FOREIGNER`라 「국적」 두 줄로 보이던 문제를 고친다. `OTHER_…` 직접 확인 줄에도 「기타 」를 붙이지 않는다
- `subjectLabel`이 비면 전처럼 `itemCode` 표기를 쓴다. 일반 조건 줄·순위 줄 이름은 바뀌지 않는다

### 11/11 직접 확인 「해당 없음」 체크 (-665)

- A3 `conditions[]`에 `checked`를 더했다. 직접 확인 줄(`reasonCode` `DIRECT_CHECK`)이면 회원이 「해당 없음」으로 체크했는지(true·false), 그 밖의 줄은 `null`이다
- 체크·체크 풀기 API A31(`PUT`)·A32(`DELETE`) `/me/assessments/{assessmentId}/direct-checks/{conditionId}`를 더했다. 응답은 `{conditionId, checked}`. 같은 요청을 다시 보내도 결과가 같다
- 체크는 판정 결과를 바꾸지 않는다(판정 요청·판정 기록에 넣지 않음). 판정 기록의 공고 버전에 묶여 정정공고에는 넘어가지 않는다
- 확인 상태(확인 전·확인 중·확인 완료)와 개수는 FE가 `checked`로 센다(BE는 내리지 않음). 화면은 FE -485

### 11/11 결격 직접 확인 목록 화면 (-485)

- API 모양은 그대로다. A31·A32 「FE 규칙」에 화면을 적었다: 제목 「결격 사유에 해당하는지 확인해요」, 늘 접힌 채 시작, 머리 상태 배지, 줄은 `이름 ›`과 `비해당 ☐`. 체크는 응답 전에 먼저 바꾸고 실패하면 되돌리며, 저장 뒤 다른 신청 구분의 A3를 새로 받는다

### 11/11 A15 배정 주택형 (-560)

- A15 `units[]`에 `houseTypes`를 더했다. 그 모집단위의 공급 배정 주택형(배정 순서, 중복 없음)이고, `trackId`를 주면 그 신청 구분 배정만 본다
- 찜(F2)은 배정의 주택형으로 확인한다. 지금까지 FE는 A17 `rows[].houseType`에서 주택형을 골랐는데, 금액 미기재 공고(개발 DB N-LH-0000061206)는 A17 행에 주택형이 없어 찜할 수 없었고, A17과 배정의 주택형이 다르면(샘플 강동리엔파크 11단지 29 ↔ 29S) F2가 404였다. FE는 이제 하트를 누르면 `houseTypes`로 주택형 목록을 만들고, A17은 주택형 고르기 시트의 면적·금액 표시에만 쓴다

### 11/12 배정 없는 공고의 찜 주택형 (-736)

- A15 `houseTypes`: 공고에 공급 배정이 하나도 없으면 그 모집단위 임대조건 행의 주택형(행 순서, 중복 없음, 같은 `trackId` 거르기)을 내린다. F2는 -685부터 이런 공고의 임대조건 (모집단위, 주택형)을 찜으로 받는데 A15는 배정만 봐서 `[]`였고, 화면이 하트를 막았다
- 공고 단위 배정(물색형)뿐이면 지금처럼 `[]`다. 화면은 `houseTypes`가 비면 하트를 그리지 않는다(눌러도 찜할 수 없는 하트를 두지 않는다)

### 11/11 앱에 없는 세대원 사유 (-662)

- 사유 코드 표(`reasonCode`)에 `MEMBER_UNLISTED`(시스템 쪽)를 더했다. 세대범위에 들 수 있는 사람의 정보가 앱에 없을 때다(따로 등재된 배우자의 등본 사람 등). 전에는 사용자가 「모름」을 고르지 않았는데도 `USER_UNKNOWN`으로 나와 「확인 후 입력해 주세요」를 보였다
- 화면 문구는 「판정에 들어가는 가족 중 앱에 정보가 없는 사람이 있어요」다. 이 코드를 모르는 화면은 기본 문구(「공고문 또는 기관 확인이 필요해요」)를 쓴다
- 예비신혼부부(온보딩 3-1-1 「아직 혼인신고 전이에요」)는 예비배우자 등본의 다른 사람을 세대에 넣지 않는다(엔진 0.8.2)

### 11/16 B2 다음 할 일 안내 코드 (-837)

- B2 `items[]`에 `nextTaskGuide`를 더했다. 같은 기록의 B17 `guide`와 같은 값이다. 진행 중 카드의 「다음 할 일」이 상태만 보고 정해져 할 일 화면(B17)과 어긋나던 두 경우(서류제출 대상의 「제출했어요」 뒤, 당첨 먼저 공고의 당첨 뒤 서류 제출 전)를 맞춘다
- B2 `nextSchedule`은 그대로다. 제출 기록을 보지 않아 위 두 경우에 B17 `due`와 다를 수 있다
- FE는 `nextTaskGuide`가 없는 응답(배포 전 서버)이면 지금처럼 `status`로 문구를 정한다

### 11/13 운영자가 숨긴 공고 (-762)

- API 모양은 그대로다. 운영자가 잘못 적재한 공고를 숨기면(`notice.hidden_at`) 그 공고는 목록·검색·Home에서 빠지고, 상세·북마크 등록은 없는 공고와 같은 `404 NOTICE_NOT_FOUND`다
- 그 공고로 만든 신청 기록·북마크·찜도 내 목록·상세 조회에서 빠지고 마감 알림을 보내지 않는다. 공고 없이 직접 입력한 기록은 그대로다. 기록을 바꾸는 API(상태 변경·삭제 등)는 막지 않는다(화면에서 닿을 수 없다)
- 숨김을 풀면 기록이 그대로 다시 보인다. 숨기는 방법은 [backend README](../../backend/README.md#공고-숨김)

## 담당 표기

| 표기 | 의미 |
| --- | --- |
| `DB` | 이미 저장된 공고·사용자·판정·근거 데이터를 BE가 조회 |
| `AI` | Python 판정/추출 결과가 원천 |
| `BE` | 조회, 판정 호출, 저장, 권한 확인, ID 변환, 여러 데이터 조합 |
| `AI·BE` | Python이 재료를 주고 Java가 화면 API 모양으로 옮기거나 보강 |
| `FE` | 코드·값을 화면 표기로 바꾸고 문장을 생성 |
| `검토 필요` | 담당자 검토 또는 관련 데이터 확인이 필요한 항목 |

---

## 용어

API 이름은 용어사전의 뜻을 따른다.

| API 이름 | 용어사전 | 비고 |
| --- | --- | --- |
| `assessment` | 자격 판정(Eligibility Assessment)·판정 기록(Assessment Record) | 공고 추출 결과인 「공고 분석 결과」와 다르다 |
| `track` | 신청 구분(Housing Application Category) | API에서는 짧게 `track`으로 쓴다 |
| `housing-applications` · `applicationId` | 신청 기록(Housing Application Record) | 경로는 용어사전대로, 필드는 짧게 `application`으로 쓴다 |
| `statusRecordedAt` | 입력 시각(Recorded At) | 사건이 일어난 날이 아니라 회원이 앱에 기록한 시각 |
| `applicantType` · `supplyClass` | 신청자 유형(Applicant Category)·공급구분(Supply Category) | A1과 같은 이름·코드 |
| `priorityCategory` | 선정순위(Priority Category) | 회원이 신청할 때 고른 순위. A4의 예상 순위와 다르다 |
| `answerState` | 모름(Unknown)·미입력(Not Provided) | 「Reference · 신청 기록 등록 코드」 참고 |
| `noticeDate` | 공고일(Notice Date) | 날짜다. 판본인 공고 버전과 다르다 |
| `linkAction` | 없음(화면 연결 동작) | 추가 질문·근거 보기로 잇는 값. 용어사전의 「다음 행동」(신청 상태별 할 일 안내)과 다르다 |

---

## 빠른 탐색

> **이 문서는 A번호 순서로 읽는 문서가 아니다.**
>
> 먼저 아래에서 구현하려는 화면·기능을 찾고 → 해당 API 상세로 이동한다. 상태 코드·오류·공통 비교 구조는 필요할 때 **Reference**를 본다.

| 영역 | 화면/기능 | API |
| --- | --- | --- |
| **홈** | 내게 맞는 공고 건수·공고 일정·내 공고 | `A20` · `A21` · `B1` |
| **공고 탐색** | 목록·검색·필터 | `A11` · `A13` |
| **공고 상세** | 기본 정보·모집단위·단지 위치·일정·중복신청 안내·카카오톡 공유 | `A14` · `A15` · `A28` · `A16` · `B14` |
| **내 분석** | 판정 조회·실행·조건·순위·신청 구분·직접 확인 체크 | `A1` · `A2` · `A3` · `A4` · `A5` · `A6` · `A31` · `A32` |
| **추가 질문** | 질문 목록·답 저장·세대원 카드·자녀 추가 (초안) | `A22` · `A23` · `A24` · `A25` · `A26` · `A27` |
| **근거·원문** | 판정 근거·공고 근거·파일 | `A7` · `A8` · `A9` · `A10` |
| **임대조건·계산** | 임대조건·보증금 전환·전세임대 예상 금액 | `A17` · `A18` · `A19` |
| **신청 관리** | 목록·상세·상태 변경·제출 기록·기록 삭제·중복신청 안내 | `B2` · `B3` · `B4` · `B5` · `B6` · `B7` · `B15` |
| **신청 기록 등록** | 공고 검색·입력 정보·공고 연결 등록·직접 입력 등록·입력 내용 수정 | `B8` · `B9` · `B10` · `B11` · `B12` · `B13` |
| **찜·이상형 월드컵·저장됨** | 하트·찜 직후 팝업·월드컵 입구 문구·월드컵 참가 카드·저장하기·다시 고르기·신청 관리 저장됨 카드·주택 바로보기 | `F1` · `F2` · `F3` · `F4` · `F5` · `F6` · `B2` · `B3` |
| **내 프로필** | 온보딩 단계 저장·완료·내 프로필 | `U1` · `U2` · `U3` |

### 전체 Endpoint 목록

| ID | Method | Endpoint | 역할 |
| --- | --- | --- | --- |
| A1 | `GET` | `/me/notices/{noticeId}/assessment` | 기존 판정 조회 |
| A2 | `POST` | `/me/notices/{noticeId}/assessment` | 판정 실행 및 저장 |
| A3 | `GET` | `/me/assessments/{assessmentId}/conditions` | 선택 신청 구분의 조건별 판정 조회 |
| A4 | `GET` | `/me/assessments/{assessmentId}/ranking` | 선택 신청 구분의 순위·가점 조회 |
| A5 | `GET` | `/notices/{noticeId}/selection-methods` | 공고의 선정 방식 조회 |
| A6 | `PUT` | `/me/notices/{noticeId}/my-track` | 내 신청 구분 지정 |
| A7 | `GET` | `/me/assessments/{assessmentId}/evidences` | 내 판정에 사용된 근거 조회 |
| A8 | `GET` | `/notices/{noticeId}/evidences` | 공고 자체의 신청 구분·선정 방식 근거 조회 |
| A9 | `GET` | `/files/{fileId}/access` | 원문 파일 접근 정보 조회 |
| A10 | `GET` | `/notices/{noticeId}/files` | 공고 첨부 목록 조회 |
| A11 | `GET` | `/notices` | 공고 목록·검색·필터·판정 결과 필터 (NTC-01·02·03) |
| A13 | `GET` | `/notices/count` | 필터 시트의 「공고 n건 보기」 건수 (NTC-02) |
| A14 | `GET` | `/notices/{noticeId}` | 공고 상세 요약·접수 정보·취소 상태 (NTC-04) |
| — | `PUT` / `DELETE` | `/me/notices/{noticeId}/bookmark` | 공고 북마크 저장·해제 (-738) |
| — | `GET` | `/me/notice-bookmarks` | 내 공고 북마크 목록 (-738) |
| A15 | `GET` | `/notices/{noticeId}/recruit-units` | 주택 탭 모집단위 목록 (NTC-04) |
| A16 | `GET` | `/notices/{noticeId}/schedule` | 일정·서류 탭 공고 일정 (NTC-04) |
| A17 | `GET` | `/notices/{noticeId}/rent-conditions` | 주택 상세 임대조건 표 (NTC-05) |
| A18 | `GET` | `/notices/{noticeId}/rent-conditions/{rentConditionId}/conversion` | 보증금 전환 계산 (NTC-06) |
| A19 | `GET` | `/notices/{noticeId}/jeonse-estimate` | 전세임대 예상 금액 계산 (NTC-06) |
| A20 | `GET` | `/me/home/notice-counts` | 홈 「내게 맞는 공고」 접수 예정·접수 중·마감 건수 (NTC-03) |
| A21 | `GET` | `/me/home/schedules` | 홈 공고 일정 주간 달력 (PRE-04) |
| A22 | `GET` | `/me/notices/{noticeId}/additional-questions` | 이 공고에서 답이 필요한 추가 질문 목록 (USR-05) |
| A23 | `PUT` | `/me/notices/{noticeId}/additional-questions/{questionId}/answer` | 질문 하나의 답 저장 (USR-06) |
| A24 | `POST` | `/me/household-members` | 세대원 추가 (USR-06, 초안) |
| A25 | `PUT` | `/me/household-members/{memberId}` | 세대원 수정 (USR-06, 초안) |
| A26 | `DELETE` | `/me/household-members/{memberId}` | 세대원 삭제 (USR-06, 초안) |
| A27 | `POST` | `/me/children` | 자녀 추가 (USR-06, 초안) |
| A28 | `GET` | `/notices/{noticeId}/complexes` | 주택 탭 단지 위치·생활환경 (FUT-03·09~12, -505) |
| A29 | `POST` | `/me/commutes` | 단지·매물에서 내 장소까지 대중교통 출퇴근 경로 (FUT, -508) |
| A30 | `GET` | `/notices/{noticeId}/floor-plans` | 주택 상세 주택형별 평면도 (NTC-05, -628) |
| A31 | `PUT` | `/me/assessments/{assessmentId}/direct-checks/{conditionId}` | 직접 확인 조건 「해당 없음」 체크 (-665) |
| A32 | `DELETE` | `/me/assessments/{assessmentId}/direct-checks/{conditionId}` | 직접 확인 조건 체크 풀기 (-665) |
| B1 | `GET` | `/me/home/applications` | 홈 「내 공고」 진행 중 신청 기록 카드 (APP-05·DUP-01) |
| B2 | `GET` | `/me/housing-applications` | 내 신청 목록 (APP-05) |
| B3 | `GET` | `/me/housing-applications/{applicationId}` | 신청 상세·종료 상세 (APP-02·03) |
| B4 | `PUT` | `/me/housing-applications/{applicationId}/status` | 신청 상태 변경 (APP-02) |
| B5 | `PUT` | `/me/housing-applications/{applicationId}/submissions/{stage}` | 제출 기록 (APP-02) |
| B6 | `DELETE` | `/me/housing-applications/{applicationId}/submissions/{stage}` | 제출 취소 (APP-02) |
| B7 | `DELETE` | `/me/housing-applications/{applicationId}` | 앱 기록 삭제 (APP-03) |
| B8 | `GET` | `/me/housing-applications/notice-search` | 신청 기록용 공고 검색, 마감·취소 공고 포함 (APP-01) |
| B9 | `GET` | `/me/notices/{noticeId}/housing-application-form` | 신청 기록 입력 정보 (APP-01) |
| B10 | `POST` | `/me/housing-applications` | 신청 기록 등록 — 공고 연결 (APP-01) |
| B11 | `POST` | `/me/housing-applications/manual` | 신청 기록 등록 — 직접 입력 (APP-01) |
| B12 | `PUT` | `/me/housing-applications/{applicationId}/answers` | 입력 내용 수정 — 공고 연결 (APP-03) |
| B13 | `PUT` | `/me/housing-applications/{applicationId}/manual-notice` | 입력 내용 수정 — 직접 입력 (APP-03) |
| B14 | `GET` | `/me/notices/{noticeId}/multiple-application-notices` | 공고 상세 중복신청 안내 (DUP-01) |
| B15 | `GET` | `/me/housing-applications/multiple-application-notices` | 신청 기록 카드 중복신청 안내 (DUP-01) |
| B16 | `PUT` | `/me/housing-applications/{applicationId}/document-checks` | 서류 체크 저장 (PRE-05) |
| B17 | `GET` | `/me/housing-applications/{applicationId}/next-tasks` | 신청 상세 다음 할 일 (PRE-01·04·06) |
| B18 | `GET` | `/me/housing-applications/status-confirmations` | 지난 일정의 상태 확인 건 목록 (PRE-04·06) |
| B19 | `PUT` | `/me/housing-applications/{applicationId}/status-confirmations/hidden` | 상태 확인 건 숨김 (PRE-04) |
| B20 | `GET` | `/me/housing-applications/{applicationId}/documents` | 서류 목록·미리 보기·서류 정보 없음 (PRE-02·06) |
| B21 | `GET` | `/me/housing-applications/{applicationId}/documents/{requirementId}` | 서류 발급 기준 상세 (PRE-03) |
| B22 | `GET` | `/me/housing-applications/{applicationId}/document-progress` | 서류 준비 진행률·카드 요약 (PRE-05) |
| F1 | `GET` | `/me/notices/{noticeId}/house-likes` | 공고별 찜 목록·카드 값·찜 개수 (FUT-13, -534) |
| F2 | `PUT` | `/me/notices/{noticeId}/house-likes/{recruitUnitId}/{houseType}` | 찜하기 (FUT-13, -534) |
| F3 | `DELETE` | `/me/notices/{noticeId}/house-likes/{recruitUnitId}/{houseType}` | 찜 풀기 (FUT-13, -534) |
| F4 | `PUT` | `/me/notices/{noticeId}/saved-house/{recruitUnitId}/{houseType}` | 저장하기·다시 고르기 (FUT-14·15, -535) |
| F5 | `DELETE` | `/me/notices/{noticeId}/saved-house` | 저장 취소 (FUT-15, -535) |
| F6 | `GET` | `/me/saved-houses` | 저장한 주택 목록 — 신청 관리 「저장됨」 카드 (FUT-15, -535) |
| U1 | `PUT` | `/members/me/onboarding/steps/{step}` | 온보딩 단계 저장 (USR-01) |
| U2 | `POST` | `/members/me/onboarding/complete` | 온보딩 완료 (USR-01) |
| U3 | `GET` | `/members/me/profile` | 내 프로필 (USR-02) |
| U4 | `PUT` | `/members/me/profile/steps/{step}` | 내 정보 영역 수정 (USR-02·CHG) |
| U5 | `POST` | `/members/me/profile/steps/{step}/change-preview` | 내 정보 저장 전 확인 (CHG) |
| U6 | `GET` | `/me/places` | 내 장소 목록 (FUT, -508) |
| U7 | `POST` | `/me/places` | 내 장소 추가 (FUT, -508) |
| U8 | `PUT` | `/me/places/{placeId}` | 내 장소 수정 (FUT, -508) |
| U9 | `DELETE` | `/me/places/{placeId}` | 내 장소 삭제 (FUT, -508) |
| U10 | `GET` | `/me/places/search` | 장소 이름으로 찾기 (FUT, -627) |

### 내 분석 호출 흐름

```text
공고 상세 진입
   │
   ├─ A1 GET assessment
   │      │
   │      ├─ 200 → 기존 판정 사용
   │      │        (NOT_EVALUATED·NOT_SUPPORTED도 200으로 바로 답한다)
   │      │
   │      └─ 404 ASSESSMENT_NOT_FOUND
   │                  ↓
   │             A2 POST assessment
   │                  ↓
   │        tracks[].assessmentId
   │                  │
   │            ┌─────┴─────┐
   │            ↓           ↓
   │       A3 conditions  A4 ranking
   │
   └─ A5 selection-methods
```

근거 조회:

```text
조건 / 순위 / 가점 근거
        ↓
A7 assessment evidences

신청 구분 / 선정 방식 근거
        ↓
A8 notice evidences

공고 첨부 목록
        ↓
A10 notice files

원문 열기
        ↓
A9 files/access
```

### 내 분석 핵심 원칙

```text
판정 계산 = 공고당 한 번
```

A2에서 공고의 모든 신청 구분을 한 번에 판정한다.

```text
컴포넌트 조회 = assessmentId 기준
```

A3/A4/A7은 판정을 다시 실행하지 않고 **저장된 판정 기록을 읽는다.**

```text
A5/A8 = 공고 데이터
```

선정 방식과 신청 구분/선정 방식 근거는 사용자 판정과 무관하다.

### 홈 호출 구성

홈(-195)은 컴포넌트마다 API를 따로 부른다. 홈 진입 때 셋을 동시에 부르고, 하나가 실패하면 그 컴포넌트만 「다시 시도」를 띄운다.

| 컴포넌트(화면 이름) | API | 다시 부르는 때 |
| --- | --- | --- |
| 「내게 맞는 공고」 접수 전·접수 중·마감 | `A20` | 홈 진입·탭 복귀·관심 지역 「적용」 후 |
| 「공고 일정」 주간 달력 | `A21` | 위와 같음 + 다른 주로 넘길 때 |
| 「내 공고」 | `B1` | 홈 진입·탭 복귀·신청 상태 변경(B4) 성공 후 |
| 07-5 상태 확인 팝업·알림(종) 「확인할 것」 | `B18` + 정정 건 API | 앱 진입 때. 팝업에서 답(B4·B5)·숨김(B19)을 저장한 뒤. 정정 건 API는 아직 없다(-246) |

- 07-5는 B18 `items`가 있을 때 한 번 띄운다. 여러 건이면 팝업 하나 → 확인 목록이다. 상태 확인 건과 정정 건은 FE가 한 목록으로 합친다. 한쪽 호출이 실패해도 다른 쪽은 보인다
- 관심 지역은 서버에 저장하지 않고 FE가 기기에 저장한다. A20에는 5자리 지역 코드를 `region`으로 반복 전달한다. A21도 같은 5자리 지역 코드를 반복 전달한다. 전국이거나 관심 지역이 없으면 보내지 않는다(거르지 않음). 관심 지역 선택 목록은 동일 기준의 공식 법정동 자료를 FE 기기에 포함한다
- 신청 상태 변경과 「종료 목록으로 옮기기」는 B4로 저장한다
- -247의 「Home API 한 번 호출」 대신 다른 화면처럼 컴포넌트별로 나눴다

### 신청 관리 호출 구성

신청 관리는 컴포넌트마다 API를 따로 부른다. 탭마다 B2를 부르고, 상세는 B3와 A14를 함께 부른다. A14만 실패하면 공고 정보 칸에만 「다시 시도」를 띄운다.

| 컴포넌트 | API | 다시 부르는 때 |
| --- | --- | --- |
| 목록 | `B2` | 탭 진입·화면 복귀·`B4`·`B7` 성공 후. 상태 변경으로 탭이 바뀔 수 있어 저장 뒤에는 두 탭을 모두 새로 받는다 |
| 상세의 기록 정보 | `B3` | 진입·`B4`·`B5`·`B6`·`B12`·`B13` 성공 후 |
| 상세의 공고 정보 | `A14` | 진입. `noticeId`가 `null`이면 부르지 않고 B3 `manualNotice`를 쓴다 |
| 공고 상세의 기록 버튼 | `B2`(`noticeId`) | 공고 상세 진입·화면 복귀 |
| 목록·상세의 중복신청 안내 줄 | `B15` | 목록·상세와 같은 때. 실패해도 줄만 숨긴다 |
| 상세의 다음 할 일 | `B17` | 진입·`B4`·`B5`·`B6`·`B12`·`B13` 성공 후. 실패하면 할 일 칸에만 「다시 시도」 |
| 상세의 전체 일정 | `A16`(`noticeId`, `trackId`) | 진입·`B12` 성공 후. `noticeId`가 `null`이거나 공고가 취소면 부르지 않는다(A16 「07-6 전체 일정」) |
| 목록·상세의 서류 준비 n/m | `B22` | 목록은 서류 단계 카드(`DOCUMENT_TARGET`)만, 상세는 진입. `B4`·`B12`·`B16` 성공 후. 실패하면 n/m 자리만 숨긴다 |

- S2 단계 API는 B번호를 쓴다. B는 단계 이름 S2-B와 다르다
- 다음 행동·일정(S2-C)은 B17과 A16, 서류 준비 n/m(S2-D)은 B22다. 제출자료 화면은 B16·B20·B21이다

### 등록 호출 흐름

```text
07-3 ① 공고 검색
   ├─ B8 GET notice-search
   │      ├─ 결과 선택 + 「다음」 → 07-3 ②
   │      └─ 「직접 입력하기」 → 직접 입력 1/2 (호출 없음)
   │
07-3 ② 신청 항목 선택
   ├─ B9 GET housing-application-form
   │      └─ 세 칸 모두 HIDDEN이면 ②를 건너뛰고 ③
   │
07-3 ③ 현재 상태 선택   (호출 없음)
   │
07-3 ④ 등록 내용 확인
   └─ B10 POST housing-applications → 07-6

직접 입력 1/2 → 직접 입력 확인 2/2
   └─ B11 POST housing-applications/manual → 07-6

신청 상세·과거 신청 상세 「수정」
   ├─ 공고 연결 기록: B9 GET housing-application-form → 07-3 ② → B12 PUT answers → 상세
   └─ 직접 입력 기록: 직접 입력 1/2 → B13 PUT manual-notice → 상세
```

### 등록 핵심 원칙

```text
저장 = ④·2/2의 「등록하기」 한 번
```

①~③(또는 직접 입력 1/2)의 값은 FE가 들고 있다가 B10(또는 B11)으로 한 번에 보낸다. 중간 저장은 없다(`검토 필요`: 이어쓰기가 필요하면 draft API를 추가).

```text
기록값 = 회원이 실제로 신청한 값
```

서버는 추천값(`suggested`)만 준다. 모르는 값을 기본값으로 채우지 않는다. 프로필이 바뀌어도 기록은 자동으로 바꾸지 않는다. 선택지가 하나뿐인 칸은 자동 선택할 수 있다(모르는 값이 아니므로).

```text
모름 ≠ 미입력
```

「기억나지 않아요」는 `UNKNOWN`으로 저장하고 다시 묻지 않는다. 답하지 않고 넘어간 칸은 `NOT_PROVIDED`로 남기고, 필요한 화면에서 다시 물을 수 있다.

```text
신청 기록 ≠ 청약 신청
```

이 기록은 공급기관의 실제 신청·심사 상태를 바꾸지 않는다. 서류 선별·중복신청 검토·다음 행동의 기준으로만 쓴다.

### 추가 질문 호출 흐름

```text
내 분석 탭 진입
   A1 → (404면 A2) → A3 / A4, A22(입구 카드)
                       │  줄의 linkAction: { type: INPUT, questionIds: [...] }
                       ▼
                  [입력하기] 또는 입구 카드 버튼
                       │
              A22 GET (시트를 처음 열 때)
                       │
                       ▼
                  바텀시트 ──── ✕ ───→ API 호출 없음. 다음에 다시 묻는다
                       │
                  [저장하기] 또는 「잘 모르겠어요, 넘어갈게요」
                       │
              A23 PUT  답 저장
                       │
                       ├─ followUpQuestion 있음 → 뒤 질문으로 이어 간다
                       ├─ 연 질문이 더 남음 → 다음 질문으로 이어 간다
                       └─ 그 밖 → 시트를 닫는다
                       │
              시트가 닫히면 A1 → A3 / A4 다시 조회 (A23이 다시 판정해 두어 보통 404가 없다)
```

입구 카드는 FE가 `applyTrackIds`로 보고 있는 신청 구분의 질문만 거르고, 버튼은 그 질문을 `order` 순서로 이어서 묻는다. 저장 뒤 A22를 다시 부르지 않는다. A23 응답의 `remainingQuestionIds`가 있으면 그 목록에 남은 질문만 이어 묻고, `null`이면 처음 받은 목록을 쓴다.

줄의 `입력하기`는 그 줄의 질문만 연다(Figma `783:1187` 「그 질문 하나만」). 예외는 둘이다. 선행 질문에 「네」로 답하면 뒤 질문이 이어지고, `questionIds`가 여럿이면(따로 사는 부모 두 명) 차례로 묻는다.

### 추가 질문 핵심 원칙

```text
저장 범위 = 서버가 정한다
```

공통 답과 공고 전용 답을 요청으로 가르지 않는다. 질문의 `saveScope`로 내려 주고 FE는 배지·안내 문구만 바꾼다.

```text
질문 = 사람마다 한 건
```

같은 등본 부모는 몇 분이든 한 건이다(`Q22-1:parents-together`, Q22-1·Q22-2·Q22-3p·Q22-3·Q22-4). 같은 등본 세대원(부모·배우자·자녀 제외, 조부모·배우자의 부모·조부모·손자녀)도 몇 분이든 한 건이다(`Q22-8:members-together`, Q22-8·Q22-9·Q22-10p·Q22-10·Q22-11). 같은 등본이 아닌 가족(`+ 따로 사는 가족 추가`로 같은 등본 「아니요」로 더한 사람)은 한 분씩 `Q22-1:{memberId}`·`Q22-8:{memberId}`로 묻는다. `linkAction.questionIds`에도 이 값이 들어간다(-456).

- 묶음은 세대원 카드의 같은 등본 여부(`isResidentTogether`)로 가른다. 온보딩 카드는 늘 같은 등본이라 묶음에 든다.
- 묶음 답은 회원 한 칸(카탈로그 질문의 `together.field_keys`, 예: `co_registered_parents_monthly_income`)에, 한 분씩 받은 답은 세대원 행(`field_keys`, 예: `household_members[].monthly_income`)에 저장한다. `fields[].fieldKey`도 이 식별자다.
- 주택(Q22-4·Q22-11)의 같은 등본 묶음은 온보딩 5-2 「본인 외 세대구성원 주택」이 「예」일 때만 나온다. 「아니요」면 엔진이 없음으로 채우고, 비어 있거나 모름이면 5-2를 다시 묻는다(-460). 따로 사는 가족은 늘 묻는다.
- 판정은 묶음 값을 한 사람의 값처럼 한 번만 더한다. 공고가 같은 등본 부모 중 일부만 합산하면(예: 나이 조건) 나눌 수 없어 확인 필요다.
- 배우자(Q22-6·Q22-7p·Q22-7)는 `SPOUSE` 한 건이고 본인 표 `spouse_total_assets`·`spouse_car_value`다. Q22-12 「부양하는 직계존속과 그 배우자 주택」은 회원 한 칸 `supported_ascendant_owns_house`다.

```text
✕ = 저장하지 않는다
```

`✕`는 API를 부르지 않고, 다음에 다시 묻는다.

---

## A3/A4 조회 단위

**A안으로 정했다(-352).** 판정 기록은 공고당 한 행이고 모든 신청 구분의 결과가 그 안에 있다. 그래서 `assessmentId`는 기록 ID와 신청 구분 ID를 이은 문자열이다(A1·A2 `assessmentId`). FE -325·-326이 이 경로로 연동했다.

### A안 — 채택

```text
A1
 ↓
신청 구분별 assessmentId

사용자가 청년 신청 구분 선택
 ↓
GET /me/assessments/{청년 assessmentId}/conditions
GET /me/assessments/{청년 assessmentId}/ranking
```

즉 **신청 구분 하나를 선택할 때 그 신청 구분의 판정을 읽는다.**

### B안 — 채택하지 않음

```text
공고 하나
 ↓
모든 신청 구분의 conditions / ranking을 한 번에 조회
```

신청 구분을 바꿀 때마다 필요한 것만 읽는 A안이 FE 연동과 맞고, 저장 구조를 바꾸지 않아도 된다.

---

## Reference · 추출 값이 빌 때

AI가 공고에서 값을 찾지 못하면 그 칸은 `null`(목록은 `[]`)이다. 0이나 빈 문자열로 채우지 않는다. 지금 스키마는 「원문에 없음」과 「AI가 못 찾음」을 구별하지 않는다. 그래서 BE·FE는 `null`을 「모름」으로 다루고, 그 줄을 생략하거나 「공고 확인」으로 둔다. 「개별 안내」처럼 원문이 값을 미룬 경우는 칸마다 따로 표시한다(예: 일정 `date_status`, 임대조건 `valueStatus`).

11/06 공개 9건에서 빈 칸을 세면 다음과 같다. 다시 세는 방법은 `ai/src/oinkoink_ai/evaluation/empty_fields.py`에 있다.

| 추출 칸 | 쓰는 곳 | 비는 경우 | 빈 수(9건) | 비었을 때 |
| --- | --- | --- | --- | --- |
| `recruit_unit.sido`·`sigungu` | 지역 필터(DB 지역 연결), 판정 근무지 | 원문이 「광역시」「기타 도」「전체」처럼 지역을 나열하지 않음 | 4/47·5/47 | 지역 연결 `UNKNOWN`, `region: null` |
| `recruit_group.total_units` | A11·A14 `totalUnits` | 물색형·호별형은 총 호수가 없을 수 있음. 「총 n호」를 놓친 공고도 있음 | 6/9 | `supply_allocation.units` 합으로 대신 셈, 그것도 없으면 `null` |
| `rent_condition.deposit`·`monthly_rent` | NTC-05 임대조건 | 전세임대(지원 한도)·매입임대(시세 비율)는 금액이 없음 | 6/61·9/61 | `null`, `valueStatus`로 사유 |
| `rent_condition.exclusive_area_m2` | NTC-05, A15 모집단위 `areaRange` | 물색형·매입임대는 없음. 단지형 표의 면적 칸을 놓친 공고가 있음 | 16/61 | 면적 줄 생략 |
| `rent_condition.lease_term` | NTC-05 | 공고 전체에 한 번만 적거나 계층별로 다름 | 47/61 | 생략 |
| `rent_condition.market_rate_ratio` | NTC-05, A11 | 시세 비율을 말하지 않는 공고가 대부분 | 59/61 | 생략 |
| `schedule_item.ends_at` | 일정·다음 일정 | 하루짜리 일정 | 20/44 | 시작 날짜만 표시 |
| `selection_method.tie_breaker`·`waitlist_validity` | A14 선정방식, 중복신청 대조 | 원문에 없거나 「영구」「별도로 없음」처럼 기간이 아님 | 10/20·18/20 | 생략 |
| `notice_version.schedule_pattern` | 중복신청 대조(188) | 물색형, 신청 방법마다 서류 시점이 다른 공고(현장은 접수 때, 인터넷은 대상자 발표 뒤) | 4/9(493 반영 뒤) | 대조가 절차 `UNKNOWN`으로 다룸. 신청 완료를 서류 제출로 보지 않음 |
| `duplicate_restriction.release_events` | 중복신청 대조 | 해제 시점을 말하지 않는 제한(예비 지위 대체·입주 후 명부 제외) | 10/12 | 서류제출 종료로 풀리는 제한으로 보지 않음 |

---

## Reference · 공통 비교 모델

A1 `blockingConditions[]`와 A3 `conditions[]`에서 사용하는 공통 구조다.

### `comparison`

```json
{
  "field": "monthly_income",
  "aggregate": "sum",
  "threshold": {
    "op": "<=",
    "value": 3482964,
    "unit": "KRW/month",
    "ref": {
      "lookupTableId": "LT-M08-income100",
      "axes": {"householdSize": 1},
      "sourceLabel": "소득기준(도시근로자 가구원수별 월평균소득 100%)"
    }
  },
  "userValue": 2800000,
  "baseDate": {
    "kind": "NOTICE_DATE",
    "date": "2026-10-12"
  }
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `field` | `AI` | 비교한 사실 칸. 비교가 하나인 규칙에도 온다. 예: `birth_date`, `monthly_income`, `residence_sido`. 칸 이름은 U1 확정 전 임시안 |
| `aggregate` | `AI` | `sum`, `max`, `min`. 단일 값이면 `null` |
| `threshold.op` | `AI` | 비교 방식 |
| `threshold.value` | `AI` | 실제 비교 기준값 |
| `threshold.unit` | `AI` | 값의 단위 코드 |
| `threshold.ref` | `AI` | 기준표에서 찾은 값일 때 원래 기준. 기준표 ID, 축 값(가구원 수 등), 기준표 원문 이름 |
| `userValue` | `AI` | 판정에 실제 사용한 사용자 값 |
| `baseDate` | `AI/판정 기록` | 이 조건에 사용한 기준일. `kind`: `NOTICE_DATE` / `FIXED` / `APPLY_DATE` |

### `threshold.op`

추출 쪽 조건식 표기를 그대로 쓴다.

```text
==
!=
<
<=
>
>=
between
in
```

FE 예:

```text
<       → 미만
<=      → 이하
>=      → 이상
between → min~max
in      → 값 중 하나
```

기간 「N년·N개월 이내」는 `date_diff` `<` N으로 온다(만 N년이 되기 전, -308). FE는 「N년 미만」으로 보이거나 원문 표기(`sourceLabel`)를 쓴다. 나이 「만 N세 이하」는 `<=`다.

`in` 조건은 `{op: "in", value: [...]}`로 온다(판정 담당 확인 10/30).

### `threshold.unit`

추출 쪽 조건식 표기를 그대로 쓴다. 숫자가 아닌 값(날짜·지역·참거짓 등)은 단위가 없다(`null`).

```text
KRW
KRW/month
percent
years
months
days
```

예:

```text
KRW/month + 2800000 → 월 280만 원
null      + "경기도" → 그대로
null      + false    → 대상 항목별 문구 (예: HOUSING이면 "무주택")
```

> **추출 담당 확인(10/30)**
>
> 지역은 행정구역 코드가 아니라 지역 이름 문자열이다. 사용자 칸은 `residence_sido`("경기도"), `residence_sigungu`("경기도 의정부시")이며 U1 확정 전 임시안이다.
>
> 나이는 원문에 따라 생년월일 범위(`between` 날짜)로 올 수 있다.

> **판정 담당 확인(10/30): 만 나이는 FE가 계산한다**
>
> 생년월일 범위 규칙은 엔진이 날짜 그대로 비교하므로 만 나이 값이 오지 않는다. FE가 `baseDate`로 내 만 나이를 계산해 보여 준다. 기준 문구는 날짜를 나이로 바꾸면 경계가 어긋날 수 있어, "1986.10.03.~2007.10.02. 출생"처럼 날짜로 보여 주거나 `sourceLabel` 원문을 쓴다.
>
> 날짜 차(`date_diff`) 꼴로 추출된 규칙은 `userValue`에 계산된 만 나이가 들어온다.

### `threshold.ref`

비교에 실제 사용한 숫자뿐 아니라 **그 숫자가 어디에서 나온 기준인지** 보여 주기 위한 값.

예:

```json
{
  "sourceLabel": "소득기준(도시근로자 가구원수별 월평균소득 100%)"
}
```

FE:

```text
소득기준(도시근로자 가구원수별 월평균소득 100%) 이하 (348만 원)
```

기준표에서 찾은 값이 아니면 `ref: null`이다.

판정 응답에는 기준표 ID·축 값·원문 이름이 함께 온다(판정 담당 확인 10/30, 3.1 예시). 위 예시는 FE가 문장에 쓰는 원문 이름만 보인 것이다.

> **추출 담당 확인(10/30)**
>
> 기준 종류·%를 따로 담는 칸은 아직 없고, 기준표 원문 이름에 그대로 들어 있다. 우선 원문 이름을 쓰고, 칸 추가는 BE·AI 논의 후 반영한다.

### 여러 비교를 묶은 규칙 — `parts[]`

규칙 하나가 비교 여러 개를 묶으면 사용한다.

예:

```text
2순위 조건
= 소득 조건
+ 자산 조건
+ 자동차 조건
```

응답:

```json
{
  "comparison": {},
  "parts": [
    {
      "field": "monthly_income",
      "aggregate": "sum",
      "threshold": {},
      "userValue": 2800000,
      "result": "MET"
    },
    {
      "field": "total_asset",
      "aggregate": "sum",
      "threshold": {},
      "userValue": 150000000,
      "result": "MET"
    }
  ]
}
```

`comparison`은 결과를 결정한 대표 비교, `parts[]`는 규칙을 구성한 개별 비교 재료다.

---

> **내 분석** · 판정 조회·실행, 조건·순위·가점, 내 신청 구분과 선정 방식을 다룬다.

## A1 · A2 판정 조회 / 실행

### Endpoint

```text
GET  /me/notices/{noticeId}/assessment
POST /me/notices/{noticeId}/assessment
```

### 역할

- **GET**: 현재 사용자 입력·공고 버전·규칙 기준으로 **재사용 가능한 기존 판정**을 찾는다. Python 판정을 부르지 않는다.
- **POST**: 판정이 없다면 BE가 저장된 입력을 모아 Python 판정을 실행하고 결과를 저장한다. **동기로 처리한다**(-352). 판정 API 응답 시간 상한이 1.5초다.

#### 재사용 기준 (-352)

판정 기록 재사용 키(-236)가 같으면 재사용한다. 키에 들어가는 것:

- 회원, 프로필 입력 버전
- 공고 버전, 규칙 재생성 차수, 스키마 버전, 엔진 버전
- 판정 요청 본문(세대원, 신청 이력, 지정 신청 구분, 공고별 답변, 선택값). 자가 확인 답은 없어졌다(-392)

신청일 기준 판정(`uses_apply_date`)이면 같은 KST 날짜에만 재사용한다. 하나라도 다르면 GET은 `404 ASSESSMENT_NOT_FOUND`다. 내 신청 구분(A6)을 바꿔도 요청 본문이 바뀌므로 재판정한다.

GET이 바로 200으로 답하는 상태:

| 상태 | 조건 |
| --- | --- |
| `JUDGED` | 재사용할 수 있는 기록이 있음 |
| `NOT_EVALUATED` | 프로필이 없음 |
| `NOT_SUPPORTED` | 판정을 열지 않은 상품 |

`UPDATING`·`FAILED`는 POST가 판정 API를 불렀을 때 나온다. `UPDATING`은 판정이 오래 걸려서가 아니라 **공고 쪽이 분석·정정 반영 중**(판정 API `NOT_READY`)일 때다. `UPDATING`과 `FAILED` + `ANALYSIS_FAILED`(공고 분석 실패)에서 같은 공고의 이전 기록이 있으면 `freshness: PREVIOUS`로 그 결과를 함께 내린다. 이전 기록은 지금 회원 입력 버전으로 판정했고, 판정을 다시 연 시각이 있으면 그 뒤에 판정한 가장 최근 기록이다. 판정 요청 실패(`FAILED` + `REQUEST_FAILED`)는 이전 기록이 있어도 함께 내리지 않는다(-574).

#### 동시 POST (-352)

같은 기준의 POST가 동시에 들어오면 판정 기록이 두 건 생길 수 있고, v1은 이를 허용한다. 기록은 추가만 하고 고치지 않으며, 같은 기준이면 결과가 같고, GET은 최신 1건을 읽는다.

### Request

Path:

| 필드 | 타입 | 담당 | 설명 |
| --- | --- | --- | --- |
| `noticeId` | string | `FE → BE` | 공고 ID |

Body 없음.

> `BE`
>
> 판정에 필요한 사용자 프로필, 공고별 답변, 신청 이력, 지정 신청 구분 등은 서버에서 조회해 판정 입력으로 만든다.

### Response

```json
{
  "assessmentState": "JUDGED",
  "freshness": "CURRENT",
  "retryAfterSeconds": null,
  "failureReason": null,
  "defaultTrack": {
    "trackId": "track-youth",
    "source": "MY_TRACK"
  },
  "tracks": []
}
```

#### 최상위 필드

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `assessmentState` | `BE` | 판정 기록/처리 상태를 API 상태로 반환 |
| `freshness` | `BE` | `CURRENT` / `PREVIOUS`. `PREVIOUS`는 `UPDATING`·공고 분석 실패에 지금 내 정보로 판정한 이전 기록을 함께 내릴 때만(-574) |
| `retryAfterSeconds` | `BE` | `UPDATING`일 때 재조회 간격. 30초, 그 밖에는 `null` |
| `failureReason` | `BE` | `FAILED`일 때만. `ANALYSIS_FAILED`(공고 분석 실패) / `REQUEST_FAILED`(판정 요청 실패·오류). 그 밖에는 `null`. A11 목록 카드 `assessment.failureReason`과 같다(-355). 판정 API는 분석 실패도 NOT_READY로 답해서, BE가 현재 버전의 `notice_revision.processing_status = FAILED`를 보고 가른다 |
| `defaultTrack` | `BE` | 처음 화면에 보여 줄 신청 구분. 판정 결과가 없으면 `null` |
| `tracks[]` | `DB + AI + BE` | 공고 신청 구분 + 판정 요약 조합 |

#### `defaultTrack`

```json
{
  "trackId": "track-youth",
  "source": "MY_TRACK"
}
```

| `source` | 조건 |
| --- | --- |
| `MY_TRACK` | 사용자가 신청 구분을 지정함 |
| `FIRST_MATCH` | 지정 신청 구분 없음 + 해당 가능한 신청 구분 있음 |
| `ALL` | 해당 가능한 신청 구분이 없거나 판정 전 |

### `tracks[]`

```json
{
  "trackId": "track-youth",
  "applicantType": "YOUTH",
  "supplyClass": "GENERAL",
  "idStatus": "MATCH",
  "result": "ELIGIBLE",
  "rank": {
    "state": "RANKED",
    "value": 1
  },
  "allocation": {
    "targetKind": "HOUSE",
    "targetCount": 38,
    "units": 412
  },
  "eligibleUnitCount": 1,
  "totalUnitCount": 1,
  "isMyTrack": true,
  "assessmentId": "1024:track-youth",
  "trackResult": {}
}
```

| 필드 | 담당 | 주석 |
| --- | --- | --- |
| `trackId` | `DB` | 공고의 신청 구분 ID |
| `applicantType` | `DB` | 신청자 유형 |
| `supplyClass` | `DB` | 일반/우선 등 공급구분 |
| `idStatus` | `AI` | 신청 구분 해당 여부 |
| `result` | `AI` | 신청 구분 종합 판정 |
| `rank` | `AI` | 순위 요약 |
| `allocation` | `DB + BE` | 공급 배정 데이터 |
| `eligibleUnitCount` | `AI/BE` | 판정 결과와 공급 단위를 이용한 집계 |
| `totalUnitCount` | `DB/BE` | 전체 신청 단위 수 |
| `isMyTrack` | `DB + BE` | 사용자 지정 신청 구분과 비교 |
| `assessmentId` | `DB + BE` | 저장된 판정 기록에서 이 신청 구분을 가리키는 ID. 아래 참고 |
| `trackResult` | 혼합 | 아래 참고 |

#### `assessmentId` (-352)

`"{판정 기록 ID}:{trackId}"` 형식의 문자열이다(예: `1024:track-youth`). FE는 값을 해석하지 않고 A3·A4·A7 경로에 그대로 쓴다(경로에 넣을 때 인코딩). BE는 나눠서 판정 기록이 본인 것인지와 그 기록에 신청 구분이 있는지 확인하고, 아니면 `404 ASSESSMENT_RECORD_NOT_FOUND`다.

판정 기록이 있으면 `NO_MATCH`를 포함한 모든 신청 구분에 `assessmentId`가 있다. 기록 안에 모든 신청 구분의 결과가 들어 있기 때문이다. 엔진이 `NO_MATCH` 신청 구분의 조건을 비워 보내면 A3는 빈 `conditions[]`를 낸다. `null`은 판정 기록이 없을 때(`NOT_EVALUATED`·`NOT_SUPPORTED`, 이전 기록이 없는 `UPDATING`·공고 분석 실패, 판정 요청 실패)뿐이다.

### `tracks[].trackResult`

```json
{
  "applyUnit": "HOUSE",
  "autoTransferTrackId": null,
  "blockingConditions": [],
  "linkAction": null
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `applyUnit` | `DB` | 신청 단위 코드 |
| `autoTransferTrackId` | `DB + BE` | 탈락 시 함께 신청되는 신청 구분의 `trackId`. 추출이 ID를 채우기 전까지 `null`(아래) |
| `blockingConditions` | `AI + BE` | `NO_MATCH`를 만든 조건. 판정 응답 `identification`에 신청 구분 원문 표시와 비교 재료가 실린다 |
| `linkAction` | `BE` | 추가 질문 시트 연결 |

#### `autoTransferTrackId`

이전:

```json
{
  "transferNoteText": "우선공급에서 떨어지면 일반공급으로 자동으로 함께 신청돼요."
}
```

v0.2:

```json
{
  "autoTransferTrackId": "track-general"
}
```

FE는 현재 신청 구분과 전환 신청 구분의 `supplyClass` 등을 이용해 문장을 만든다.

> **추출이 ID를 채우기 전까지 `null` (-352)**
>
> 지금 추출 값 `selection_method.rejected_transfer`는 원문 문자열이라 `trackId`로 확실히 잇지 못한다. 추출 코드가 같은 공급대상의 일반공급 신청 구분 ID를 `selection_method.rejected_transfer_track_id`(`AT-…`)에 채우고(AI 304, 데이터는 337 재적재 뒤), BE가 그 ID를 `trackId`로 바꾼다(결정 기록). 못 찾으면 `null`이고, FE는 `null`이면 전환 안내를 보이지 않는다.

#### `blockingConditions[]`

```json
[
  {
    "conditionId": "R-student-status",
    "itemCode": "STUDENT",
    "subjectLabel": "대학생 신청자",
    "sourceLabel": "대학에 재학 중이거나 휴학 중인 사람",
    "target": "SELF",
    "comparison": {
      "field": "study_work_status",
      "aggregate": null,
      "threshold": {
        "op": "in",
        "value": ["UNIVERSITY", "UNIVERSITY_LEAVE"],
        "unit": null,
        "ref": null
      },
      "userValue": "EMPLOYED",
      "baseDate": {
        "kind": "NOTICE_DATE",
        "date": "2026-10-12"
      }
    }
  }
]
```

FE:

```text
걸린 조건 : 대학생
공고 기준 : 재학 또는 휴학
내 정보   : 직장인
```

값이 코드면(`UNIVERSITY` 등) FE가 표기로 바꾼다. 예시의 `UNIVERSITY_LEAVE`는 설명용 가상 코드다.

#### `NEED_NOTICE_CHECK`

사유 필드는 별도로 내려 주지 않는다.

FE 고정 문구:

```text
공고에서 이 유형의 조건이 분명하지 않아요.
공고문을 직접 확인해 주세요.
```

### A1/A2 추가 검토·확인

| 확인 사항 | 담당 | 상태 |
| --- | --- | --- |
| POST 동기/비동기 | `BE` | 동기 (-352) |
| `404 ASSESSMENT_NOT_FOUND`를 주는 정확한 재사용 기준 | `BE` | 재사용 키 (-352, A1·A2 역할) |
| 동시 POST 중복 생성 방지 | `BE` | v1은 중복 기록 허용 (-352) |
| `NO_MATCH` 신청 구분을 지정했을 때 세부 판정 | `BE` | 기록이 있으면 `assessmentId`를 줌 (-352) |
| 유형 구분 조건(`type_condition`) 추출. 경로가 여러 개인 공고에서 규칙으로 유도한다. 못 뽑은 경로는 비어 있어 `NEED_NOTICE_CHECK`로 나온다. 저장된 공고에는 재적재 뒤 들어간다 | `AI(추출)` | 구현(-336), 재적재 대기 |
| `rejected_transfer_track_id`를 `autoTransferTrackId`로 변환 | `BE + AI` | 추출 코드가 ID를 채우고(AI 304, 데이터는 337 재적재 뒤) BE가 `trackId`로 바꿈. 그전 `null` (결정 기록) |

---

## A3 조건별 판정

### Endpoint

```text
GET /me/assessments/{assessmentId}/conditions
```

> **A안 (-352)**
>
> 선택한 신청 구분의 `assessmentId`를 사용한다(A3/A4 조회 단위, A1·A2 `assessmentId`).

### 역할

저장된 판정 기록에서 지원 자격 영역을 읽는다. Python 재호출 없음.

### Response

```json
{
  "assessmentId": "1024:track-youth",
  "basis": {},
  "rankGroups": [],
  "conditions": [],
  "postApplyConditions": []
}
```

### `basis`

```json
{
  "noticeDate": "2026-10-12",
  "correctionApplied": false,
  "baseDates": [
    {
      "kind": "NOTICE_DATE",
      "date": "2026-10-12"
    }
  ],
  "todayApplyBasis": false,
  "profileUpdatedAt": "2026-10-21T14:30:00+09:00",
  "latestNoticeDate": null
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `noticeDate` | `DB` | 판정에 사용한 공고 버전의 공고일. 원문에서 못 찾았으면 `null`(-251) |
| `correctionApplied` | `DB/BE` | 정정 반영 여부 |
| `baseDates` | `AI/판정 기록` | 판정에 실제 사용한 기준일 |
| `todayApplyBasis` | `판정 기록/BE` | 오늘 신청 기준 여부 |
| `profileUpdatedAt` | `DB` | 프로필 마지막 수정(`member.profile_updated_at`). 모르면 `null` |
| `latestNoticeDate` | `DB/BE` | 이전 결과 표시 시 최신 공고일 |

### `rankGroups[]`

```json
{
  "rank": 1,
  "result": "ELIGIBLE",
  "isBest": true
}
```

| 필드 | 담당 |
| --- | --- |
| `rank` | `AI/판정 결과` |
| `result` | `AI/판정 결과` |
| `isBest` | `AI/판정 결과 또는 BE 조합` |

### `conditions[]`

```json
{
  "conditionId": "R-income",
  "scope": {
    "kind": "COMMON",
    "rank": null
  },
  "itemCode": "INCOME",
  "subjectLabel": "신청자",
  "sourceLabel": "해당 세대의 월평균소득이 전년도 도시근로자 가구원수별 월평균소득의 100% 이하",
  "target": "HOUSEHOLD",
  "result": "MET",
  "reasonCode": null,
  "comparison": {
    "field": "monthly_income",
    "aggregate": "sum",
    "threshold": {
      "op": "<=",
      "value": 3482964,
      "unit": "KRW/month",
      "ref": {
        "lookupTableId": "LT-M08-income100",
        "axes": {"householdSize": 1},
        "sourceLabel": "소득기준(도시근로자 가구원수별 월평균소득 100%)"
      }
    },
    "userValue": 2800000,
    "baseDate": {
      "kind": "NOTICE_DATE",
      "date": "2026-10-12"
    }
  },
  "parts": [],
  "causeMembers": [],
  "missingFields": [],
  "tags": ["INPUT_BASED"],
  "linkAction": {
    "type": "VIEW_EVIDENCE",
    "questionIds": []
  },
  "checkGuide": null,
  "evidenceCount": 1,
  "checked": null
}
```

#### 필드 담당

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `conditionId` | `AI/DB` | 조건 식별자 |
| `scope` | `AI` | 공통 조건 / 순위 조건. 판정 응답의 순위 외 범위(`TIER`·`OTHER`)는 아직 칸이 없어 `COMMON`으로 준다(-251) |
| `itemCode` | `AI` | 조건 대상 항목 코드. 아래 목록. 판정 응답에 `topic_code`가 생기기 전(-284 이전)에 저장된 판정 기록이면 `null` |
| `subjectLabel` | `추출 DB` | 규칙의 원문 대상(예: "2순위 신청자"). `itemCode`가 `OTHER_…`면 "기타" + 이 값으로 표시. 직접 확인 줄(`reasonCode` `DIRECT_CHECK`)은 `itemCode`와 상관없이 이 값을 그대로 줄 이름으로 쓴다(-661) |
| `sourceLabel` | `추출 DB` | 원문 조건 표기 그대로 |
| `target` | `AI` | 본인/세대/부모 등 |
| `result` | `AI` | 실제 조건 판정. 규칙 효과를 반영한 **요건 통과 여부**다(아래 "조건 `result`") |
| `reasonCode` | `AI` | FE가 사유 문구 틀을 선택하는 코드 |
| `comparison` | `AI·BE` | FE가 기준/내 값/사유를 만드는 비교 재료 |
| `parts` | `AI·BE` | 복합 규칙의 개별 비교 |
| `causeMembers` | `AI·BE` | 판정 결과의 원인이 된 세대원 |
| `missingFields` | `AI·BE` | 빠진 사용자 정보 |
| `tags` | `AI` | 판정 특성 코드 |
| `linkAction` | `BE` | INPUT / VIEW_EVIDENCE / NONE. `NEEDS_INPUT`과 모름 답 때문의 `NEEDS_REVIEW`(`USER_UNKNOWN`)면 `INPUT`(질문 id는 -309 전까지 빈 목록), 그 밖은 `VIEW_EVIDENCE`(-251) |
| `checkGuide` | `DB + BE` | 저장된 질문 도움말 원문 |
| `evidenceCount` | `DB/BE` | 연결된 근거 수 |
| `checked` | `DB/BE` | 직접 확인 줄(`reasonCode` `DIRECT_CHECK`)이면 회원이 「해당 없음」으로 체크했는지(A31·A32로 바꾼다, -665). 그 밖의 줄은 `null`. 체크해도 `result`·경로 결과는 바뀌지 않는다. 확인 전·확인 중·확인 완료와 개수는 FE가 센다 |

### `itemCode` 목록

추출 229에서 정한 고정 목록이다. 순위는 코드에 붙이지 않는다.

```text
HOUSING · HOUSING_PARENT · MARITAL · AGE · STUDENT · JOB_SEEKER · FOREIGNER · RESIDENCE
INCOME · ASSET · CAR · WELFARE_BASIC · WELFARE_SINGLE_PARENT · WELFARE_NEAR_POVERTY
DISABLED · CHILDREN · CONTRACT_HISTORY · SUBSCRIPTION
```

| 코드 | FE 표시 |
| --- | --- |
| 위 목록 | 항목 표기로 매핑 (예: `INCOME` → 소득) |
| `INCOME_ASSET` | 소득·자산을 한 규칙으로 묶은 조건(예: 제주 2순위). "소득·자산"으로 표시하고, 비교별 내용은 `parts[]`로 보여 준다 |
| `POINTS_…` | 가점 항목 (A4) |
| `OTHER_…` | "기타" + `subjectLabel`. 직접 확인 줄은 「기타」 없이 `subjectLabel`만(-661) |

별도 칸(`topic_code`)을 두기로 했다(-352, 결정 기록). 판정 응답 `Condition.topic_code`가 들어오기 전까지는 규칙 `natural_key`의 마지막 조각이 이 코드다.

> **`INCOME_ASSET` 결정 필요**: 지금 추출은 소득·자산·자동차를 묶은 규칙을 `INCOME`으로 낸다. `INCOME_ASSET`을 쓰려면 추출 지시를 고치거나, 명세에서 뺀다(결정 기록).

### `causeMembers[]`

```json
[
  {
    "memberId": "member-1",
    "relation": "SPOUSE"
  }
]
```

Python 판정 응답에는 `member_id`만 온다. Java가 판정 요청 때 세대원마다 `member_id`와 `relation`을 보내므로, BE가 그 값으로 되돌려 `relation`을 붙인다(-352 확인. A3 조립은 `ConditionAssembler`가 판정 기록의 요청으로 같은 표를 만든다). 요청 표에 없는 id면 `relation: "HOUSEHOLD_MEMBER"`다.

관계 코드(판정 계약):

```text
SELF · SPOUSE · PARENT · STEP_PARENT · CHILD · HOUSEHOLD_MEMBER · OTHER
```

### `missingFields[]`

```json
[
  {
    "field": "monthly_income",
    "relation": "PARENT"
  }
]
```

FE:

```text
부모 소득을 입력하면 확인할 수 있어요.
```

Python 판정 응답의 `missing_fields`는 세대원 칸이면 `M1.monthly_income`(세대원 id + 칸 이름), 본인 칸이면 칸 이름만 온다. BE가 이를 `{field, relation}`으로 나눠 내려준다. 본인 칸이면 `relation: null`이다.

나누는 규칙(-352): 값에 `.`이 있고 앞부분이 판정 요청의 세대원 `member_id`면 `{field: 뒷부분, relation: 그 세대원의 relation}`, 아니면 `{field: 값 전체, relation: null}`이다.

#### 책임

| 부분 | 담당 |
| --- | --- |
| 어떤 필드가 부족한지 | `AI` |
| 해당 필드가 어느 세대원 것인지 | `AI·BE` (`member_id` → `relation`은 BE) |
| `monthly_income → 소득` 표시명 | `FE` |
| 최종 문장 생성 | `FE` |

> **미정**
>
> `field` 이름은 U1 사용자 사실 칸 정의가 확정되어야 FE 매핑표를 만들 수 있다.

### `checkGuide`

```json
{
  "text": "자동차등록증이나 자동차 보험 가입 내역에서 확인할 수 있어요",
  "url": null
}
```

이 문장은 BE가 조립하는 화면 문장이 아니라 **저장된 질문 도움말**이다.

> **v1은 항상 `null` (-352)**
>
> 질문 도움말 원문을 저장하는 곳이 지금 DB·추출 스키마에 없다. 출처는 추가 질문 API(S15P31A303-309)에서 질문 목록을 정할 때 함께 정한다. FE는 `null`이면 확인 방법 안내를 보이지 않는다.

### `postApplyConditions[]`

```json
{
  "conditionId": "R-keep-homeless",
  "itemCode": "HOUSING",
  "sourceLabel": "계약할 때까지 무주택을 유지해야 합니다",
  "evidenceCount": 1
}
```

| 필드 | 담당 |
| --- | --- |
| `conditionId` | `AI/DB` |
| `itemCode` | `AI/DB` |
| `sourceLabel` | `추출 DB` |
| `evidenceCount` | `DB/BE` |

`sourceLabel`은 원문이므로 그대로 표시한다.

### A3 추가 검토·확인

| 확인 사항 | 담당 | 상태 |
| --- | --- | --- |
| A안(신청 구분별) / B안(공고 전체) 조회 단위 | `BE + FE` | A안 (-352) |
| `itemCode`를 rule의 별도 칸(`topic_code`)으로 둘지 (목록은 229에서 확정) | `BE + AI` | 둔다. 판정 응답 `Condition.topic_code`로 받음 (결정 기록) |
| `comparison.field` 사실 칸 이름 | `AI·BE` | U1 확인 후 반영 |
| 기준표에 기준 종류·% 칸 추가 | `BE + AI` | 1차에 두지 않음, 원문 이름 정리만 (결정 기록) |
| `topic_code` 칸이 생기면 판정 응답 Condition에도 실음 (판정 담당 확인) | `AI(판정)` | 칸이 생긴 뒤 |
| 세대원 `member_id` → `relation` 변환 | `BE` | 가능 (-352) |
| `checkGuide` 원문 출처 | `BE` | v1 `null`, -309에서 정함 (-352) |

---

## A4 순위 · 가점

### Endpoint

```text
GET /me/assessments/{assessmentId}/ranking
```

### 역할

저장된 판정에서 예상 순위와 가점 결과를 읽는다. Python 재호출 없음.

### Response

```json
{
  "assessmentId": "1024:track-youth",
  "rank": {},
  "points": {}
}
```

### `rank`

```json
{
  "state": "RANKED",
  "value": 1,
  "basisConditions": [
    {
      "conditionId": "R-region-rank1",
      "itemCode": "RESIDENCE",
      "sourceLabel": "경기도에 거주하거나 경기도 소재 직장에 다니는 사람"
    }
  ],
  "pendingHigherRanks": [],
  "evidenceCount": 1
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `state` | `AI` | 순위 상태 |
| `value` | `AI` | 예상 순위 |
| `basisConditions` | `AI/판정 기록 + BE` | 현재 순위를 결정한 조건 목록 |
| `pendingHigherRanks` | `AI·BE` | 정보 부족으로 아직 확인 못 한 더 높은 순위 `[{rank, missingFields[{field, relation}]}]`. BE가 판정 응답 `scope_units`(NEEDS_INPUT인 RANK 묶음 중 지금 순위보다 높은 것, 순위 미정이면 전부)와 `fields_to_ask`(purpose `RANK`, 같은 순위 칸)로 만든다(-356) |
| `evidenceCount` | `DB/BE` | 순위 근거 수 |

#### `basisConditions`

이전:

```json
{
  "basisText": "경기도에 살고 있어서 1순위예요"
}
```

v0.2:

```json
{
  "basisConditions": [
    {
      "conditionId": "R-region-rank1",
      "itemCode": "RESIDENCE",
      "sourceLabel": "경기도에 거주하거나 경기도 소재 직장에 다니는 사람"
    }
  ]
}
```

FE:

```text
예상 1순위 · 거주 지역
```

### `points`

```json
{
  "knownTotal": 5,
  "maxTotal": 9,
  "undeterminedCount": 1,
  "items": []
}
```

| 필드 | 담당 |
| --- | --- |
| `knownTotal` | `AI/판정 결과` |
| `maxTotal` | `추출 DB/판정 결과` |
| `undeterminedCount` | `AI/판정 결과` |
| `items[]` | 혼합 |

### `points.items[]`

```json
{
  "itemId": "P-subscription",
  "itemCode": "POINTS_SUBSCRIPTION",
  "title": "청약통장 납입 횟수",
  "state": "UNDETERMINED",
  "points": null,
  "maxPoints": 3,
  "reasonCode": "FIELD_MISSING",
  "missingFields": [
    {
      "field": "subscription_payment_count",
      "relation": null
    }
  ],
  "proofDocumentNames": [
    "청약통장 순위(가입) 확인서"
  ],
  "linkAction": {
    "type": "INPUT",
    "questionIds": ["q-subscription-count"]
  },
  "evidenceCount": 1
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `itemId` | `AI/DB` | 가점 항목 ID |
| `itemCode` | `AI` | 가점 항목 코드(`points_item`, `POINTS_…`). 229부터 가점·감점 규칙에 필수 |
| `title` | `추출 DB` | 배점표 원문 항목 이름. 지금은 "⑤ 납입횟수 가"처럼 단계 글자까지 붙어 있고, 230에서 항목 이름으로 정리 예정 |
| `state` | `AI` | SCORED / NOT_MET / UNDETERMINED |
| `points` | `AI` | 판정 점수 |
| `maxPoints` | `AI` | 항목 최대점. 같은 항목의 구간별 규칙 점수 중 가장 큰 값이고, 감점 항목은 0이다 |
| `reasonCode` | `AI` | FE 사유 문구 틀 선택 |
| `missingFields` | `AI·BE` | 점수 계산에 부족한 정보 |
| `proofDocumentNames` | `DB/추출` | 증빙 서류 이름 |
| `linkAction` | `BE` | 입력 또는 근거 보기 |
| `evidenceCount` | `DB/BE` | 근거 수 |
| `tiers` | `DB/BE` | 점수 구간 `{label, points}`(-464). 라벨은 규칙 원문이고 감점은 `points`가 음수다. 구간을 못 읽으면 빈 목록 |
| `exclusiveGroup` | `DB` | 하나만 인정하는 항목 묶음 이름(-464). 없으면 `null` |

FE:

```text
납입 횟수를 입력하면 점수를 알 수 있어요.
```

### A4 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| 판정 엔진의 가점 계산과 BE 옮기기 | `AI(판정)·BE` — -275에서 구현(아래 「BE 구현(-275)」) |
| 가점 데이터 개발 서버 적재 (`points_item`은 229부터 채워짐) | `AI(추출)` 230 |
| `pendingHigherRanks` 생성 | `BE` — -356에서 구현 |
| 사실 칸 이름/표기 | `AI·BE / U1 확인 후 반영` |

### BE 구현(-275)

- `points`: 판정 기록 그 신청 구분의 엔진 `points`가 없거나 `applicable: false`면 `null`. 엔진은 선정 방식이 없거나 신청 구분이 지원 불가면 비우고, 선정 방식 `steps`에 `POINTS`가 없으면 `applicable: false`다
- `knownTotal`: 엔진 `total_known`(점수가 정해진 항목 합, 감점 포함). 엔진이 합계를 내지 않으면(선정 방식에 가점 집계 조건·효과 결합이 있음) `0`이고 `undeterminedCount`와 별개로 미확정이다. 원문이 "중복 대상은 하나만 인정"인 항목들은 각자 점수가 보이고 합계에는 가장 높은 점수 하나만 들어가므로, `items[]`의 점수 합과 다를 수 있다
- `maxTotal`: 공고 선정 방식에 총점(`points_max`)이 있을 때만. 항목 만점 합으로 만들지 않는다
- `undeterminedCount`: `state`가 `UNDETERMINED`인 항목 수
- `items[]`: 엔진 항목 순서(항목 첫 규칙의 공고 기재 순서). 같은 배점 항목의 구간별 규칙(청약 24·12·6회 → 3·2·1점)은 한 항목이다
  - `itemId` = `itemCode` = 규칙 `points_item`. 한 신청 구분에서 항목 코드는 하나다. 순위가 붙은 항목(예: 2순위·3순위 소득 기준)은 가점 기준 순위(신청서에서 고른 순위 → 예상 순위)의 규칙만 남는다. A7 `POINTS_ITEM`의 `subjectId`도 이 값이다
  - `title`: 규칙 `points_item_label`(배점표 원문). 지금은 「⑤ 청약저축… 24회 이상 3점」처럼 첫 구간 문구다
  - `points`: `SCORED`일 때만(감점은 음수), 그 밖 `null`. `maxPoints`: 구간별 규칙 점수 중 최댓값, 감점 항목은 `0`
  - `reasonCode`: `UNDETERMINED`일 때 대표 사유(A3과 같은 코드). 순위가 정해지지 않아 순위별 항목을 계산하지 못하면 `FIELD_MISSING` + `missingFields: [{field: "rank"}]`
  - `missingFields`: A3과 같은 `{field, relation}`. 부모 두 명의 같은 칸은 하나로 낸다
  - `proofDocumentNames`: 서류 요건 `supports_rule_ids`가 항목 규칙을 가리키는 서류의 공고 원문 이름(서류 요건 `source_label`, 예: 「청약통장 순위(가입) 확인서」). 판정 기록 당시 공고 버전·차수 기준
  - `linkAction`: 빠진 칸이나 모름 칸이 있으면 `INPUT`(질문 id는 -309 전까지 빈 목록), 그 밖 `VIEW_EVIDENCE`
  - `evidenceCount`: 항목 규칙들의 근거 조항 수(중복 제외)
  - `tiers`·`exclusiveGroup`(-464): 판정 기록의 그 항목 `rule_ids` 순서대로 `assessment_rule`의 `subject_label`·효과 점수·`points_exclusive_group`을 읽는다. 점수 계산과 판정 엔진은 그대로다. 화면 이름은 FE가 `itemCode`로 붙인다
- 가점 칸은 A1·A2 물을 칸에도 purpose `POINTS`로 자격·순위 칸 뒤에 붙는다. 자격·순위 칸에 이미 있는 칸은 다시 넣지 않는다

---

## A5 선정 방식

### Endpoint

```text
GET /notices/{noticeId}/selection-methods
```

### 역할

사용자와 무관한 공고 자체의 선정 방식. 로그인 필요(앱 진입 자체가 로그인을 요구한다).

A5 호출 시 Python 판정은 실행하지 않는다. 이미 추출되어 DB에 저장된 `selection_method`를 조회한다.

### Response

```json
{
  "noticeId": "notice-example",
  "noticeDate": "2026-10-12",
  "tracks": []
}
```

### `tracks[]`

```json
{
  "trackId": "track-youth",
  "stepCodes": [
    "RANK",
    "POINTS",
    "LOTTERY"
  ],
  "rankLevels": [
    {
      "rank": 1,
      "labels": [
        "경기도에 사는 사람",
        "경기도 소재 직장에 다니는 사람"
      ]
    }
  ],
  "tieBreakerSourceText": "동일 순위 내 경쟁 시 배점 합계 다득점자 순, 동점자는 추첨",
  "priorityRatio": null,
  "shortfallTransferTrackId": null,
  "waitlistValidity": {
    "value": 6,
    "unit": "MONTHS",
    "startEvent": "WINNER_ANNOUNCE"
  },
  "evidenceCount": 1
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `trackId` | `DB` | A1의 신청 구분과 동일 |
| `stepCodes` | `추출 DB / AI` | 선정 단계 코드 순서. 고정 목록 `ELIGIBILITY`·`PRIORITY`·`RANK`·`POINTS`·`LOTTERY`·`APPLY_ORDER`·`UNTIL_QUOTA`·`OTHER`(-352). 목록에 없는 단계는 `OTHER` → FE는 "기타 단계"로 표시 |
| `rankLevels[].rank` | `추출 DB` | 순위 |
| `rankLevels[].labels` | `추출 DB` | 그 순위를 주는 규칙(`ASSIGN_RANK`)의 원문 표기. 한 순위에 규칙이 여럿일 수 있어 순위별로 묶는다(예: 제주 1순위 = 수급자 + 차상위) |
| `tieBreakerSourceText` | `추출 DB` | 동점 처리 원문 그대로 |
| `priorityRatio` | `추출 DB` | 우선공급 비율 |
| `shortfallTransferTrackId` | `DB + BE` | 미달 물량 전환 대상의 `trackId`. 추출이 ID를 채우기 전까지 `null`. 방식은 A1·A2 `autoTransferTrackId`와 같다(-352) |
| `waitlistValidity.value` | `추출 DB` | 유효기간 값. `noLimit`이면 `null` |
| `waitlistValidity.unit` | `추출 DB` | `DAYS` / `WEEKS` / `MONTHS` / `YEARS`. `noLimit`이면 `null` |
| `waitlistValidity.startEvent` | `추출 DB` | 기간 시작 시점. 일정 이벤트 코드와 같다(예: `WINNER_ANNOUNCE` 당첨·예비입주자 발표). `noLimit`이면 `null` |
| `waitlistValidity.noLimit` | `추출 DB` | 공고가 예비자 유효기간을 따로 두지 않음(「유효기간은 영구」 등, -497). `true`면 FE는 「유효기간 없음」으로 보인다. `waitlistValidity`가 `null`이면 공고에 유효기간 말이 없다는 뜻이다 |
| `evidenceCount` | `DB/BE` | 선정 방식 근거 수 |

### FE 문장 생성 예

서버:

```json
{
  "stepCodes": ["RANK", "POINTS", "LOTTERY"],
  "priorityRatio": 30,
  "waitlistValidity": {
    "value": 6,
    "unit": "MONTHS",
    "startEvent": "WINNER_ANNOUNCE"
  }
}
```

FE:

```text
신청 자격 확인
→ 순위별 선정
→ 같은 순위 안에서 가점 순
→ 가점이 같으면 추첨

우선공급으로 30%를 먼저 선정해요.

예비입주자 순번은 당첨자 발표일부터 6개월 동안 유효해요.
```

#### `tieBreakerSourceText`

이 필드는 FE가 조합하는 문장이 아니라 공고에서 추출한 원문이므로 그대로 사용한다.

### A5 추가 확인

| 확인 사항 | 담당 | 상태 |
| --- | --- | --- |
| 선정 단계 코드 목록을 고정 관리할지 (`selection_method` 추출은 230 범위) | `BE + AI` | 고정, 8개 (결정 기록) |
| `shortfall_transfer_track_id`를 `shortfallTransferTrackId`로 연결 | `BE + AI` | 추출 코드가 ID를 채우고(AI 304, 데이터는 337 재적재 뒤) BE가 `trackId`로 바꿈. 그전 `null` (결정 기록) |
| `stepCodes`가 원문 순서인지 | `AI(추출)` | 확인 필요 (결정 기록) |

### BE 구현(-357)

- `tracks[]`: 현재 공고 버전·현재 규칙 차수의 추출 `selection_method`(차수 보조 객체, 신청 구분당 1행)를 추출 순서대로. 공개한 분석 결과가 없으면 `[]`. 없는 공고는 `404 NOTICE_NOT_FOUND`
- `stepCodes`: 추출 `steps` 순서 그대로. 고정 8개 밖 값이 오면 `OTHER`
- `rankLevels`: 같은 신청 구분의 규칙 중 `effect.kind = ASSIGN_RANK`를 `effect.value`(순위)로 묶어 순위 오름차순. `labels`는 규칙 `source_label`을 공고 기재 순서(`source_order`)로. 규칙의 조건식은 읽지 않는다
- `priorityRatio`: 추출 `priority_ratio`(% 숫자) 그대로
- `shortfallTransferTrackId`: 추출 `shortfall_transfer_track_id`(`AT-…` = `trackId`)가 같은 공고 버전·차수의 신청 구분이면 그대로, 아니면 `null`. 추출이 채우기 전(337 재적재 전) 데이터는 모두 `null`
- `evidenceCount`: `selection_method.evidence_clause_ids` 수
- `noticeDate`: 원문에서 공고일을 못 찾으면 `null`(A14·A17과 같음)

---

## A6 내 신청 구분 지정

### Endpoint

```text
PUT /me/notices/{noticeId}/my-track
```

### Request

```json
{
  "trackId": "track-youth"
}
```

### Response

```json
{
  "trackId": "track-youth",
  "isMyTrack": true
}
```

| 작업 | 담당 |
| --- | --- |
| 요청 신청 구분이 공고에 존재하는지 확인 | `BE/DB` |
| 사용자 선택 저장 | `BE/DB` |
| `isMyTrack` 반환 | `BE` |
| `NO_MATCH` 신청 구분 선택 전 경고 | `FE` |

Python 호출 없음.

### 확인과 오류 (-358)

공고의 현재 버전·그 버전의 지금 규칙 차수에 있는 신청 구분만 저장한다.

| HTTP | code | 언제 |
| --- | --- | --- |
| `400` | `VALIDATION_FAILED` | `trackId` 없음·모양 오류 |
| `401` | `UNAUTHORIZED` | 로그인 필요. 토큰은 맞지만 회원이 없을 때도 같다 |
| `404` | `NOTICE_NOT_FOUND` | 없는 공고. 공고의 어느 버전에도 없는 `trackId`도 같은 코드이고 메시지만 "공고에 없는 신청 구분입니다."다(Reference · 오류 코드를 늘리지 않음) |
| `409` | `TRACK_NOT_AVAILABLE` | 이전 버전에는 있었지만 지금 버전에 없는 신청 구분(정정으로 없어짐) |

저장할 때 신청 구분과 그 기준 공고 버전·규칙 차수만 바꾸고, 같은 행의 공고 한정 답 등은 그대로 둔다.

### 동시 수정 (-352)

`If-Match`/ETag를 쓰지 않는다. 본인 한 사람이 값 하나를 덮어쓰는 것이라 마지막 저장을 따른다. 저장 위치는 공고별 응답(`notice_specific_response`, 회원·공고당 한 행)의 신청 구분 칸이다. 내 신청 구분을 바꾸면 판정 요청 본문이 바뀌므로 다음 A1은 `404 ASSESSMENT_NOT_FOUND`가 되고 A2로 다시 판정한다.

---

> **근거 · 원문** · 판정 근거, 공고 근거, 첨부 파일과 원문 접근을 다룬다.

## A7 내 판정 근거

### Endpoint

```text
GET /me/assessments/{assessmentId}/evidences
    ?subjectType={type}
    &subjectId={id}
```

### 대상

| `subjectType` | `subjectId` |
| --- | --- |
| `CONDITION` | A3 `conditionId` |
| `POST_APPLY_CONDITION` | A3 `postApplyConditions[].conditionId` |
| `RANK` | 생략 |
| `POINTS_ITEM` | A4 `itemId` |

### 조회 개념

```text
assessmentId
   ↓
판정 기록
   ↓
판정에 사용된 evidence_clause_ids
   ↓
source_evidence
   ↓
원문 위치 / 파일 정보
```

Python 재호출 없음.

근거는 **판정 기록의 공고 버전**(`notice_version_id`)에서 찾는다(-352). `freshness: PREVIOUS` 판정이어도 그 판정에 실제 쓴 버전의 원문을 보여 준다. 이때 기록의 공고 버전이 현재 버전이 아니면 `isPreviousNotice: true`다.

---

## A8 공고 근거

### Endpoint

```text
GET /notices/{noticeId}/evidences
    ?subjectType={type}
    &subjectId={id}
```

### 대상

| `subjectType` | `subjectId` |
| --- | --- |
| `TRACK` | `trackId` |
| `SELECTION_METHOD` | `trackId` |
| `RENT_CONDITION` | A17 `rentConditionId`(-301 추가. A17 「공고문 근거」) |
| `CONVERSION_RULE` | A18 `directions[].conversionRuleId`(-381) |
| `DUPLICATE_RESTRICTION` | B14 `restrictionId`. `noticeId`는 B14 `sourceNoticeId`(-377) |
| `DOCUMENT_REQUIREMENT` | B20 `documents[].requirementId`(-334). 근거는 서류표의 `evidence_link`다 |

A7과 차이:

```text
A7
= 사용자 판정에서 실제 사용한 근거
= assessmentId 기준

A8
= 공고 자체의 신청 구분/선정 방식 근거
= noticeId + trackId 기준
```

따라서 판정 기록이 없어 `assessmentId = null`인 신청 구분도 A8 근거는 열 수 있다.

A8은 **항상 현재 공고 버전**으로 찾는다(-352). 공고 데이터라서 사용자 판정 시점과 묶지 않는다. 이전 판정 시점의 근거는 A7이 준다. 그래서 A8의 `isPreviousNotice`는 항상 `false`다.

---

## A7 / A8 공통 Response

```json
{
  "noticeDate": "2026-10-12",
  "isPreviousNotice": false,
  "items": []
}
```

### `items[]`

```json
{
  "evidenceId": "ev-a",
  "role": "BODY",
  "document": {
    "fileId": "file-notice",
    "categoryLabel": "공고문(PDF)",
    "fileName": "경기행복주택_공고문.pdf",
    "kind": "NOTICE",
    "format": "PDF"
  },
  "pageLabel": "8",
  "sectionLabel": "공급 대상",
  "quote": "세대주를 포함한 세대원 전원이...",
  "location": {
    "precision": "COORDS",
    "pageIndex": 7,
    "highlights": [
      [0.08, 0.31, 0.91, 0.36]
    ]
  },
  "openAction": "PDF_VIEWER"
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `noticeDate` | `DB` | 근거가 속한 공고 버전의 공고일 |
| `isPreviousNotice` | `BE` | 근거의 공고 버전이 현재 버전이 아니면 `true`. A8은 항상 `false` |
| `evidenceId` | `DB` | 근거 ID |
| `role` | `DB` | BODY / ANNEX / FOOTNOTE |
| `document` | `DB + BE` | 파일 메타데이터. `kind`·`format` 값은 아래 참고 |
| `pageLabel` | `DB + BE` | 인쇄 쪽 번호(`printed_page`). 없으면 `pageIndex + 1`. 2-up PDF는 "22-23"처럼 문자열일 수 있다. 쪽이 없는 근거(엑셀 행 등)는 `null` (-352 확정) |
| `sectionLabel` | `DB + BE` | 원문 섹션 |
| `quote` | `DB` | 원문 인용 그대로 |
| `location` | `DB/추출` | 뷰어 위치 |
| `openAction` | `BE` | 파일 형식에 따른 열기 방식. 값은 A10 참고 |

### `document.kind` · `document.format`

추출·수집 쪽 코드를 그대로 쓴다. 원본은 **공고 규칙 추출 결과 데이터 스키마(ver 1.5)**의 `document_kind`와 AI 코드 `DocumentKind`·`FileFormat`이다(11/02 맞춤).

| `kind` | 문서 종류 |
| --- | --- |
| `NOTICE` | 공고문 |
| `APPENDIX` | 별표 |
| `QNA` | Q&A |
| `CHANGE_NOTE` | 변경사항·정정 안내 |
| `HOUSE_LIST` | 주택목록 |
| `FORM` | 양식 |
| `OTHER` | 기타 |

`format`: `PDF` · `HWP` · `HWPX` · `XLS` · `XLSX` · `ZIP` · `OTHER` (파일 내용으로 판정한 실제 형식)

`categoryLabel`은 기관이 첨부에 붙인 분류 라벨 원문이다(예: LH "공고문(PDF)", DB `notice_document.payload_json`의 `category_label`). 기관이 라벨을 주지 않으면 `null`이다. 화면에 보이는 문서 이름(공고문·별표 등)은 FE가 `kind`로 만든다. `fileName`은 원문 파일명(`source_label`)이다.

`role`의 `ANNEX`는 근거 조항이 본문·별표·각주 중 어디에 있는지를 뜻하는 다른 값이다. 문서 종류인 `kind`는 `ANNEX`가 아니라 `APPENDIX`를 쓴다.

### `location`

#### PDF 좌표

```json
{
  "precision": "COORDS",
  "pageIndex": 7,
  "highlights": [
    [0.08, 0.31, 0.91, 0.36]
  ]
}
```

지금은 조항당 상자 하나다. 줄 단위 형광펜은 추후 작업이다.

#### 표 행

```json
{
  "precision": "TABLE_ROW",
  "pageIndex": 3,
  "table": {
    "tableIndex": 1,
    "rowIndex": 2,
    "box": [0.07, 0.22, 0.93, 0.48],
    "boxSource": "TABLE"
  }
}
```

`box`는 행 상자이고, 행 좌표를 못 맞춘 행은 표 상자가 들어간다. `boxSource`가 `WORDS`면 행 상자, `TABLE`이면 표 전체 상자 + "N행" 안내로 표시한다. `pageIndex`는 표가 시작한 쪽이 아니라 그 행이 있는 쪽이다.

#### PDF 쪽만

```json
{
  "precision": "PAGE",
  "pageIndex": 8
}
```

#### Excel

```json
{
  "precision": "SHEET_ROW",
  "sheet": {
    "sheetName": "공급단지",
    "rowIndex": 14,
    "rowText": "단지: 화성동탄2 A4; 주소: 화성시 동탄 A4블록; 전용면적: 36.9㎡"
  }
}
```

`rowText`는 "머리글: 값"을 잇는 한 줄이다. FE가 나눠 카드로 보여 준다.

> **추출 담당 확인(10/30)**
>
> 추출 데이터의 `table_index`·`row_index`는 1부터, `page_index`는 0부터 센다. 좌표(`bbox`)는 쪽 왼쪽 위 기준 0~1 비율이다.
>
> 엑셀 행 근거는 `sheet_name` + `row_index`이고, 엑셀 파싱 코드가 아직 없어 실제 데이터는 이후에 나온다.
>
> 근거는 조항 하나가 하나다. 조항은 문단, ①②③ 항목, 표 한 행, 첨부 표 한 행 중 하나이고, 딸린 ※ 줄은 앞 항목에 붙는다.

### BE 구현(-301)

- 근거 조항은 `source_evidence`, 문서는 `notice_document`. 같은 조항은 한 번만
- `items` 거르기와 순서(-464): 문서가 처음 나온 순서, 쪽 순서로 놓는다. 다른 근거가 남을 때 제목뿐인 조항을 빼고, 쪽이 넘어가며 갈린 같은 표 행은 내용이 많은 행만 남기며, 다른 근거에 통째로 들어 있는 조항을 뺀다(엑셀 행 제외). 같은 표의 표 전체와 행이 함께 걸리면 표마다 하나로 고른다(-694): 표+일부 행이면 그 행만, 표+모든 행이면 표만, 모든 행만이면 표 하나. 저장된 근거는 그대로이고 `items`가 비는 일은 없다
- 각 응답의 `evidenceCount`는 저장된 근거 수이고 근거 유무 표시에만 쓴다. 시트에 보이는 개수는 `items` 수라 다를 수 있다(-464)
- A7: 판정 기록의 그 신청 구분에서 `CONDITION`·`POST_APPLY_CONDITION` → 조건(`rule_id` = `conditionId`, 계약·입주 단계면 `POST_APPLY_CONDITION`만)의 `evidence_clause_ids`, `RANK` → 순위의 `evidence_clause_ids`, `POINTS_ITEM` → 가점 항목(-275부터 `item_code` = A4 `itemId`)의 `evidence_clause_ids`. 근거는 기록의 공고 버전 조항이고, 그 버전이 지금 버전이 아니면 `isPreviousNotice: true`
- A8: `TRACK` → `evidence_link`(`apply_track`), `SELECTION_METHOD` → 선정 방식 `evidence_clause_ids`, `RENT_CONDITION` → `evidence_link`(`rent_condition`). 그 대상이 지금 버전에 없으면 `404 SUBJECT_NOT_FOUND`
- 대상 종류가 없거나 모르는 값, 필요한 `subjectId`가 없으면 `400 INVALID_SUBJECT`
- `role`: 추출 조항에 칸이 없어 문서 종류가 `APPENDIX`면 `ANNEX`, 그 밖은 `BODY`. `FOOTNOTE`는 구별할 데이터가 없어 쓰지 않는다
- `pageLabel`: `printed_page`, 없으면 `page_index + 1`, 쪽이 없으면(엑셀 행) `null`
- `sectionLabel`: 조항 `section_path`의 마지막 항목
- `location`: `PDF_BLOCK`에 좌표가 있으면 `COORDS`(`highlights: [bbox]`), 없으면 `PAGE`. `PDF_TABLE_ROW` → `TABLE_ROW`(`box` = 조항 `bbox`, `boxSource` = `row_coord_source`). `SHEET_ROW` → `SHEET_ROW`(`rowText` = 조항 원문). 해당하지 않는 칸은 `null`

---

## A9 파일 열기

### Endpoint

```text
GET /files/{fileId}/access
```

기존 NTC-API-07을 그대로 사용한다.

A7/A8의 아래 값을 이용한다.

```json
{
  "document": {
    "fileId": "file-notice"
  }
}
```

필요한 정보:

- 열기/다운로드 URL
- URL 만료 시각
- 열 수 있는지 여부
- 기관 원문 대체 링크

A10에서 `openAction`이 `PDF_VIEWER`·`DOWNLOAD`인 파일만 A9를 부른다. `EXTERNAL_LINK`는 A10의 `sourceUrl`을 바로 연다.

응답 JSON(-301에서 정함. 노션에는 아직 「검토 필요」):

```json
{
  "fileId": "DOC-b40127b8ea0f0d07",
  "openAction": "PDF_VIEWER",
  "available": true,
  "url": "https://oinkoink-dev-notice-files.s3.ap-northeast-2.amazonaws.com/raw/...?X-Amz-Expires=300&...",
  "expiresAt": "2026-11-03T10:05:00+09:00",
  "unavailableReason": null,
  "sourceUrl": "https://apply.lh.or.kr/..."
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `openAction` | `BE` | A10과 같은 규칙 |
| `available` | `BE` | 서명 주소로 열 수 있으면 `true` |
| `url`·`expiresAt` | `BE` | S3 GET 서명 주소와 만료 시각(KST, 5분. -157 S3 확인과 같은 300초). 열 수 없으면 `null` |
| `unavailableReason` | `BE` | `NOT_COLLECTED`(파일을 받지 않음)·`SIGNING_UNAVAILABLE`(서명 설정·키 없음). 열 수 있으면 `null` |
| `sourceUrl` | `DB` | 기관 원문 주소. `available: false`면 FE가 이 주소를 연다 |

### BE 구현(-301)

- `fileId`는 문서 id(`DOC-{내용 해시 앞 16자}`). 같은 파일이 여러 공고 버전에 있으면 같은 id라 가장 최근 문서 행으로 서명한다. 없는 id는 `404 FILE_NOT_FOUND`
- 서명은 backend 키(`raw/`·`converted/` 읽기만)로 계산만 하고 S3를 부르지 않는다. 버킷 설정(`S3_BUCKET`)이 없으면 `SIGNING_UNAVAILABLE`
- HWP·HWPX를 바꾼 보기용 PDF(`notice_document.payload_json.converted_s3_key`, -523)가 있으면 문서 id는 그 PDF(`PDF_VIEWER`)에 서명한다. `<문서 id>-original`은 원본(`s3_key`, `DOWNLOAD`)에 서명한다. 보기용 PDF가 없는 문서의 `-original`은 `404 FILE_NOT_FOUND`
- 열람 암호 PDF는 문서 행에 표시가 없어 아직 구별하지 못한다(`available: true`로 나가고 뷰어에서 열리지 않음)

Python 판정과 관계 없음.

---

## A10 공고 첨부 목록

### Endpoint

```text
GET /notices/{noticeId}/files
```

### 역할

공고 상세 「공고 정보」의 원문·첨부파일 목록(NTC-07). 공고의 **현재 버전** 문서를 내린다.

로그인 필요(앱 진입 자체가 로그인을 요구한다). 판정 미지원·분석 실패 공고도 목록을 준다(기획 NTC-07).

파일을 열 때는 A9를 부른다.

### Response

```json
{
  "noticeId": "notice-example",
  "noticeDate": "2026-10-16",
  "files": [
    {
      "fileId": "file-notice",
      "kind": "NOTICE",
      "format": "PDF",
      "categoryLabel": "공고문(PDF)",
      "fileName": "경기행복주택_공고문.pdf",
      "openAction": "PDF_VIEWER",
      "sourceUrl": "https://apply.lh.or.kr/...",
      "originalFile": null
    },
    {
      "fileId": "file-house-list",
      "kind": "HOUSE_LIST",
      "format": "XLSX",
      "categoryLabel": "주택목록",
      "fileName": "공급주택목록.xlsx",
      "openAction": "DOWNLOAD",
      "sourceUrl": "https://apply.lh.or.kr/...",
      "originalFile": null
    },
    {
      "fileId": "file-catalog",
      "kind": "OTHER",
      "format": "PDF",
      "categoryLabel": "카탈로그",
      "fileName": "단지카탈로그.pdf",
      "openAction": "EXTERNAL_LINK",
      "sourceUrl": "https://apply.lh.or.kr/...",
      "originalFile": null
    }
  ]
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `noticeDate` | `DB` | 현재 공고 버전의 공고일. 화면 “현재 버전 · 2026.10.16” |
| `files[].fileId` | `DB` | 문서 ID. A9에 넘긴다. A7·A8 `document.fileId`와 같은 값 |
| `files[].kind` · `format` · `categoryLabel` · `fileName` | `DB` | A7·A8 `document`와 같다(A7 / A8 공통 Response 참고). 화면 이름은 FE가 `kind`로 만든다 |
| `files[].openAction` | `BE` | 열기 방식. 아래 표 |
| `files[].sourceUrl` | `DB` | 기관 원문 주소(`notice_document.source_url`, 항상 있음). `EXTERNAL_LINK`일 때 연다 |
| `files[].originalFile` | `BE` | 화면에는 한 줄로 보이는 원본 파일. `{fileId, format, openAction, sourceUrl}`. 없으면 `null` |

순서는 기관 게시글의 첨부 순서다. FE가 `kind`로 묶어 보여 준다.

### `openAction`

기획 NTC-07 결정 30(PDF 계열은 앱 내장 뷰어, 비PDF는 내려받기, 못 받은 파일은 기관 원문)을 따른다. A7·A8의 `openAction`도 같은 값을 쓴다.

| 값 | 조건 | 예 |
| --- | --- | --- |
| `PDF_VIEWER` | 파일을 받았고(`s3_key` 있음) PDF이거나, HWP·HWPX를 보기용 PDF로 바꿨음(-523) | 공고문·별표·Q&A PDF, 바꾼 Q&A·양식 HWPX |
| `DOWNLOAD` | 파일을 받았고 PDF가 아니며 보기용 PDF도 없음 | 주택목록 XLSX, ZIP, 바꾸지 못한 HWP·HWPX |
| `EXTERNAL_LINK` | 파일을 받지 않음(`s3_key` 없음) | 카탈로그, 받다 실패한 단지 이미지 |

열람 암호 PDF처럼 뷰어에서 열 수 없는 파일은 A9가 열 수 없음을 알리고, FE는 “앱에서 열 수 없는 파일이에요” + `sourceUrl`을 보여 준다.

### `originalFile`

한 문서가 뷰어용 파일과 원본 파일로 나뉘면 한 줄로 주고 원본을 여기에 둔다. 근거 좌표는 뷰어용 PDF 기준이므로 A7·A8의 `fileId`는 항상 뷰어용 파일을 가리킨다.

- HWP·HWPX를 PDF로 바꾼 경우(-523, 공고문·Q&A·양식 모두): `fileId` = 원래 문서 id(보기용 PDF를 연다), `format: PDF`, `originalFile` = `{fileId: "<문서 id>-original", format: "HWPX", openAction: "DOWNLOAD", sourceUrl}`. 바꾸지 못했으면 `originalFile: null`이고 그 줄이 `DOWNLOAD`다
- 공고문 PDF가 있어 받지 않은 공고문 HWP(LH는 두 파일을 함께 올리는 경우가 많다): 따로 줄을 만들지 않고 PDF 줄의 `originalFile`(`EXTERNAL_LINK`)로 붙이는 방향. 어느 PDF에 붙일지는 `검토 필요`

### A10 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| 단지 이미지·카탈로그는 문서 행에 첨부 쓰임이 남지 않아 `kind: OTHER`로 다른 기타 첨부와 함께 나온다. 1차는 그대로 목록에 둔다. 구분이 필요해지면 문서 행에 첨부 쓰임을 남긴다 | `AI(수집) + BE` |
| ~~HWP·HWPX 공고문 PDF 변환~~ → -523: LibreOffice + H2Orestart, `converted/{원본 해시}.pdf`, 문서 행 `payload_json.converted_s3_key` | `AI(추출)` |
| 받지 않은 공고문 HWP를 어느 공고문 PDF의 `originalFile`로 붙일지 | `BE` (-301에서 정함) |
| A9 응답 JSON. 「기존 NTC-API-07」 정의 위치(-125 결과 문서)와 서명 URL 만료 시간 | `BE` (-301에서 정함) |
| 이전 버전 파일 목록은 정정 이력(CHG-03, -246)에서 다룬다. 이번 범위 밖 | — |

### BE 구현(-301)

- 현재 공고 버전 문서를 적재 순서(기관 첨부 순서)대로. `fileName` = 문서 `source_label`, `categoryLabel` = `source_category_label`
- `originalFile`은 보기용 PDF로 바꾼 HWP·HWPX에만 있다(-523). 받지 않은 공고문 HWP를 공고문 PDF에 붙이는 일은 아직 하지 않는다(지금은 각각 한 줄)
- 평면도 이미지(-623, 문서 행 `payload_json.source_category_label` 「평면도」)는 첨부가 아니라 목록에서 뺀다(-628). 평면도는 A30으로 내려주고, 한 장은 A9로도 열린다

---

## Reference · 상태 코드

### `assessmentState` (판정 처리)

| 값 | 의미 |
| --- | --- |
| `JUDGED` | 현재 기준 판정 완료 |
| `UPDATING` | 분석 또는 정정 반영 중 |
| `FAILED` | 판정 실패 |
| `NOT_SUPPORTED` | 판정 미지원 |
| `NOT_EVALUATED` | 프로필이 없어 판정 전 |

### 종합 `result` (종합 결과)

`tracks[].result`, `rankGroups[].result`에 쓴다.

| 값 | 의미 |
| --- | --- |
| `ELIGIBLE` | 지원 가능 |
| `INELIGIBLE` | 지원 불가 |
| `NEEDS_INPUT` | 정보 입력 필요 |
| `NEEDS_REVIEW` | 확인 필요 |

### `idStatus`

| 값 | 의미 |
| --- | --- |
| `MATCH` | 해당 신청 구분 |
| `NO_MATCH` | 해당 신청 구분 아님 |
| `NEED_USER_INFO` | 사용자 정보 필요 |
| `NEED_NOTICE_CHECK` | 공고 직접 확인 필요 |

### 조건 `result`

| 값 | 의미 |
| --- | --- |
| `MET` | 충족(이 조건으로 막히지 않음) |
| `NOT_MET` | 미충족(이 조건으로 막힘) |
| `NEEDS_INPUT` | 정보 입력 필요 |
| `NEEDS_REVIEW` | 확인 필요 |
| `NOT_APPLICABLE` | 해당 없음 |

- 결과는 규칙 효과를 반영한 값이다(판정 233). "외국인 신청 불가"처럼 원문이 금지 상태를 적은 조건(효과 `CANNOT_APPLY`·`VOID`)은 그 상태에 **해당하지 않으면** `MET`이다. 화면에서 원문(`sourceLabel`)과 함께 보여 줄 때는 효과를 보고 문구를 고른다(예: "해당 없음 → 신청 가능").
- 자가 확인 질문은 없어졌다(-392). 결격 칼럼(국적·주민등록 등 카탈로그 분류 `DISQUALIFICATION`)만 읽는 규칙과, 재추출(-415) 전에 남은 막는 효과의 옛 자가 확인 규칙은 자동 판정에 넣지 않는다. 이 조건은 종합에서 빠지고(`counted: false`) 결과 `NEEDS_REVIEW`·사유 `DIRECT_CHECK`로 조건 목록에 남는다. Python 판정 응답의 경로별 `check_guides[]`(규칙 id·단계·조건 범위·결격 칼럼 키와 카탈로그 이름·근거 조항 id)에도 나온다. A1 「확인할 사항 n건」·A3 목록의 화면 칸은 새 BE 티켓에서 정한다(이름은 질문 도움말 `checkGuide`와 겹치지 않게 짓는다).
- `parts[].result`는 비교 하나의 참·거짓이라 효과를 반영하지 않는다.

### `reasonCode` (사유 코드)

`NEEDS_INPUT`·`NEEDS_REVIEW`일 때 붙는다. 대표 사유는 사용자 쪽 > 공고 원문 쪽 > 시스템 쪽 순서이고, 같은 쪽이면 먼저 붙은 것이다(Python `judgment/contract.py` `ReasonCode`·`REASON_SIDE`). 화면 문구는 FE가 코드로 고른다(A1~A4는 코드·비교 재료만 내린다). 예전 BE 문구 조립(`JudgmentPhrases`)은 -574에서 지웠다.

| 코드 | 쪽 | 뜻 | BE 문구 |
| --- | --- | --- | --- |
| `FIELD_MISSING` | 사용자 | 판정에 필요한 정보 칸이 비었다 | 정보를 입력하면 확인할 수 있어요 |
| `DIRECT_CHECK` | 사용자 | 자동 판정에 넣지 않은 신청 제한 조건이라 사용자가 직접 확인한다(-392). 종합에서 빠진 조건 줄에만 붙어 신청 구분 결과 사유로는 나오지 않는다 | (없음) |
| `HISTORY_NOT_SET` | 사용자 | 신청 이력을 고르지 않았다 | 신청 이력이 있는지 알려 주세요 |
| `USER_UNKNOWN` | 사용자 | 사용자가 "모름"으로 답했다 | 확인 후 입력해 주세요 |
| `CLAUSE_CONFLICT` | 공고 원문 | 조항끼리 서로 다른 기준을 말한다 | 공고문에 서로 다른 기준이 있어요 |
| `CLAUSE_UNCERTAIN` | 공고 원문 | 기준은 찾았지만 원문 해석이 확실하지 않다(확정도 확인 필요 규칙이 충족돼도 확인 필요로 덮음, 판정 180) | 공고문 해석이 확실하지 않아 원문 확인이 필요해요 |
| `REF_UNRESOLVED` | 공고 원문 | 별표·Q&A 등 참조를 풀지 못했다 | 공고문의 별표·Q&A를 직접 확인해 주세요 |
| `NO_EVIDENCE` | 공고 원문 | 근거가 확인되지 않는다(검증된 규칙이 없는 신청 구분, 숫자·근거가 원문에 없는 검증 실패 규칙) | 공고문에서 이 기준을 찾지 못했어요 |
| `BASE_DATE_UNKNOWN` | 공고 원문 | 기준일이 확실하지 않다 | 공고문에 기준일이 나와 있지 않아요 |
| `SCHEMA_INVALID` | 시스템 | 규칙 형식이 맞지 않는다 | 이 조건은 자동으로 확인하지 못했어요 |
| `UNSUPPORTED` | 시스템 | 엔진이 다루지 못하는 조건이다 | 이 조건은 자동으로 확인하지 못했어요 |
| `EXTERNAL_DEPENDENCY` | 시스템 | 외부 심사로만 확인된다 | LH 심사 단계에서 확인되는 조건이에요 |
| `MEMBER_UNLISTED` | 시스템 | 세대범위에 들 수 있는 사람의 정보가 앱에 없다: 따로 등재된 배우자의 등본 사람, 답한 인원보다 모자란 세대원, 따로 사는 부모, 계부모일 수 있는 기타 세대원(-662). 사용자가 「모름」을 고른 것이 아니라 다시 물을 칸이 없다(`linkAction`은 `VIEW_EVIDENCE`) | 판정에 들어가는 가족 중 앱에 정보가 없는 사람이 있어요 |

### `rank.state`

```text
RANKED
UNDETERMINED
NONE
LOTTERY
NO_RANK_STEP
```

### 가점 `state`

```text
SCORED
NOT_MET
UNDETERMINED
```

---

## Reference · 오류 코드

| HTTP | code | 의미 |
| --- | --- | --- |
| `400` | `INVALID_SUBJECT` | 잘못된 근거 대상 |
| `400` | `STATUS_NOT_IN_FLOW` | 그 공고 절차에 없는 상태(B4) |
| `400` | `VALIDATION_FAILED` | 필수 값 없음·빈 검색어·형식·길이 오류·선택지 불일치(A6·B4·B8~B13) |
| `400` | `MALFORMED_REQUEST` | 본문 JSON 형식 오류, 본문의 모르는 코드 값(B4·B10~B13) |
| `400` | `TYPE_MISMATCH` | 쿼리·경로의 모르는 코드 값(B2 `scope`, B5·B6 `stage`) |
| `400` | `ANSWER_STATE_NOT_ALLOWED` | 이 질문에 허용하지 않는 `UNKNOWN`·`NOT_APPLICABLE`, `NOT_ANSWERED` 전송(A23) |
| `401` | — | 인증 필요 |
| `404` | `ASSESSMENT_NOT_FOUND` | 판정할 수 있지만 현재 기준 판정 없음 |
| `404` | `NOTICE_NOT_FOUND` | 공고 없음. B9·B10·B12는 현재 버전이 없는 공고도 같다 |
| `404` | `ASSESSMENT_RECORD_NOT_FOUND` | 없는 판정 ID / 본인 판정 아님 |
| `404` | `SUBJECT_NOT_FOUND` | 근거 대상 없음 |
| `404` | `FILE_NOT_FOUND` | 없는 파일 ID(A9, -301) |
| `404` | `APPLICATION_NOT_FOUND` | 없는 신청 기록 / 본인 기록 아님(B3~B7·B12·B13) |
| `404` | `QUESTION_NOT_FOUND` | 없는 질문 ID, 본인 세대원이 아닌 ID(A23) |
| `404` | `MEMBER_NOT_FOUND` | 없는 세대원 / 본인 세대원 아님(A25·A26) |
| `409` | `TRACK_NOT_AVAILABLE` | 정정으로 신청 구분이 사라짐 |
| `409` | `APPLICATION_CLOSED` | 종료 기록(`completed: true`)의 제출 기록은 바꿀 수 없음(B5·B6) |
| `409` | `APPLICATION_NOT_CLOSED` | 진행 중 기록은 삭제할 수 없음(B7) |
| `409` | `OPTION_NOT_AVAILABLE` | 정정공고로 선택지가 사라짐(B10·B12). `TRACK_NOT_AVAILABLE`과 같은 성격 |
| `409` | `QUESTION_NOT_AVAILABLE` | 정정 등으로 이 공고에 더 묻지 않는 질문(A23) |
| `409` | `GATE_NOT_ANSWERED` | 칼럼 있는 선행 답 없이 뒤 질문 저장(A23) |
| `409` | `MEMBER_NOT_DELETABLE` | `deletable: false`인 카드 삭제(A26) |
| `502/504` | — | 쓰지 않는다. A2의 판정 엔진 오류·시간 초과는 200 `FAILED` + `failureReason: REQUEST_FAILED`다(-355) |
| `503` | — | 점검 |

다음은 HTTP 오류가 아니라 정상적인 판정 상태다.

```text
종합 결과: INELIGIBLE · NEEDS_INPUT
판정 처리: NOT_SUPPORTED · UPDATING · FAILED
```

---

> **공고 탐색** · 공고 목록, 검색·필터와 필터 결과 건수를 다룬다.

## A11 공고 목록

### Endpoint

```javascript
GET /notices
```

### 역할

01 공고 목록의 카드 목록·검색·필터·판정 결과 필터(NTC-01·02·03). 공고당 카드 1장(현재 버전)을 20건씩 내린다.

로그인 없이도 조회할 수 있다. 로그인하면 카드의 판정 배지와 북마크 상태는 토큰의 회원 기준이다. 비로그인은 북마크가 항상 `false`이며 개인 판정을 조회하지 않는다.

판정 배지는 -280 다건 조회(공고 모듈 계약 `NoticeJudgmentPort`, 판정 모듈의 `NoticeJudgmentService.findJudgments`가 구현)를 쓴다. 목록은 이전 판정 결과를 보이지 않는다(-249). BE 티켓은 S15P31A303-353.

### Request — Query

필터 안의 값끼리는 OR, 필터끼리는 AND. 여러 값은 같은 이름을 반복한다(`?agency=LH&agency=SH`).

| 파라미터 | 타입 | 설명 |
| --- | --- | --- |
| `receiptStatus` | enum, 여러 개 | 접수 상태 `UPCOMING`(접수 예정) · `OPEN`(접수 중) · `CLOSED`(마감). 없으면 `UPCOMING`+`OPEN`. FE 탭은 값 하나씩 보낸다 |
| `region` | string, 여러 개 | 5자리 법정동 기준 지역 코드 지원(예: `11110`). 기존 지역 이름도 호환한다. 시·도 전체는 `경기`, 시·군·구는 `경기 구리시`(공백 하나로 잇는다). -351 지역 목록 API와 같은 이름. 없으면 전국 |
| `regionUnknown` | boolean | `true`면 지역을 확인하지 못한 공고만 |
| `applicantType` | enum, 여러 개 | `YOUTH` · `STUDENT` · `JOB_SEEKER` · `NEWLYWED` · `SINGLE_PARENT` · `ELDERLY`. 공고 신청 구분 기준(내 판정과 무관) |
| `displayType` | enum, 여러 개 | 표시 유형 `NATIONAL` · `PERMANENT` · `HAPPY` · `INTEGRATED` · `PURCHASE` · `JEONSE_LEASE` · `PUBLIC` · `LONG_JEONSE`(`supply_type_mapping.display_type`) |
| `agency` | enum, 여러 개 | `LH` · `SH` · `GH` |
| `result` | enum, 여러 개 | 종합 결과 `ELIGIBLE` · `INELIGIBLE` · `NEEDS_INPUT` · `NEEDS_REVIEW`  • 판정 없음 `NO_RESULT` |
| `q` | string | 검색어. 공고명(모든 버전 제목)·지역명·단지명·주택 주소 부분 일치. 앞뒤 공백 제거, 빈 문자열은 없는 것으로 본다 |
| `page` | int | 0부터. 기본 0 |
| `size` | int | 기본·최대 20 |

규칙:

- 노출 범위: 수집된 공고 전부(분석 실패 포함). `CLOSED`는 마감 후 30일까지만
- 정렬(고정, 파라미터 없음): `OPEN` 마감 임박순 → `UPCOMING` 시작 임박순 → `CLOSED` 마감일 최신순. 보조 정렬은 최초 공고일 최신순. 접수 일정을 읽지 못한 공고는 그 상태 안에서 맨 뒤
- 취소공고(`post_status = CANCELLED`)는 `CLOSED`로 본다
- 접수 일정을 읽지 못한 공고는 `UPCOMING`으로 본다
- 지역 제한이 없는 공고(전국)는 어떤 `region`에도 포함한다
- 표시 유형 미매핑(UNMAPPED) 공고는 `displayType`을 걸면 빠진다
- `result`는 공고 대표 결과(가장 좋은 결과)로 거른다. 판정 상태가 `JUDGED`가 아니면 `NO_RESULT`로 친다. 결과 필터를 쓸 수 없는 상태(`resultFilter.available = false`)면 `result`를 무시하고 거르지 않은 목록을 준다
- 판정 범위: 결과 필터가 없으면 그 페이지 20건만 판정한다. 있으면 다른 필터로 좁힌 후보 중 판정을 연 상품만 묶음 판정한 뒤 거르고 페이지를 자른다
- 모르는 코드 값은 400(공통 입력 오류)

### Response

```json
{
  "asOf": "2026-10-28T09:30:00+09:00",
  "page": 0,
  "size": 20,
  "hasNext": false,
  "totalCount": 3,
  "regionUnknownCount": 0,
  "resultFilter": {
    "available": true,
    "unavailableReason": null
  },
  "items": []
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `asOf` | `BE` | 접수 상태를 계산한 시각(KST). FE는 이 날짜로 D-day를 센다(기기 시계 대신) |
| `page` · `size` · `hasNext` | `BE` | 무한 스크롤. 마지막 페이지면 `hasNext: false` |
| `totalCount` | `BE` | 조건에 맞는 전체 건수. 화면 「접수 중 공고 12건」 |
| `regionUnknownCount` | `BE` | `region`을 걸었을 때 지역을 확인하지 못해 빠진 공고 수. 화면 「지역을 확인하지 못한 공고 N건」 → `regionUnknown=true`로 다시 부른다 |
| `resultFilter.available` | `BE` | 결과 필터를 쓸 수 있는지 |
| `resultFilter.unavailableReason` | `BE` | `NOT_EVALUATED`(프로필 없음 → 「프로필을 등록하면 쓸 수 있어요」) / `LOAD_FAILED`(판정 묶음 요청 전체 실패 → 「판정 결과를 불러오지 못했어요 · 다시 시도」) |
| `items[]` | 혼합 | 카드. 아래 참고 |

---

### `items[]`

```json
{
  "noticeId": "notice-gh-happy-waitlist",
  "title": "26년 하반기 경기행복주택 예비입주자 추가 모집 공고",
  "agency": "GH",
  "displayType": "HAPPY",
  "supplyTypeName": "경기행복주택",
  "region": {
    "nationwide": false,
    "first": { "province": "경기", "district": "수원시" },
    "otherCount": 3
  },
  "receipt": {
    "status": "OPEN",
    "dateStatus": "FIXED",
    "start": { "date": "2026-10-26", "time": "10:00" },
    "end": { "date": "2026-10-28", "time": "17:00" },
    "rolling": false,
    "rounds": []
  },
  "firstComeFirstServed": false,
  "canceled": false,
  "corrected": false,
  "bookmarked": false,
  "applicantTypes": ["YOUTH", "STUDENT", "NEWLYWED", "ELDERLY"],
  "totalUnits": 2244,
  "assessment": {}
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `noticeId` | `DB` | A1·A5·A8·A10에 쓰는 공고 ID |
| `title` | `DB` | 현재 버전 제목. 「\[정정공고\]」 접두어를 뗀다 |
| `agency` | `DB` | 공급기관 코드 |
| `displayType` | `DB` | 표시 유형. `null`이면 유형 확인 중(UNMAPPED) |
| `supplyTypeName` | `DB` | 공급유형명(`supply_type_mapping.supply_type_name`). 미매핑이면 `null` |
| `region.nationwide` | `DB/BE` | 지역 제한 없음 → FE 「전국」 |
| `region.first` | `DB/BE` | 대표 지역 하나. 지역 이름. `district`가 `null`이면 시·도 전체 |
| `region.otherCount` | `DB/BE` | 나머지 지역 수 → FE 「외 n곳」 |
| `region` | `DB/BE` | 지역을 확인하지 못했으면 `null` |
| `receipt.status` | `BE` | 접수 상태 `UPCOMING` · `OPEN` · `CLOSED` |
| `receipt.dateStatus` | `DB` | `FIXED` · `TBD`(추후 공지) · `INDIVIDUAL_NOTICE`(개별 안내). 접수 일정을 못 읽었으면 `null` |
| `receipt.start` · `end` | `DB` | 전체 접수 기간(첫 접수 시작 \~ 마지막 접수 종료). `time`은 원문에 있을 때만. 날짜가 없으면 `null` |
| `receipt.rolling` | `DB` | 수시 접수 → FE 「접수 중(수시)」 + 종료일 |
| `receipt.rounds[]` | `DB/BE` | 접수(`APPLY`) 일정 행이 여러 개일 때만. `{applyTrackId, sourceLabel, start, end, status}`. `sourceLabel`은 일정 원문 표기(예: 「1순위 접수」). 일정 행에 순위 칸이 없어 순위는 원문 표기로 보인다. 하나면 빈 배열 |
| `firstComeFirstServed` | `DB` | 선착순 배지 |
| `canceled` | `DB` | 취소공고 → 「공고 취소」 |
| `corrected` | `DB` | 정정 공고 → 「정정」. 원공고의 새 버전으로 묶였거나(`version_no` > 1, LH·SH 제목 정정 묶기 S15P31A303-367·368), 원공고를 못 찾아 버전 1이어도 AI가 정정 글로 표시했다(`payload_json.is_revision`) |
| `bookmarked` | `DB` | 현재 회원이 공고를 북마크했는지. 비로그인이면 `false` |
| `applicantTypes` | `DB` | 공고 신청 구분의 신청자 유형 합집합(`GENERAL` · `OTHER` 제외) |
| `totalUnits` | `DB/BE` | 현재 버전 공급 호수 합. 추출 `recruit_group.total_units` 합, 없으면 `supply_allocation.units` 합(같은 `allocation_group_id`는 한 번만). 셀 수 없으면 `null` → FE 「총 n호」 |
| `assessment` | `AI·BE` | 판정 배지. 아래 참고 |

D-day와 배지 종류(접수 시작 D-n, 내일 접수 시작!, 마감 D-n, 오늘 HH:MM 마감)는 FE가 `asOf`·`receipt`로 정한다.

---

### `items[].assessment`

-280 다건 조회 결과를 A1과 같은 이름으로 옮긴다. 목록은 이전 결과를 보이지 않으므로 `freshness`가 없다.

```json
{
  "assessmentState": "JUDGED",
  "failureReason": null,
  "result": "ELIGIBLE",
  "bestRank": 3,
  "eligibleUnitCount": 1,
  "totalUnitCount": 2
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `assessmentState` | `BE` | A1과 같은 값 `JUDGED` · `NOT_EVALUATED` · `UPDATING` · `NOT_SUPPORTED` · `FAILED` |
| `failureReason` | `BE` | `FAILED`일 때만. `ANALYSIS_FAILED`(공고 분석 실패) / `REQUEST_FAILED`(판정 요청 실패·오류). 그 밖에는 `null` |
| `result` | `AI` | 공고 대표 결과(가장 좋은 결과). `JUDGED`가 아니면 `null` |
| `bestRank` | `AI` | 대표 결과 신청 구분의 가장 좋은 순위(묶음 판정 `best_scope_unit`이 `RANK`일 때 그 값). 없으면 `null` → FE 「지원 가능 (3순위)」 |
| `eligibleUnitCount` · `totalUnitCount` | `AI/BE` | 「지원 가능 n / 전체 m」. 모집단위가 하나면 FE가 생략 |

「○○을 입력하면 m순위 가능 여부 확인」은 목록에서 뺀다. 묶음 판정 응답에 물을 칸(`fields_to_ask`)이 없어 상세(A1)에서만 보인다.

#### 판정 상태별 카드 표시와 결과 필터

| 상태 | 카드 배지(FE) | `result` 필터 칸 |
| --- | --- | --- |
| `JUDGED` | 대표 결과(+순위) + 「지원 가능 n / 전체 m」 | 대표 결과 |
| `NOT_EVALUATED` | 없음 | 결과 필터 비활성(`resultFilter.available = false`) |
| `UPDATING` | 「분석 중」 | `NO_RESULT` |
| `NOT_SUPPORTED` | 「분석 미지원 · 원문 보기」 → A10 첨부 목록 | `NO_RESULT` |
| `FAILED`  • `ANALYSIS_FAILED` | 「분석 실패」 | `NO_RESULT` |
| `FAILED`  • `REQUEST_FAILED` | 배지 비움. 묶음 전체 실패면 위에 「판정 결과를 불러오지 못했어요 · 다시 시도」, 결과 필터 끔 | 일부 실패면 `NO_RESULT`, 전체 실패면 필터 끔 |

- 접수 상태 배지(마감·취소)가 판정 배지보다 앞이다
- 공고 처리 상태 「일부 판정불가」는 따로 표시하지 않는다(해당 조건이 `NEEDS_REVIEW`)
- 판정 실패를 「지원 불가」로 보이지 않는다

---

### 빈 값

| 경우 | 응답 | FE |
| --- | --- | --- |
| 결과 0건 | `items: []`, `totalCount: 0` | 필터를 걸었으면 「조건에 맞는 공고가 없어요」 + 필터 초기화, 아니면 탭별 관심 지역 안내 |
| 페이지 범위 밖 | `items: []`, `hasNext: false` | — |
| 지역 미확인 | `region: null` | 지역 줄 생략 |
| 접수 일정 미확인 | `receipt.dateStatus: null`, `start` · `end: null` | 「일정 확인 필요」 |
| 표시 유형 미매핑 | `displayType: null`, `supplyTypeName: null` | 「유형 확인 중」 |
| 공급 호수 모름 | `totalUnits: null` | 「총 n호」 생략 |

---

### 화면·기획과 다르게 정한 것

| 항목 | Figma·FE(-196) | 기획·-353 | 정한 것 |
| --- | --- | --- | --- |
| 목록 구분 | 탭 3개(접수 전·접수 중·마감) | 마감 기본 숨김 + 「마감 포함」 토글 | `receiptStatus` 여러 값으로 둘 다 받는다. 화면은 탭 3개 유지 |
| 정렬 | 팝오버 4종 | 고정 정렬 | 고정. `sort` 파라미터 없음. 조회수는 데이터가 없고, 최근 공고순·모집호수순은 후속 |
| 마감 조회기간 | 3개월\~3년 | 마감 후 30일 | 30일 고정 |
| 공고 스크랩 | 카드에 있음 | 1차 제외 | 공고 북마크 API와 `bookmarked` 제공(-738) |
| 조회수·단지 이미지 | 카드에 있음 | 없음 | 넣지 않음 |
| 모집호수 | 「총 n호」 | 카드 항목에 없음 | `totalUnits`(못 세면 `null`) |
| 카드 항목 | 공고명·기관·지역·접수일·배지 | • 표시 유형·신청자 유형 칩·모집 구분 요약·금액 줄 | `displayType`·`supplyTypeName`·`applicantTypes`만 추가. 금액 줄·모집 구분 요약은 1차 제외 |
| 공급유형 단계 | 1단계 8개 | 2단계(표시 유형 + 하위 표시) | 1차는 1단계만. DB에 하위 표시 칸이 없다 |
| 갱신 중 이전 결과 | — | 이전 뱃지 흐리게 + 그 필터에 남음 | -249대로 목록은 이전 결과를 안 보인다(`UPDATING` = 「분석 중」, `NO_RESULT`) |
| 순위별 접수 보조 문구·다른 순위 안내 | — | BE가 문구를 내림 | 화면 문장은 FE가 만든다. 재료(`receipt.rounds[]`, `bestRank`)만 준다 |
| D-day·배지 | 목 데이터가 배지를 가짐 | 모집 상태 + D-day | 서버는 `receipt`·`asOf`만, D-n과 배지 종류는 FE |

---

### A11 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| 결과 필터를 걸 때 후보 전체 묶음 판정의 응답 시간. 목표(묶음 p95 1초)를 넘으면 판정 기록 재사용·규칙 캐시를 검토한다. 계약은 바뀌지 않는다 | `BE + AI(판정)` |
| 분석 실패 구분: 판정 API는 분석 실패도 `NOT_READY`로 답한다. 현재 버전의 `notice_revision.processing_status = FAILED`(공개 차수 없음)면 `FAILED`  • `ANALYSIS_FAILED`로 바꾼다. A1도 같은 구분이 필요하다 | `BE` |
| 지역 이름 표기(「경기」/「경기도」) 맞춤. -351 지역 목록 기준 | `BE` |
| 페이지 응답 이름(`page` · `size` · `hasNext` · `totalCount`)을 다른 목록 API에도 같이 쓸지 | `BE` |
| `recruit_group.total_units`가 실제 데이터에 얼마나 채워지는지 | `BE + AI(추출)` |
| 운영 DB는 판정을 연 상품이 없어(-171) 모든 카드가 「분석 미지원」이다. 개방은 -337 재평가 후 | `AI` |

---

## A13 건수

### Endpoint

```javascript
GET /notices/count
```

### 역할

01 전체 필터 시트에서 고르는 동안 「공고 24건 보기」를 바꾼다. 적용 전이라 목록은 다시 부르지 않는다. 로그인 필요.

### Request

A11과 같은 Query(`page` · `size` 제외).

### Response

```json
{
  "totalCount": 24
}
```

---

---

> **공고 상세** · 공고 기본 정보, 모집단위와 일정을 다룬다.

## 공고 북마크 (-738)

```http
PUT    /api/me/notices/{noticeId}/bookmark
DELETE /api/me/notices/{noticeId}/bookmark
GET    /api/me/notice-bookmarks?page=0&size=20
```

세 API는 로그인 필수다. 저장과 해제는 반복 호출해도 같은 상태이며 성공 시 공통 응답의 `data`는 없다. 해당 공고가 없으면 저장과 해제 모두 404 `NOTICE_NOT_FOUND`, 비로그인은 401이다. 저장 시 공고의 최초·정정 버전을 묶는 공고를 가리키고 회원별로 분리한다.

목록은 A11과 같은 카드 및 페이지 응답을 반환한다. 페이지는 0부터 시작하고 크기는 기본·최대 20이다. 저장 시각 내림차순, 동률은 내부 공고 ID 내림차순이다. 오래전에 마감된 공고도 포함한다. 반환된 카드의 `bookmarked`는 `true`다. `regionUnknownCount`는 0, `resultFilter`는 비활성이다. 카드 판정은 현재 회원 기준이다.

### 목록 조건과 전체 스크랩 수 (-797)

공고 목록의 「스크랩만 보기」가 켜진 동안에도 상태 탭·필터가 그대로 들어야 해서, 목록이 A11과 같은 조건을 받는다.

| Query | 값 | 설명 |
| --- | --- | --- |
| `receiptStatus` | `UPCOMING` · `OPEN` · `CLOSED` | A11과 같다. 상태 탭 |
| `region` | 5자리 지역 코드 목록 | A11과 같다 |
| `applicantType` · `displayType` · `agency` | A11과 같다 | |

- 정렬은 조건을 걸어도 **저장 시각 내림차순 그대로**다. 「최근 담은 순」이 이 목록의 성격이라 A11의 탭별 정렬을 따르지 않는다
- 조건을 하나도 보내지 않으면 지금과 같은 전체 스크랩 목록이다
- 응답에 `bookmarkTotalCount`를 더한다. **조건을 걸지 않은 회원의 전체 스크랩 수**이고, 조건을 걸어도 값이 변하지 않는다

```json
{
  "totalCount": 0,
  "bookmarkTotalCount": 5,
  "items": []
}
```

`totalCount`가 0일 때 FE가 빈 화면 문구를 가르는 데 쓴다. `bookmarkTotalCount`가 0이면 스크랩이 하나도 없는 것이라 「아직 스크랩한 공고가 없어요」와 북마크 안내를 보이고, 0이 아니면 이 조건에만 없는 것이라 「조건에 맞는 스크랩 공고가 없어요」를 보인다. FE는 이 칸이 없으면(`undefined`) 상세 필터 유무로 어림잡는다.

## A14 공고 요약

### Endpoint

```javascript
GET /notices/{noticeId}
```

### 역할

공고 상세 상단 헤더, 하단 버튼(신청하러 가기·공식 공고 보기·공고 원문 보기), 공고 정보 탭 「공식 신청 페이지」, 공고 취소 상태·팝업(NTC-04, BE -299 6번), 카카오톡 공유 메시지(FE -564, 아래 「A14 카카오톡 공유 메시지」).

상세 진입 시 한 번 부르고 모든 탭이 같이 쓴다. 비로그인도 조회할 수 있으며 `bookmarked`는 `false`다. 항상 현재 공고 버전 기준. 판정 실패·미지원이어도 그대로 내린다(-299 13번). 접수 정보(`receipt`)·`asOf`·`canceled`·`corrected`·`totalUnits`는 A11 목록 카드와 같은 이름·모양이다.

### Response

```json
{
  "asOf": "2026-10-28T09:12:00+09:00",
  "noticeId": "notice-gh-happy-waitlist",
  "noticeDate": "2026-10-16",
  "title": "26년 하반기 경기행복주택 예비입주자 추가 모집 공고",
  "agency": "GH",
  "displayType": "HAPPY",
  "supplyTypeName": "경기행복주택",
  "supplyFrame": "COMPLEX",
  "totalUnits": 2244,
  "receipt": {
    "status": "OPEN",
    "dateStatus": "FIXED",
    "start": { "date": "2026-10-26", "time": "10:00" },
    "end": { "date": "2026-10-28", "time": "17:00" },
    "rolling": false,
    "rounds": []
  },
  "canceled": false,
  "corrected": false,
  "bookmarked": false,
  "applyUrl": "https://apply.gh.or.kr/...",
  "noticeFileId": "file-notice"
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `asOf` | `BE` | 접수 상태를 계산한 시각(KST). FE는 이 시각으로 D-day를 센다(A11과 같음) |
| `noticeDate` | `DB` | `notice_version.notice_date`. 원문에서 못 찾으면 `null`(수집일로 채우지 않음). FE는 「현재 버전 · 공고일 미확인」, 금액 옆은 「공고문 기준」 |
| `title`·`agency`·`displayType`·`supplyTypeName` | `DB` | A11 카드와 같다 |
| `supplyFrame` | `DB` | `supply_type_mapping.supply_frame`: `COMPLEX`(단지형)·`UNIT`(호별형)·`SEARCH`(물색형). 주택 탭 모양을 정한다. 미매핑이면 `null` |
| `totalUnits` | `DB/BE` | A11 카드와 같은 계산. 셀 수 없으면 `null` → 「총 n호」 생략 |
| `receipt` | `DB/BE` | A11 카드와 같은 객체(`status` `UPCOMING`·`OPEN`·`CLOSED`, `dateStatus`, `start`·`end`, `rolling`, `rounds[]`). D-day·「오늘 17:00 마감」은 FE가 `asOf`·`receipt`로 만든다 |
| `canceled` | `DB` | `notice_version.post_status = CANCELLED`. 상태 자리 「공고 취소」, 하단 「취소 안내 보기」(팝업 문구는 FE 고정) |
| `corrected` | `DB` | A11 카드와 같다 |
| `bookmarked` | `DB` | 현재 회원이 공고를 북마크했는지. 비로그인이면 `false` |
| `applyUrl` | `DB` | `notice.source_url`(기관 게시글 주소). 「신청하러 가기」·「공식 신청 페이지」 |
| `noticeFileId` | `BE` | 「공고 원문 보기」로 여는 현재 버전 공고문(A10에서 `kind: NOTICE`이고 파일이 있는 첫 PDF). 원래 PDF가 없으면 보기용 PDF로 바꾼 HWP·HWPX 공고문(-523·-552). 없으면 `null` → `applyUrl`로 연다 |

하단 버튼 문구는 FE가 `receipt.status`·`canceled`·신청 기록 여부로 고른다. 신청 기록 여부는 B2 `noticeId`로 확인한다.

### A14 카카오톡 공유 메시지 (-576)

공고 상세의 카카오톡 공유(FE -564)는 따로 API를 부르지 않는다. 화면이 이미 받은 A14로 메시지를 만든다. 공유 정보 API는 두지 않는다(-576 결정).

| 메시지 값 | 만드는 법 |
| --- | --- |
| 공고명 | `title` |
| 접수 마감 | `receipt.end`(`date`, `time`은 원문에 시각이 있을 때만). `end`가 `null`이면 마감일을 쓰지 않는다. `rolling: true`면 상시 모집, `rounds[]`가 있으면 차수마다 마감이 다르다. 문구는 A11 카드·A14 상단과 같은 규칙을 쓴다 |
| 웹 링크(`webUrl`·`mobileWebUrl`) | `https://oinkoink.kr/announcements/{noticeId}`. 과거 배포에서 공고 상세 화면을 열었다. AWS 서버 종료로 현재는 이용할 수 없다. |
| 앱 실행 파라미터(`androidExecutionParams`) | `{ "noticeId": "{noticeId}" }`. 키 이름은 `noticeId`로 고정한다 |

- 앱이 설치된 Android 카카오톡에서 버튼을 누르면 카카오톡이 `kakao{네이티브 앱 키}://kakaolink?noticeId=…`로 앱을 연다. 앱은 이 링크를 공고 상세(`/announcements/{noticeId}`)로 바꿔 연다(FE -564). 네이티브 앱 키는 카카오 로그인(-609)과 같은 값이다.
- Android App Links(`/.well-known/assetlinks.json`)·nginx 설정은 두지 않는다. 카카오톡 공유는 위 실행 파라미터로 앱을 열기 때문이다. 카카오톡 밖(문자·브라우저 등)에 붙인 `oinkoink.kr` 주소는 배포 당시 웹에서 열렸다. 이것도 앱으로 열어야 하면 별도 티켓으로 한다.
- A14는 비로그인도 조회할 수 있다. 앱의 로그인 화면과 링크 진입 처리는 FE(-564)가 한다.
- 앱이 없는 사람이 Android 카카오톡에서 버튼을 누를 때 웹 링크로 가는지 마켓 URL로 가는지는 확인하지 못했다. 실기기에서 확인한다.

### A14 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| `applyUrl`을 `notice.source_url`로 충분한지, 신청 전용 주소가 따로 있는지 | `BE` |

---

## A15 모집단위

### Endpoint

```javascript
GET /notices/{noticeId}/recruit-units?trackId={trackId}
```

### 역할

주택 탭 단지 카드 목록, 「신청 가능한 주택 0곳」(NTC-04, BE -299 7번). `trackId`를 주면 그 신청 구분에 배정(`supply_allocation`)이 있는 모집단위만, 안 주면 전체. 공고 차수에 공급 배정이 하나도 없으면(공고에 유형별 물량이 없거나 추출이 못 읽음) `trackId`를 줘도 전체다(-685). 로그인 필요.

### Response

```json
{
  "noticeId": "notice-gh-happy-waitlist",
  "supplyFrame": "COMPLEX",
  "trackId": "track-youth",
  "totalUnitCount": 4,
  "units": [
    {
      "recruitUnitId": "ru-guri-a1",
      "recruitGroup": null,
      "unitKind": "COMPLEX",
      "name": "구리갈매역세권 A-1블록",
      "regionLabel": "경기 구리시 갈매동",
      "houseCount": 329,
      "houseTypes": ["46", "55"],
      "houseTypeKeys": { "46": "46", "55": "55" },
      "areaRange": { "min": 46.0, "max": 55.0 },
      "depositRange": { "min": 21600000, "max": 32000000 },
      "monthlyRentRange": { "min": 240000, "max": 310000 },
      "rentStatus": "PRESENT",
      "rentConditional": false,
      "houseListPublic": null,
      "supportLimitMax": null,
      "complexIndex": 0
    }
  ]
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `totalUnitCount` | `DB/BE` | 공고 전체 모집단위 수. 「전체 4곳 중 청년 기준」 |
| `units[]` | `DB/BE` | 비어 있으면 FE 「현재 선택한 신청 유형에 배정된 주택이 없어요」 |
| `recruitGroup` | `DB` | 모집 구분 `{id, name}`(예: 「재공급」, 추출 `recruit_group`). 공고가 나누지 않았으면 `null` |
| `unitKind` | `DB` | `recruitment_unit.unit_kind`(단지·주택군·지역) |
| `name`·`regionLabel` | `DB` | `recruitment_unit.name`, `payload_json`의 주소 |
| `houseCount` | `DB/BE` | 공급 호수(`supply_allocation.units`, 같은 `allocation_group_id`는 한 번만) |
| `houseTypes` | `DB/BE` | 공급 배정이 있는 주택형(`supply_allocation.house_type`, 배정 순서, 중복 없음). 찜(F2)이 받는 주택형과 같다. 공고에 배정이 하나도 없으면 그 모집단위 임대조건 행의 주택형(행 순서, -736). 그 모집단위 배정이 없거나 공고 단위 배정(물색형)뿐이면 `[]`(-560) |
| `houseTypeKeys` | `AI` | `houseTypes`의 주택형 → 저장된 주택형 키(-799). AI가 적재 때 LH 공급 주택형에 맞춘 것만 있다(`house_type_complex_link`, -784). 같은 주택형의 배정끼리 키가 다르면 그 주택형은 뺀다. 키가 없는 공고(SH·GH·매입)는 `{}`. 비교는 A17 `houseTypeKey`와 같은 규칙(-799 변경 이력) |
| `areaRange` | `DB` | 단지형·호별형. 그 모집단위 임대조건 행(NTC-05)의 전용면적 최소·최대. 없으면 `null` |
| `depositRange`·`monthlyRentRange` | `DB/BE` | 단지형·호별형. 값 상태가 `PRESENT`인 임대조건 행의 보증금·월임대료 최소·최대(원). `trackId`를 주면 그 신청 구분 행만 |
| `rentStatus` | `DB/BE` | 값 상태. 추출 코드 `PRESENT`·`NOT_APPLICABLE`·`NOT_STATED`·`INDIVIDUAL_NOTICE`·`UNVERIFIED`(NTC-05와 같음). `PRESENT` 행이 하나라도 있으면 `PRESENT`, 없으면 행들 값이 모두 같을 때 그 값, 섞이면 `UNVERIFIED` |
| `rentConditional` | `BE` | 같은 주택형에 적용 조건이 다른 행이 둘 이상이면 `true` → 「주택형·신청 조건에 따라 달라요 · 주택 상세에서 확인」 |
| `houseListPublic` | `DB` | 호별형. 주택목록 공개 여부. `false`면 「계약 시 안내」. 다른 형은 `null` |
| `supportLimitMax` | `DB` | 물색형. 전세금 지원 한도 최대(원). 다른 형은 `null` |
| `complexIndex` | `AI` | 이 모집단위에 이은 기관 단지의 A28 `complexes[]` 순번(-785). AI가 적재 때 규칙으로 이은 LH 공고만 있고(`recruitment_unit_complex_link`, -784), 잇지 못했거나 단지 목록이 없는 공고(SH·GH·매입)는 `null`. 화면은 `null`일 때만 이름으로 맞춘다 |

### A15 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| 호별형·물색형 카드 디자인(칸은 위에 열어 둠) | 디자인 |
| `unit_kind` 값 목록 | `AI(추출)` |

지도 좌표는 넣지 않는다. 단지 지도는 A28(-505)이 따로 준다.

### BE 구현(-299)

- `trackId`: 그 신청 구분 배정이 그 모집단위에 있거나, 공고 단위 배정(모집단위 없음, 물색형)이 있으면 남긴다. `houseCount`도 그 신청 구분 배정만 센다. 모르는 `trackId`면 `units: []`
- `recruitGroup`: 공고의 모집 구분이 하나뿐이면(추출 「전체」) `null`
- `regionLabel`: 추출 모집단위의 `sido`·`sigungu`·`gu`를 겹치지 않게 공백으로 이은 값(예: 「서울특별시 강동구」). 모르면 `null`
- 금액·면적·`rentStatus`·`rentConditional`: 그 모집단위 행 + 공고 단위 행(`attachKind: NOTICE`). `trackId`를 주면 그 신청 구분 행과 신청 구분 없는 행. 물색형은 범위 칸이 `null`
- `houseListPublic`: 추출 계약에 공개 여부 칸이 없어, 호별형에서 모집단위에 주택 목록(`houses_json`)이 실렸으면 `true`, 비어 있으면 `false`
- `supportLimitMax`: 물색형에서 `SUPPORT_LIMIT` 표(단위 `KRW`) 셀의 최댓값

---

## A16 공고 일정

### Endpoint

```javascript
GET /notices/{noticeId}/schedule?trackId={trackId}
```

### 역할

일정·서류 탭 「전체 일정」(NTC-04, BE -299 11번). 공고에 적힌 이벤트만 기재 순서대로 내리고, 원문에 없는 날짜를 만들지 않는다. `trackId`를 주면 공고 공통 일정과 그 신청 구분 일정만, 안 주면 전체(이벤트마다 `trackId`). 로그인 필요.

내 신청 상태(「신청 완료」 등)와 내가 준비할 서류는 이 API 범위가 아니다(-319·-320).

### Response

```json
{
  "asOf": "2026-10-28T09:12:00+09:00",
  "noticeId": "notice-gh-happy-waitlist",
  "events": [
    {
      "event": "APPLY",
      "sourceLabel": "접수",
      "trackId": null,
      "recruitGroup": null,
      "dateStatus": "FIXED",
      "start": { "date": "2026-10-26", "time": "10:00" },
      "end": { "date": "2026-10-28", "time": "17:00" },
      "timeQualifier": null,
      "sourceText": null,
      "condition": null,
      "appliesIf": [
        { "key": "CHANNEL", "values": ["ONLINE"] },
        { "key": "RANK", "values": ["1"] }
      ]
    },
    {
      "event": "MOVE_IN",
      "sourceLabel": "입주",
      "trackId": null,
      "recruitGroup": null,
      "dateStatus": "TBD",
      "start": null,
      "end": null,
      "timeQualifier": null,
      "sourceText": "추후 공지",
      "condition": null,
      "appliesIf": []
    }
  ]
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `event` | `DB` | `notice_schedule.event` 코드(접수는 `APPLY`). FE는 아이콘·진행 상태에 쓰고, `sourceLabel`이 비었을 때만 코드로 이름을 붙인다(-617). `APPLY` 외 코드는 예시 |
| `sourceLabel` | `DB` | 원문 일정 표기. FE 「전체 일정」은 이 값을 단계 이름으로 쓴다(「신청접수」·「인터넷/모바일신청 서류제출 대상자 발표」, -617) |
| `trackId` | `DB` | `notice_schedule.apply_track_id`. `null`이면 공고 공통 |
| `recruitGroup` | `DB` | 모집 구분(A15와 같은 모양) |
| `dateStatus` | `DB` | `FIXED`·`TBD`·`INDIVIDUAL_NOTICE` |
| `start`·`end` | `DB` | `{date, time}`(`date_value`·`time_value`, `end_date_value`·`end_time_value`). `time`은 원문에 있을 때만, 하나짜리 날짜면 `end: null`. 확정이 아니면 `null` |
| `timeQualifier` | `DB` | 「17:00 이후」 같은 단서. `AFTER`·`BEFORE`·`null` |
| `sourceText` | `DB` | 원문 문구(「추후 공지」 등) |
| `condition` | `DB` | `payload_json`의 적용 조건(예: 「서류제출 대상자로 선정된 경우에만 제출」) |
| `appliesIf` | `DB/BE` | 이 일정이 해당하는 대상 `[{key, values}]`(-617). 추출 `applies_if_key`를 키마다 나눈 것이고 코드는 그대로다. `CHANNEL`(신청 방법 `ONLINE`·`ONLINE_PC`·`ONLINE_MOBILE`·`ONSITE`·`VISIT`), `RANK`(순위 `1`·`2`·`3`·`1_PRIORITY`·`1_GENERAL`), `INCOME`(소득 구간 `LE50`·`50TO70` 등). `values`가 둘 이상이면 그중 하나에 해당하는 사람의 일정이다. 모두에게 같으면 `[]`. 그 밖의 키·값은 FE가 표시하지 않는다 |

접수 줄의 「오늘 17:00 마감」은 FE가 `asOf`로 만든다. 다른 이벤트에는 D-day를 붙이지 않는다.

### A16 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| `APPLY` 외 이벤트 코드 목록 | `AI(추출)` |
| `timeQualifier`를 구조로 줄 수 있는지, 원문 문구로만 줄지 | `AI·BE` |
| 일정 패턴 채우는 시점(-183 R3) | `AI` |

### 07-6 전체 일정(-243)

신청 상세(07-6)의 「전체 일정」도 이 API를 그대로 쓴다. 신청 기록용 일정 API는 따로 두지 않는다.

- B3의 `noticeId`와 `track.trackId`로 부른다. `track`이 `null`이면 `trackId` 없이 부르고, 이벤트마다 오는 `trackId`로 신청 구분별 일정을 함께 보인다. `noticeId`가 `null`(직접 입력)이면 부르지 않는다
- 날짜 상태 문구는 FE가 만든다. `FIXED`는 「MM.DD (D-n)」이고 D-n은 `asOf`로 계산한다(07-6에서는 접수 외 이벤트에도 붙인다). `TBD`·`INDIVIDUAL_NOTICE`는 `sourceText`가 있으면 그것(「2027. 2월 ~ 3월 예정」), 없으면 「추후 공지」·「개별 안내」이며 날짜를 만들지 않는다
- 정정되면 현재 버전의 일정만 오므로 옛 일정은 보이지 않는다. 공고가 취소(A14 `canceled: true`)면 07-6은 전체 일정을 부르지 않는다. B17도 이때 공고 행동·기한을 내리지 않는다(-254 달력과 같은 기준)

### BE 구현(-299)

- 순서는 추출 `source_order`(공고 기재 순서)
- `sourceText`: `FIXED`가 아닌 일정에만 `notice_schedule.payload_json.source_text`를 넘긴다. 빈 문자열·`FIXED`면 `null`이다(-613). 추출은 달까지만 있는 일정(「2027. 2월 ~ 3월 예정」)을 `TBD`와 이 칸으로 낸다
- `timeQualifier`·`condition`: BE가 읽기 전까지 `null`이다. 추출 일정에 칸을 더했다(-411). `notice_schedule.payload_json`의 `time_qualifier`(`AFTER`·`BEFORE`)·`source_text`·`condition`이고, 원문에 없거나 -411 이전 차수인 행에는 키가 없거나 `null`이다
- `recruitGroup`: A15와 같은 규칙(모집 구분이 하나면 `null`)
- `appliesIf`: `payload_json.applies_if_key`(예: `CHANNEL=ONLINE,RANK=1`)를 쉼표로 자르고, `=`가 없는 조각은 앞 키의 값으로 붙인다(`INCOME=50TO70,RANK=1,2,3` → `INCOME [50TO70]`, `RANK [1,2,3]`). `ALL`·빈 값이면 `[]`(-617)
- FE 「전체 일정」(-617): `CHANNEL` 무리(인터넷·현장·방문)가 둘 이상이면 신청 방법 탭으로 나누고, `RANK`·`INCOME`은 일정 이름 옆 배지로 붙인다

---

> **임대조건 · 계산** · 임대조건 표와 보증금 전환·전세임대 예상 금액 계산을 다룬다.

## A17 임대조건

### Endpoint

```javascript
GET /notices/{noticeId}/rent-conditions?recruitUnitId={recruitUnitId}&trackId={trackId}
```

### 역할

주택 상세 「주택형별 임대 조건」(단지형), 호별형 주택 목록, 물색형 지원 한도 카드(NTC-05, BE -299 9·10번). 항상 현재 공고 버전 기준. 로그인 필요.

| 파라미터 | 타입 | 설명 |
| --- | --- | --- |
| `recruitUnitId` | string | 모집단위(A15에서 고른 단지). 없으면 공고 전체 행(물색형처럼 공고 단위 조건) |
| `trackId` | string | 신청 구분. 주면 그 신청 구분에 공급 배정이 있는 행과 신청 구분을 가리지 않는 행만. 없으면 전체 |

### Response

```json
{
  "noticeId": "notice-gh-happy-waitlist",
  "noticeDate": "2026-10-16",
  "recruitUnitId": "ru-dasan-a3",
  "trackId": "track-youth",
  "supplyFrame": "COMPLEX",
  "rows": [
    {
      "rentConditionId": "rc-dasan-26a",
      "attachKind": "HOUSE_TYPE",
      "houseType": "26A",
      "houseTypeKey": "26A",
      "house": null,
      "trackId": null,
      "condition": null,
      "rentStructure": "DEPOSIT_MONTHLY",
      "valueStatus": "PRESENT",
      "exclusiveAreaM2": 26.0,
      "deposit": 31200000,
      "monthlyRent": 120000,
      "depositBreakdown": { "downPayment": 6240000, "balance": 24960000 },
      "maxConversion": { "deposit": 46800000, "monthlyRent": 42000 },
      "installmentInitial": null,
      "marketRateRatio": null,
      "leaseTerm": { "initialYears": 2, "renewals": 2, "maxYears": 6, "note": "자녀가 있으면 최대 10년" },
      "units": { "track": 30, "total": 40 },
      "amountBasisDate": "2026-10-16",
      "amountBasisNote": "계약 시점 주변 시세를 반영해 변경될 수 있음",
      "conversionAvailable": true,
      "evidenceCount": 1
    }
  ],
  "lookupTables": []
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `noticeDate` | `DB` | 공고일. 화면 「공고일 2026.10.16」. 행마다 `amountBasisDate`가 따로 있다 |
| `supplyFrame` | `DB` | A14와 같다(`COMPLEX` · `UNIT` · `SEARCH`). 표 모양을 정한다 |
| `rows[]` | `DB/BE` | 임대조건 행(`housing.rental_terms`, 추출 `rent_condition`). 아래 |
| `lookupTables[]` | `DB` | 물색형만. 아래 「물색형」 |

---

### `rows[]`

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `rentConditionId` | `DB` | 행 ID. A18에 넘긴다 |
| `attachKind` | `DB` | 붙는 곳 `HOUSE_TYPE`(단지형 주택형) · `HOUSE`(호별형 주택) · `RECRUIT_UNIT` · `NOTICE` |
| `houseType` | `DB` | 주택형 원문(예: 26A). 단지형 |
| `houseTypeKey` | `AI` | 저장된 주택형 키(-799). AI가 LH 공급 주택형에 맞춘 행만 있다. 공고 단위 행은 그 주택형이 있는 단지마다 이어져 있어 요청 모집단위가 이어진 단지(A15 `complexIndex`)의 키이고, 단지를 모르면 이은 키가 모두 같을 때만 온다. 없으면 `null` |
| `house` | `DB` | 호별형 주택 `{houseId, address, buildingName, dong, ho}`(`recruitment_unit.houses_json`). 그 밖은 `null` |
| `trackId` | `DB` | 신청 구분별 금액일 때만. 아니면 `null` |
| `condition` | `DB/BE` | 적용 대상 조건. 전원이면 `null`. 아래 |
| `rentStructure` | `DB` | `DEPOSIT_MONTHLY` · `JEONSE` · `INSTALLMENT` · `SUPPORT_LIMIT` |
| `valueStatus` | `DB` | 값 상태 5종(추출 코드 그대로). 아래 표 |
| `exclusiveAreaM2` | `DB` | 전용면적 ㎡, 공고 표기 그대로. FE가 소수 둘째 자리와 「약 ○평」(÷3.3058)을 만든다. 물색형은 `null` |
| `deposit` · `monthlyRent` | `DB` | 기본 보증금·기본 월임대료(원 정수). 천 원 단위 공고도 원으로 환산된 값. 값이 없으면 `null`(0으로 채우지 않음) |
| `depositBreakdown` | `DB` | 계약금·잔금 `{downPayment, balance}`. 없으면 `null` |
| `maxConversion` | `DB` | 공고 표의 「최대 전환 시」 `{deposit, monthlyRent}`(증액 끝). 없으면 `null`. -754 전 추출은 감액 끝이 들어 있을 수 있다 |
| `minConversion` | `DB` | 감액 끝 「최대 전환 시」 `{deposit, monthlyRent}`(-755, -754 추출부터). 없으면 `null` |
| `installmentInitial` | `DB` | 분납형 초기분납금 |
| `marketRateRatio` | `DB` | 시세 대비 비율 `{min, max, sourceText}`(예: 「시중 시세 40~50%」). 호별형에서 금액 대신 |
| `leaseTerm` | `DB` | 임대기간 `{initialYears, renewals, maxYears, note}`. 주택 상세 「최대 거주기간」 |
| `units` | `DB/BE` | 모집호수. `track` = 요청 `trackId`의 공급 호수, `total` = 이 주택형 전체(같은 `allocation_group_id`는 한 번). `trackId`가 없으면 `track: null`. 셀 수 없으면 `null` |
| `amountBasisDate` · `amountBasisNote` | `DB` | 금액 기준일(기본 공고일)과 원문 단서(「계약 시점에 변경될 수 있음」 등) |
| `conversionAvailable` | `BE` | 이 행으로 A18을 열 수 있는지(-299 10번). 전환 기준이 있고 기본 금액이 `PRESENT`일 때 `true` |
| `evidenceCount` | `DB/BE` | 근거 수. 근거 열기는 아래 「A17 추가 확인」 |

#### `condition`

```json
{
  "key": "INCOME=NONE",
  "appliesToMe": "UNKNOWN",
  "missingFields": [{ "field": "monthly_income", "relation": null }]
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `key` | `DB` | 추출 `applies_if_key`(예: `INCOME=NONE`, `RANK=1`, `RANK=2,3`). FE가 아는 키는 「소득이 없으면」처럼 표기하고, 모르는 키는 「조건에 따라 다름」 |
| `appliesToMe` | `AI·BE` | 내 판정 기록의 `applies` 값 `TRUE` · `FALSE` · `UNKNOWN`. 판정 기록이 없으면(`NOT_EVALUATED` · `NOT_SUPPORTED` 등) `null` |
| `missingFields` | `AI·BE` | `UNKNOWN`일 때 모르는 칸. A3 `missingFields`와 같은 모양 |

#### 값 상태 `valueStatus`

추출 `value_status` 코드를 그대로 쓴다. A15 `rentStatus`와 같은 값이다.

| 값 | 뜻 | FE 예 |
| --- | --- | --- |
| `PRESENT` | 값 있음 | 금액 표시 |
| `NOT_APPLICABLE` | 해당 없음(구조상 없음, 예: 물색형 면적) | 「해당 없음」 |
| `NOT_STATED` | 공고 미기재 | 「공고 미기재」 + 「공고문에 금액이 없어요. 공급기관에 확인해 주세요.」 |
| `INDIVIDUAL_NOTICE` | 추후 개별 안내(예: 「계약 체결 시 별도 안내」) | 「추후 개별 안내」 |
| `UNVERIFIED` | 미확인(추출 실패·주택목록 PDF 등) | 「확인 중」 + 원문 링크 |

#### 정렬

1. `condition.appliesToMe`: `TRUE` → `null` · `UNKNOWN` → `FALSE`
2. 공고 표 순서(주택형·주택 원문 순서)

`FALSE` 행도 내리고 FE가 접어서 보여 준다. 판정 기록이 없으면 모든 행이 조건과 함께 보인다(기획 「모르면 모든 행 + 조건 표시」).

#### 물색형 `lookupTables[]`

물색형은 행 하나(`SUPPORT_LIMIT`, 금액 `null`)와 공고의 한도·부담·금리 표를 함께 준다.

```json
{
  "tableKind": "SUPPORT_LIMIT",
  "sourceLabel": "지역별 전세금 지원 한도",
  "axes": [
    { "name": "region_class", "values": ["CAPITAL", "METRO", "OTHER"] },
    { "name": "household_size", "values": [1, 2, 3] }
  ],
  "cells": { "CAPITAL|1": 120000000, "CAPITAL|2": 130000000 },
  "unit": "KRW",
  "evidenceCount": 1
}
```

`tableKind`: `SUPPORT_LIMIT`(지원 한도) · `SELF_PAYMENT`(본인 부담) · `LEASE_INTEREST_RATE`(임대료 금리). 축 이름·셀 키는 추출 `lookup_table` 그대로. 다른 공급 틀이면 빈 배열.

---

### 빈 값

| 경우 | 응답 | FE |
| --- | --- | --- |
| 행이 하나도 없음 | `rows: []` | 「임대 조건을 확인하지 못했어요」 + 공고 원문 |
| 금액 없음 | `valueStatus` ≠ `PRESENT`, `deposit` · `monthlyRent: null` | 값 상태 문구 |
| 면적 없음 | `exclusiveAreaM2: null` | 면적 줄 생략 |
| 모집호수 모름 | `units: null` | 모집호수 줄 생략 |
| 판정 기록 없음 | 모든 `condition.appliesToMe: null` | 조건과 함께 모든 행 |

### 화면·기획과 다르게 정한 것

| 항목 | Figma·FE | 기획·BE | 정한 것 |
| --- | --- | --- | --- |
| 모집호수 | 「청년 30호 · 전체 40호」 | 단지형 「공급 세대수(계층별 호수)」 | `units {track, total}` |
| 적용 대상 조건 표기 | — | 「소득 있으면 / 없으면」 | 조건 원문 칸이 없어 `applies_if_key`를 FE가 표기로 바꾼다 |
| 공급 정보(최대 거주기간·입주 예정·전체 모집호수) | 주택 상세 표 | — | 최대 거주기간 = `leaseTerm`, 입주 예정 = A16 `MOVE_IN`, 전체 모집호수 = A15 `houseCount` |
| 평면도·위치 지도 | 있음 | 평면도는 A30(-628), 단지 위치 지도는 A28(-505) | 주택 상세 「평면도」 칸(-628). 1차 제외(-198)를 풀었다 |

### A17 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| 「공고문 근거 · 8쪽」을 열 방법. A8 `subjectType`에 `RENT_CONDITION`(A17 행)·`CONVERSION_RULE`(A18 방향)을 더할지 | `BE + FE` |
| `appliesToMe`는 판정 기록 context의 `applies`를 읽는다. 판정 기록이 없거나 이전 버전 기록이면 `null`로 둘지 | `BE` |
| 물색형 `lookupTables`는 `lookup_table`을 읽는다. -299의 「판정용 규칙(lookup_table)은 Java가 읽지 않는다」와 맞는지(화면용 SUPPORT_LIMIT·SELF_PAYMENT·LEASE_INTEREST_RATE만) | `BE` |
| `applies_if_key` 키 목록(FE 표기용) | `AI(추출)` |
| `supply_allocation.house_type`과 `rent_condition.house_type` 문자열이 같은 형식인지(`units` 연결) | `AI(추출) + BE` |
| 단지형 전용면적은 `rental_terms.payload_json.exclusive_area_m2`, 호별형은 `houses_json[].exclusive_area_m2`. 실제 데이터에 채워졌는지 | `AI(추출)` |

### BE 구현(-299)

- `recruitUnitId`: 주면 그 모집단위 행 + 공고 단위 행(`attachKind: NOTICE`, 모든 모집단위에 적용), 안 주면 공고의 모든 행
- `trackId`: 행의 `trackId`가 그 신청 구분이거나, 신청 구분 없는 행 중 그 신청 구분 배정이 같은 모집단위(또는 공고 단위)에 있는 행. 공고 단위 행은 늘 남긴다. 공고 차수에 공급 배정이 하나도 없으면 신청 구분 없는 행은 모두 남긴다(-685)
- `appliesToMe`(위 추가 확인 2행): 그 회원의 판정 기록 중 **현재 공고 버전·현재 규칙 차수**로 만든 가장 최근 기록의 `applies`(`object = RENT_CONDITION`). 판정 기록이 없거나 이전 버전 기록뿐이면 `null`. 그 기록 뒤 프로필을 고쳐 A1이 재판정을 요구해도 A2로 다시 판정하기 전까지는 이 기록 값이다. 기록에 그 행이 없으면 `null`
- 판정 엔진 `applies`(-386): 행에 조건식(`applies_if`)이 있으면 그것으로 계산한다. 없으면 키를 읽는다. `RANK=…`은 그 신청 구분의 기준 순위(신청서에서 고른 순위 → 예상 순위)가 목록 안이면 `TRUE`, 모르면 `UNKNOWN` + `missingFields: [{field: "rank"}]`. `INCOME=PRESENT`·`INCOME=NONE`은 본인 월소득(`monthly_income`)이 0보다 크면 PRESENT, 0이면 NONE, 없거나 모르면 `UNKNOWN` + `monthly_income`. `ALL`과 그 밖의 키(`OWNER=…` 등 사람 조건이 아닌 키·모르는 키)는 엔진이 싣지 않아 `null`이다
- `lookupTables`(위 추가 확인 3행): 화면용 세 종류만 읽는다. 판정용 소득·자산 기준표(`INCOME_THRESHOLD` 등)는 내리지 않는다
- `units`(위 추가 확인 5행): 같은 모집단위·같은 주택형 문자열의 공급 배정만 잇는다. 다르면 `null`. SH 샘플은 임대조건 「29」·배정 「29S」로 달라 `null`이다
- 전용면적(위 추가 확인 6행): 샘플 3건은 비어 있어 `null`이다
- `conversionAvailable`: 추출 `conversion_rule.applies_to`가 공고(그 공고 버전)·그 모집단위·그 주택형 중 하나를 가리키고 `valueStatus = PRESENT`. 방향별 기준이 다 있는지(A18 `RULE_INCOMPLETE`)는 보지 않는다
- `evidenceCount`: 행은 `evidence_link` 수, 기준표는 그 표의 `evidence_clause_ids` 수

---

## A18 보증금 전환

### Endpoint

```javascript
GET /notices/{noticeId}/rent-conditions/{rentConditionId}/conversion
```

### 역할

주택 상세 「보증금 전환」(주택형 칩 → 보증금 슬라이더·직접 입력 → 월 임대료)(NTC-06, BE -381). 로그인 필요.

입력값을 서버에 보내지 않는다. 서버가 공고 기준으로 고를 수 있는 보증금 단계와 그때 월임대료를 모두 계산해 내리고, FE는 고른 단계를 보여 준다. 저장하지 않고, 슬라이더를 움직일 때마다 부르지 않는다.

### Response

```json
{
  "rentConditionId": "rc-dasan-26a",
  "houseType": "26A",
  "noticeDate": "2026-10-16",
  "state": "AVAILABLE",
  "base": { "deposit": 31200000, "monthlyRent": 120000 },
  "directions": [
    {
      "direction": "DEPOSIT_INCREASE",
      "annualRate": 0.06,
      "stepAmount": 1000000,
      "limit": { "kind": "TABLE", "value": 46800000 },
      "rentFloor": null,
      "restricted": false,
      "formulaText": null,
      "rounding": "FLOOR_WON",
      "evidenceCount": 1
    },
    {
      "direction": "DEPOSIT_DECREASE",
      "annualRate": 0.035,
      "stepAmount": 1000000,
      "limit": { "kind": "TABLE", "value": 20800000 },
      "rentFloor": null,
      "restricted": false,
      "formulaText": null,
      "rounding": "FLOOR_WON",
      "evidenceCount": 1
    }
  ],
  "steps": [
    { "deposit": 20800000, "monthlyRent": 150333 },
    { "deposit": 31200000, "monthlyRent": 120000 },
    { "deposit": 46800000, "monthlyRent": 42000 }
  ],
  "incompleteDirections": []
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `state` | `BE` | 아래 표. `AVAILABLE`이 아니면 `directions` · `steps`는 빈 배열 |
| `incompleteDirections` | `BE` | 규칙은 있지만 확정하지 못한 방향 코드(-755). 그 방향은 `directions`에서 빠지고 다른 방향은 그대로 보인다. 없으면 빈 배열. FE는 「감액 전환은 공고문에서 확인」처럼 안내할 수 있다 |
| `base` | `DB` | 기본 보증금·월임대료(A17 행과 같음) |
| `directions[]` | `DB` | 방향별 기준(추출 `conversion_rule`). 기준이 없는 방향은 빠진다 |
| `directions[].conversionRuleId` | `DB` | 추출 전환 규칙 ID. A8 `subjectType=CONVERSION_RULE`의 `subjectId` |
| `directions[].direction` | `DB` | `DEPOSIT_INCREASE`(보증금 증액·월임대료 감액) · `DEPOSIT_DECREASE`(보증금 감액·월임대료 증액) |
| `directions[].annualRate` | `DB` | 연 이율(0.06 = 6%). FE 「전환율 연 6.0%」는 방향별로 |
| `directions[].stepAmount` | `DB` | 조정 단위(원). FE 「100만 원 단위」 |
| `directions[].limit` | `DB` | 한도 `{kind, value}`. `TABLE`이면 그 방향의 공고 표 끝점(원, -755), `RATIO_OF_RENT` · `MONTHS_OF_RENT` · `RATIO_OF_DEPOSIT`이면 비율·개월 수 |
| `directions[].rentFloor` | `DB` | 월임대료 하한기준액 |
| `directions[].restricted` | `BE` | 이 방향을 못 쓰는 대상이 있다(`target_restriction`). FE는 「보증금 완화제도 적용자는 증액만 가능」 같은 안내를 근거와 함께 붙인다. 나에게 해당하는지는 판단하지 않는다 |
| `directions[].formulaText` | `DB` | 공고 산식 원문. 있으면 FE가 그대로 보여 준다 |
| `directions[].rounding` | `DB` | 절사 기준. 공고에 없으면 `FLOOR_WON`(원 미만 절사). FE 고지 「예상 금액이며 실제 금액과 몇십 원 차이 날 수 있어요」 |
| `steps[]` | `BE` | 고를 수 있는 보증금(원)과 그때 예상 월임대료(원). 보증금 오름차순, 기본 금액 포함. 첫 항목·끝 항목이 슬라이더 최소·최대. 한도·하한을 넘는 단계는 넣지 않는다. 공고 표 끝점에 닿은 단계는 표의 월임대료를 쓴다(-755) |

FE: 「100만 원 올리면 월 5천 원 줄어요」, 「기본보다 월 7만 8천 원 줄었어요」는 `steps`와 `base`의 차로 만든다. 직접 입력은 가장 가까운 단계로 맞추고, 범위 밖이면 끝 단계로 고정하고 「공고 한도를 넘어요」를 보인다.

### `state`

| 값 | 조건 | FE |
| --- | --- | --- |
| `AVAILABLE` | 기준 있음 + 방향별 이율·단위·한도 있음 + 기본 금액 `PRESENT` | 계산기 |
| `NO_RULE` | 공고에 전환 규정이 없음(`conversion_rule` 없음) | 「44B는 공고문에 전환 조건이 없어요」 |
| `RULE_INCOMPLETE` | 규정은 있으나 이율·단위·한도 중 하나라도 없음 | 「전환 기준을 확인하지 못했어요」 |
| `NO_BASE_AMOUNT` | 기본 보증금·월임대료가 `PRESENT`가 아님(공고 미기재, 호별형 주택 금액 없음) | 「공고 미기재 · 공급기관에 확인해 주세요」 |

### 계산 (BE)

기획 NTC-06 순서: 단위 맞춤 → 금액 한도(공고 표 「최대 전환 시」) → 산식 → 규칙 한도(60% · 24개월분 · 하한기준액) → 절사.

- 증액: 월임대료 = 기본 월임대료 − 증액분 × 증액 이율 ÷ 12
- 감액: 월임대료 = 기본 월임대료 + 감액분 × 감액 이율 ÷ 12
- 검증: 매입 300만 원 증액 → 월 15,000원 감소, 300만 원 감액 → 월 8,750원 증가. 건설은 `steps` 끝점 월임대료가 공고 표 `maxConversion.monthlyRent`와 원 단위까지 같아야 한다

### BE 구현 계약(-381)

- 응답은 공통 `ApiResponse.data` 안에 들어간다. 없는 공고는 `404 NOTICE_NOT_FOUND`, 현재 공고·차수에 없는 임대조건은 `404 RENT_CONDITION_NOT_FOUND`다. 로그인하지 않으면 `401`이다.
- 상태 우선순위는 `NO_BASE_AMOUNT` → `NO_RULE` → `RULE_INCOMPLETE` → `AVAILABLE`다. 기본금액이 PRESENT여도 deposit·monthlyRent 중 하나가 null이면 NO_BASE_AMOUNT다. 이때 base는 null이다. 공고일을 확인하지 못했으면 noticeDate도 null이다.
- 적용 범위는 현재 공고 버전의 NOTICE·해당 모집단위·주택형만 인정한다. 같은 방향은 임대조건 applies_if_key와 일치하는 대상 조건을 ALL보다 우선하며, 이어 HOUSE_TYPE → RECRUIT_UNIT → NOTICE 순이다. 동순위 후보가 여러 개거나 대상 조건을 확정하지 못하면 RULE_INCOMPLETE다. 개인 판정을 호출하지 않는다.
- 존재하지 않는 방향은 생략한다. 방향마다 따로 계산해, 필수값이 누락되거나 기준을 해석하지 못하거나 동순위 후보가 여럿인 방향은 `incompleteDirections`에 넣고 다른 방향은 보인다. 모든 방향을 확정하지 못하면 RULE_INCOMPLETE다(-755. 그 전에는 한 방향만 실패해도 전체 RULE_INCOMPLETE).
- 비율 규정과 같은 방향의 공고 표 끝점이 함께 있으면 두 한도를 모두 적용한다.
- TABLE은 해당 행의 그 방향 끝점을 쓴다(-755, `ConversionEndpoints`). 행의 `max_conversion_deposit`·`min_conversion_deposit` 중 기본 보증금보다 큰 것이 증액 끝, 작은 것이 감액 끝이다(-754 전 추출은 끝점 한 칸에 두 방향이 섞여 있어 칸 이름이 아니라 크기로 나눈다). 그 방향 끝점이 없으면 숫자 TABLE.value만 사용할 수 있고, 표 조항 ID만 있으면 그 방향은 확정하지 못한다. 공개 limit.value는 해석한 보증금 끝점(숫자)이다.
- RATIO_OF_RENT는 기본 월임대료 × 비율에 해당하는 월 감소액을 이율로 보증금 증액 한도로 환산한다. MONTHS_OF_RENT는 기본 월임대료 × 개월 수, RATIO_OF_DEPOSIT는 기본 보증금 × 비율을 조정액 한도로 사용한다. 비율은 0 초과 1 이하, 개월 수·이율·단위는 양수여야 한다.
- 증액은 rentFloor(없으면 0) 아래로 월임대료가 내려가지 않도록, 감액은 보증금이 0 미만이 되지 않도록 제한한다. 조정액은 원 단위까지 계산하고 단위 미정렬 끝점도 포함한다. 기본 단계는 A17 금액 그대로다.
- 지원하는 절사 코드는 FLOOR_WON·ROUND_WON이다. ROUND_WON은 최종 월임대료에서 원 미만 사사오입한다. 누락·빈 값·NOT_STATED는 FLOOR_WON이며, 그 외 미확인 문자열은 RULE_INCOMPLETE다. 10원·100원 단위 등 원문 패턴은 AI 담당자 확인 후 목록을 확장해야 한다.
- formulaText는 실행하지 않는다. target_restriction이 있으면 restricted=true다. evidenceCount는 추출 evidence_clause_ids의 중복을 제거한 수이며, 같은 ID로 A8 근거를 조회한다.

### 화면·기획과 다르게 정한 것

| 항목 | Figma·FE | 기획·BE | 정한 것 |
| --- | --- | --- | --- |
| 계산 방식 | 슬라이더·직접 입력, 결과 즉시 | -314·-345 「보증금 입력 → 계산 API」 | 서버가 단계별 결과(`steps`)를 한 번에 내린다. 계산은 BE, FE에 산식 없음 |
| 전환율 표시 | 「전환율 연 6.0%」 하나 | 방향별 이율(증액 6% · 감액 3.5%) | 방향별로 보인다 |
| 「계약할 때 신청해요」 | 안내 문구 | 데이터 없음 | FE 고정 문구 또는 `formulaText`. 공고마다 다르면 뺀다 |

### A18 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| 전환 기준 추출(-286)은 완료. 저장 위치는 `notice_revision.supporting_objects_json`의 `conversion_rule`(별도 테이블 아님) | `AI(추출)` |
| `target_restriction`은 판정 엔진 `applies` 대상(RENT_CONDITION · SCHEDULE_ITEM)에 없다. 나에게 해당하는지 보이려면 엔진에 CONVERSION_RULE을 더해야 한다. 1차는 안내만 | `AI(판정)` |
| `formula_text`는 원문이라 실행하지 않는다. 기본 산식으로 계산하고, 건설 공고는 끝점이 공고 표 `max_conversion_*`와 맞는지 테스트로 확인 | `BE` |
| `rounding` 원문 패턴(「10원 미만 절사」 등)을 코드로 옮길 목록 | `BE + AI` |

---

## A19 전세임대 예상 금액

### Endpoint

```javascript
GET /notices/{noticeId}/jeonse-estimate
    ?trackId={trackId}
    &regionClass={regionClass}
    &householdSize={householdSize}
    &jeonseAmount={jeonseAmount}
```

### 역할

물색형(전세임대)에서 구한 집 전세금을 넣으면 지원 한도·지원 금액·본인 부담·예상 월임대료를 공고 산식으로 계산한다(NTC-06 결정 25, BE -314 1절). 보증금 전환 산식(A18)을 쓰지 않는다. 입력값은 저장하지 않는다. 로그인 필요.

**API를 먼저 만들고 화면은 나중에 붙인다(11/02). Figma에 아직 화면이 없다.**

| 파라미터 | 타입 | 설명 |
| --- | --- | --- |
| `trackId` | string | 신청 구분(본인 부담 기준이 신청 구분마다 다름) |
| `regionClass` | string | 지원 한도 표의 지역 축 값(A17 `lookupTables` 축 값, 예: `CAPITAL`) |
| `householdSize` | int | 가구원 수 |
| `jeonseAmount` | int | 전세금(원) |

### Response

```json
{
  "state": "AVAILABLE",
  "supportLimit": 130000000,
  "supportAmount": 130000000,
  "selfPayment": 20000000,
  "interestRate": 0.012,
  "monthlyRent": 130000,
  "rounding": "FLOOR_10_WON",
  "evidenceCount": 3
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `state` | `BE` | `AVAILABLE` / `CRITERIA_MISSING`(산식·한도·이율 중 하나라도 없음 → FE 「기준 미확인」). `CRITERIA_MISSING`이면 금액 칸은 `null` |
| `supportLimit` | `DB` | 지역·가구원 수 지원 한도(원) |
| `supportAmount` | `BE` | 실제 지원 금액(원) |
| `selfPayment` | `BE` | 본인 부담 보증금(원). 한도를 넘는 금액 포함 |
| `interestRate` | `DB` | 적용 금리(지원금 규모별 금리 + 우대금리) |
| `monthlyRent` | `BE` | 예상 월임대료(원) |
| `rounding` | `DB` | 절사 기준(예: 10원 미만 절사) |
| `evidenceCount` | `DB/BE` | 근거 수 |

FE는 「공고 산식 기준 · 예상 금액」을 붙인다.

### BE 구현 범위(-314)

- 실제 경로는 `/api/notices/{noticeId}/jeonse-estimate`, 응답은 `ApiResponse.data` 안에 들어간다. 로그인하지 않으면 401, 없는 공고는 404 `NOTICE_NOT_FOUND`다.
- Query 4개는 필수다. `householdSize`·`jeonseAmount`는 양수이며 금액은 long 원 단위다. 문법/타입/양수 검증 실패는 400이다.
- 현재 공고 버전·공개 규칙 차수의 SEARCH 데이터만 계산한다. 현재 차수에 없는 신청 구분, 표에 없는 지역·가구원 수, 모호한 중복 기준은 200 `CRITERIA_MISSING`이다. 이때 금액·금리·절사 필드는 null, 근거 수는 0이다.
- 신청 구분의 `natural_key` 경로와 같은 기준표만 사용한다. 임대조건은 공고 공통 또는 모집단위 `natural_key` 지역이 regionClass와 같은 행 중 신청 구분이 같거나 공통이고 `applies_if_key=ALL`, `value_status=PRESENT`, `rent_structure=SUPPORT_LIMIT`인 단일 행이다.
- 지역 값은 실제 추출 축 그대로 쓴다. `region`/`region_class`, `occupants`/`household_size`, `support_amount`, `track_id`/`apply_track_id` 축을 지원한다. 샘플의 기타 도 지역은 `PROVINCE`이며 `OTHER`로 바꾸지 않는다. `n+`는 n 이상, 금리 구간 `a-b`는 a 초과 b 이하(샘플 원문 기준)다.
- 기본 본인 부담은 임대조건 `deposit`, KRW 단위 `SELF_PAYMENT` 표가 있으면 그 값을 사용한다. 지원 원금 = min(지원 한도, 전세금 − 기본 본인 부담), 최종 본인 부담 = 전세금 − 지원 원금이다. 금리는 `percent` 단위 표에서 지원 원금 구간으로 고른다.
- 현재 지원 산식은 `amount_basis_note`에 적힌 `(전세보증금 - 임대보증금) × 연이율 ÷ 12` 형식이다. 설명 문자열을 코드로 실행하지 않는다. 지원 원금 × 연이율 ÷ 12를 십진수로 계산한 뒤 최종 월 금액에만 절사를 적용한다.
- 절사 기준도 `amount_basis_note`에서 읽는다. 원/10원/100원 미만 절사 또는 원 미만 반올림과 대응 코드 `FLOOR_WON`·`FLOOR_10_WON`·`FLOOR_100_WON`·`ROUND_WON`을 지원한다. 누락이면 임의 기본값을 쓰지 않는다. 미지원 산식·단위·축·별도 우대 조건도 `CRITERIA_MISSING`이다.
- 근거 수는 사용한 기준표의 근거 ID와 임대조건 `evidence_link`의 근거 ID를 합쳐 중복을 제거한다. 입력·결과는 저장하지 않는다.
- 실제 청년 전세임대 샘플에는 절사 기재가 없어 `CRITERIA_MISSING`이다. 절사 기준을 보충한 가상 데이터로 정상 계산을 검증하며, 실제 공고 원 단위 대조와 별도 우대 조건 계산은 아직 완료하지 않았다.

### A19 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| 화면(Figma)과 FE 티켓. FE -198은 이 계산을 이번 범위에서 뺐다 | `FE` |
| 지역 축 값은 `CAPITAL`·`METRO`·`PROVINCE`다(AI -395). 우대금리는 입력이 없어 기본 금리로 계산하고 근거만 `OTHER` 표에 남긴다. 청년 1순위 실제 부담보다 높게 나오므로 화면에 「우대금리 미반영」 안내가 필요하다 | `AI(추출) + BE + FE` |
| 본인 부담이 비율인 공고(든든 "전세보증금의 20%")는 임대조건에 금액이 없어 `CRITERIA_MISSING`이다. 계산하려면 BE 변경이 필요하다 | `BE` |
| 검수한 공고 예시와 원 단위까지 맞는지(-314 완료 기준) | `BE` |

---

> **홈** · 내게 맞는 공고 건수, 공고 일정 달력과 진행 중 신청 기록 카드를 다룬다. 호출 구성은 위 「홈 호출 구성」 참고.

---

> **홈** · 내게 맞는 공고 건수, 공고 일정 달력과 진행 중 신청 기록 카드를 다룬다. 호출 구성은 [홈 호출 구성](#홈-호출-구성) 참고.

## A20 홈 공고 건수

### Endpoint

```javascript
GET /me/home/notice-counts
```

### 역할

홈 「내게 맞는 공고」의 「접수 전」·「접수 중」·「마감」 세 칸(NTC-03). 칸을 누르면 01 공고 목록을 같은 조건(`receiptStatus`·`region`)으로 연다. 로그인 필요. 최초 A20 구현은 -247, 마감 건수 추가는 -389.

### Request — Query

| 파라미터 | 타입 | 설명 |
| --- | --- | --- |
| `region` | string, 여러 개 | 5자리 법정동 기준 지역 코드. 같은 키 반복(OR). 예: `?region=11110&region=41110`. 생략하면 전국. 이름·ALL·빈 값·미등록 코드는 400 |

### Response

```json
{
  "upcomingCount": 5,
  "openCount": 12,
  "closedCount": 3
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `upcomingCount` | `BE` | 접수 상태 `UPCOMING`(접수 예정) 공고 수 → 화면 「접수 전」 |
| `openCount` | `BE` | 접수 상태 `OPEN`(접수 중) 공고 수 → 화면 「접수 중」 |
| `closedCount` | `BE` | 접수 상태 `CLOSED`(마감) 공고 수. 마감 후 30일 안의 공고만 센다(A11 노출 범위) → 화면 「마감」 |

- 세는 규칙은 A11과 같다(노출 범위·접수 상태 계산·지역 필터, 지역 제한이 없는 공고는 어떤 지역에도 셈). 세 칸의 숫자는 각각 같은 `receiptStatus`·`region`을 사용한 01 목록 `totalCount`와 같다. 마감 공고는 마감 후 30일까지만 노출한다
- 종합 결과로 거르지 않는다. 판정 처리 상태(`NOT_EVALUATED`·`UPDATING` 등)와 상관없이 같은 값이다
- 0건이면 `0`. 조회 실패는 공통 오류(COM-04) → 세 칸 자리에 「다시 시도」. 0건으로 그리지 않는다

### 화면·기획과 다르게 정한 것

| 항목 | 화면(-195) | 기획·-247 | 정한 것 |
| --- | --- | --- | --- |
| 건수 칸 | 접수 전 · 접수 중 · 공급계획 | 지원 가능 · 정보 입력 필요 · 확인 필요 | 접수 예정·접수 중·마감 세 칸. 종합 결과로 세지 않는다 |
| 공급계획 칸 | 「3건 · 10월 기준」 | 어디서도 데이터·수집을 고려하지 않음 | 넣지 않음. 칸은 화면에서 뺀다 |
| 판정 처리 상태 변형(-195 완료 기준) | 없음 | 프로필 등록 전·갱신 중·분석 실패 | 건수 칸에는 없음. B1 카드의 예상 순위에만 반영 |
| 관심 지역 저장 | 화면 state | -351 서버 저장 | 기기 로컬 저장. `region`으로 보낸다. -351의 관심 지역 저장·조회 API는 쓰지 않는다 |

### A20 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| FE SQLite와 BE 사전의 자료 기준일·코드 형식을 맞춤. A20은 앞 5자리 문자열 사용 | `BE`(-353·-351) |

---

## A21 홈 공고 일정

### Endpoint

```javascript
GET /me/home/schedules?from={YYYY-MM-DD}&to={YYYY-MM-DD}
```

### 역할

홈 주간 달력의 점과, 날짜를 누르면 보이는 「접수 마감 · 경기행복주택」 줄(PRE-04). 처음에는 이번 주 일요일부터 4주를 부르고, 그 밖의 주로 넘기면 그 주를 다시 부른다. 로그인 필요. BE 티켓은 -374.

### Request — Query

| 파라미터 | 타입 | 설명 |
| --- | --- | --- |
| `from` | date | 시작일(포함) |
| `to` | date | 종료일(포함). 양 끝 포함 최대 31일. 역전·초과는 400(`INVALID_NOTICE_FILTER`) |
| `region` | string, 여러 개 | 5자리 법정동 기준 코드. 같은 키 반복(OR), 생략하면 전국. 이름·ALL·빈 값·미등록 코드는 400 |
| `includeOverlapping` | boolean | 기본 `false`. `true`면 기간이 `from`~`to`와 겹칠 때 시작·끝 점을 범위 밖이어도 원문 날짜로 낸다(-324). 일정 탭 한 달 달력이 범위를 통째로 걸친 기간(상시 접수 등)을 그리려고 쓴다. 홈도 관심 지역 공고를 접수 기간 내내 보이려고 쓴다(-669) |

### Response

```json
{
  "asOf": "2026-10-28T09:30:00+09:00",
  "from": "2026-10-25",
  "to": "2026-11-21",
  "events": [
    {
      "eventId": "notice-gh-happy:APPLY:END",
      "date": "2026-10-30",
      "time": "17:00",
      "event": "APPLY",
      "point": "END",
      "sourceLabel": "접수",
      "noticeId": "notice-gh-happy",
      "noticeTitle": "경기행복주택",
      "isMyApplication": false
    },
    {
      "eventId": "notice-lh-jeju:DOC_SUBMIT:END",
      "date": "2026-11-05",
      "time": null,
      "event": "DOC_SUBMIT",
      "point": "END",
      "sourceLabel": "서류 제출",
      "noticeId": "notice-lh-jeju",
      "noticeTitle": "제주 청년 매입임대",
      "isMyApplication": true
    }
  ]
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `asOf` | `BE` | 기준 시각(KST). A11과 같다. FE는 기기 시계 대신 이 날짜를 「오늘」로 쓴다(오늘 표시·처음 부를 주) |
| `from` · `to` | `BE` | 요청한 기간 그대로 |
| `events[]` | `DB/BE` | 날짜순 |
| `eventId` | `BE` | `{noticeId}:{일정 항목 id}:{START·END·DAY}`. 목록 key. 마지막 `:` 앞부분이 같은 두 점이 한 기간이다(-324, 일정 탭이 기간을 묶을 때 쓴다) |
| `date` · `time` | `DB` | 날짜와 원문 시각(없으면 `null`) |
| `event` | `DB` | A16과 같은 `notice_schedule.event` 코드. `APPLY` 외(`DOC_SUBMIT` 등)는 예시(A16 추가 확인) |
| `point` | `BE` | 기간 일정을 나눈 점. `START`(시작일) · `END`(종료일) · `null`(하루짜리). 접수기간은 「접수 시작」·「접수 마감」 두 점이 된다 |
| `sourceLabel` | `DB` | 원문 일정 표기. 모르는 `event` 코드면 FE가 이 값을 쓴다 |
| `noticeId` · `noticeTitle` | `DB` | 누르면 02 공고 상세. 제목은 A11처럼 「[정정공고]」를 뗀 현재 공고 버전 제목 |
| `isMyApplication` | `BE` | 내 진행 중 신청 기록이 걸린 공고의 일정인지 |

넣는 공고 일정(-374 확정):

- `region`에 맞는 접수 예정·접수 중 공고의 접수 시작·마감
- 진행 중 신청 기록이 걸린 공고의 모든 확정 일정(서류 제출·발표·계약 등). `region`과 상관없이 넣는다
- 날짜 상태가 `FIXED`인 일정만. 추후 공지(`TBD`)·개별 안내(`INDIVIDUAL_NOTICE`)는 달력에 찍지 않는다(-254와 같은 규칙)
- 기본은 `from`~`to` 안의 점만 낸다. `includeOverlapping=true`면 겹치는 기간의 시작·끝 점은 범위 밖 날짜여도 함께 낸다. 하루짜리 일정은 어느 쪽이든 범위 안일 때만 낸다
- 정정공고가 나오면 현재 공고 버전의 일정만

라벨(「접수 시작」·「접수 마감」·「서류 제출 마감」)은 FE가 `event`·`point`로 만든다.

진행 중 신청은 완료 여부가 false인 LINKED 기록이며 UNKNOWN·CONTRACTED를 포함한다. 공고 미연결 기록은 제외한다. 252와 공개 조회 계약을 공유하며, 252 전체 API 완료 전에도 개발·DB fixture 검증이 가능하다. 실제 신청 흐름 연결 후 통합 검증한다.

### 빈 값

| 경우 | 응답 | FE |
| --- | --- | --- |
| 기간 안 일정 없음 | `events: []` | 점 없는 달력 |
| 조회 실패 | 공통 오류(COM-04) | 달력 자리에 「다시 시도」. 빈 달력으로 그리지 않는다 |

### 화면·기획과 다르게 정한 것

| 항목 | 화면(-195) | 기획·-247 | 정한 것 |
| --- | --- | --- | --- |
| 스크랩만 보기 | 토글 있음 | 찜은 2차 | 넣지 않음. 토글은 화면에서 뺀다 |
| 달력 바로가기 여부 | 없음 | 07-2 바로가기 여부 | 넣지 않음 |

### A21 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| 달력 일정 범위는 -374 기준으로 확정. 관심 지역 공고는 접수만, 내 진행 중 신청 공고는 지역 무관 확정 일정 전부 | `BE` 구현 후 FE 공유 |

---

> **추가 질문** · 공고별 추가 질문 조회, 답 저장, 세대원 카드를 다룬다. **A22·A23은 구현했다(-309, 「A22·A23 BE 구현(-309)」). A24~A27은 -455에서 구현했다.** 기준: 2026-11-05 Figma 추가 질문, 질문 116개(검토 후보 7개 제외), 컬럼 카탈로그 상세 정리본 최종본(컬럼 200개), -392 11/04 결정. 범위 밖: 프로필 저장·조회(-281), 직접 확인할 사항(-418). 호출 흐름은 맨 앞 빠른 탐색에 있다

## A22 추가 질문 목록

### Endpoint

```text
GET /me/notices/{noticeId}/additional-questions
```

### 역할

저장된 판정 기록의 공고 단위 물을 칸(`fields_to_ask`)을 카탈로그 질문으로 바꿔 준다. 판정을 새로 실행하지 않는다.

- 엔진 물을 칸 `FIELD`·`MEMBER_FIELD`만 질문이 된다(-309).
- 계산 칼럼은 묻지 않는다. 엔진이 재료 칼럼을 물을 칸으로 낸다(-416).
- 결격 9개는 물을 칸에 없다. 카탈로그 질문이 없는 칸은 목록에서 빠지고 로그만 남긴다.
- 검토 후보 7개(Q05-3, Q10-1, Q17-3, Q20-1~4)는 나오지 않는다.
- 카탈로그 표시 조건으로 걸러진 칸은 질문만 빠지고 화면은 「정보 필요」다. 값은 저장하지 않는다.
- 값이 있거나 `NOT_APPLICABLE`인 칸은 나오지 않는다.
- `UNKNOWN`인 칸은 기본 목록에 나오지 않고, `questionIds`로 부르면 나온다.
- 뒤 질문이 있는 칸은 선행 답이 없으면 선행 질문이 대신 나온다.
- 카탈로그 담당 칸(`questionCode`·`label`·`title`·`reason`·`termHelp`·`target`·`saveScope`·`allowUnknown`·`checkGuide`·`inputType`·`fields[]`·`flow`)의 원본은 카탈로그 `questions[]`(1.1.0 -454, Q22 칼럼은 1.2.0 -456)다. 선택지(`options[]`)는 칼럼의 `options`·`option_labels`다. Q22는 같은 등본 묶음이면 `together.field_keys`, 따로 사는 가족이면 `field_keys`를 `fieldKey`로 내린다. 표시 조건은 `shown_when`(공고 지역 비교 `EQ_NOTICE_REGION` 포함)이고, 「BE 확인 필요」 40번(대상이 아닌 사람에게 나오는 질문)은 연속거주 시작일·장애 칸에 조건을 달아 답했다. -454가 원본과 다르게 정한 것: Q10-2 부모 수급 자격은 칼럼이 목록이라 `MULTI_CHOICE`, Q11-6 재당첨 감점 예외는 `YES_NO`(칼럼 BOOL), Q12-4 통보 순위는 `NUMBER`(칼럼 INT), Q21-6 거주 기간은 `LIST`(항목 `start_date`·`end_date`).

### Request

| 위치 | 필드 | 필수 | 설명 |
| --- | --- | --- | --- |
| Path | `noticeId` | 예 | 공고 ID |
| Query | `questionIds` | 아니요 | 반복 전달. 주면 그 질문만 준다. 줄의 `입력하기`로 열 때 쓴다 |

`questionIds`에 있는 질문이 이미 사라졌으면 응답에서 빠질 뿐 오류가 아니다. FE는 비어 있으면 「질문이 사라짐」 상태를 보여 준다.

### Response

```json
{
  "assessmentState": "JUDGED",
  "freshness": "CURRENT",
  "totalCount": 2,
  "questions": [
    {
      "questionId": "Q22-1:parents-together",
      "questionCode": "Q22-1",
      "label": "부모 월소득",
      "title": "같이 사는 부모님의 월평균 소득은 얼마인가요?",
      "reason": "두 분이면 합쳐서 적어 주세요.",
      "termHelp": null,
      "purpose": "ELIGIBILITY",
      "order": 3,
      "applyTrackIds": ["track-youth"],
      "target": "PARENT",
      "saveScope": "PROFILE",
      "allowUnknown": true,
      "checkGuide": { "text": "건강보험료 납부확인서", "url": null },
      "inputType": "AMOUNT",
      "fields": [
        {
          "fieldKey": "co_registered_parents_monthly_income",
          "label": "월평균 소득(세전)",
          "unit": "원",
          "placeholder": "0",
          "regionLevel": null,
          "options": [],
          "quickValues": [{ "label": "소득 없음", "value": 0 }]
        }
      ],
      "subjects": [
        { "subjectId": "parents-together", "relation": "PARENT", "label": "같이 사는 부모님", "child": null }
      ],
      "list": null,
      "flow": null,
      "currentAnswers": []
    }
  ]
}
```

| 필드 | 설명 |
| --- | --- |
| `assessmentState` | A1과 같은 값 |
| `freshness` | A1과 같은 값 |
| `totalCount` | 남은 질문 수. 사람별 질문은 한 사람당 한 건이다. `questionIds`를 줘도 공고 전체 기준이다 |
| `questions[]` | `order` 순서 |

| 상태 | 응답 |
| --- | --- |
| 현재 기준 판정 기록 있음 | `200 JUDGED` |
| 현재 기준 판정 기록 없음 | `404 ASSESSMENT_NOT_FOUND`. FE는 A2 뒤 다시 부른다 |
| 온보딩 전 | `200 NOT_EVALUATED`, `questions: []` |
| 판정을 열지 않은 상품 | `200 NOT_SUPPORTED`, `questions: []` |

### `questions[]`

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `questionId` | `BE` | 질문 인스턴스 ID. FE는 해석하지 않고 그대로 쓴다. 본인 질문은 코드와 같고(`Q06-1`), 사람별 질문은 `{코드}:{memberId}`다 |
| `questionCode` | `카탈로그` | 질문 코드. Figma 프레임 코드와 같다 |
| `label` | `카탈로그` | 목록에 쓰는 짧은 이름 |
| `title` | `카탈로그 + BE` | 시트 제목. `{시·도}`·`{공고 시·군}`·`{공고 지역}`·`{세대원}`은 BE가 실제 값으로 바꿔서 준다 |
| `reason` | `카탈로그 + BE` | 제목 아래 이유 문구. `{판정 조건}` 자리를 바꾼 최종 문장 |
| `termHelp` | `카탈로그` | 용어 설명. 없으면 `null`(13개 질문에만 있음) |
| `purpose` | `AI` | 엔진 목적 `TRACK_ID`·`ELIGIBILITY`·`RANK`·`POINTS` |
| `order` | `AI` | 엔진 순서. 높은 순위 조건이 앞이다 |
| `applyTrackIds` | `AI·BE` | 이 질문이 쓰이는 신청 구분 |
| `target` | `카탈로그` | 정보 대상 `SELF`·`SPOUSE`·`PARENT`·`CHILD`·`HOUSEHOLD_MEMBER`·`HOUSEHOLD`. 배지 앞 글자를 FE가 만든다. 한 칸에 여러 사람이 들어가는 질문도 카탈로그 대상을 그대로 내린다(부모 거주지는 `PARENT`) |
| `saveScope` | `카탈로그` | `PROFILE`(프로필에 저장) / `NOTICE_ONLY`(이 공고만). 머리말·배지·안내 문구를 FE가 고른다 |
| `allowUnknown` | `카탈로그` | 「잘 모르겠어요, 넘어갈게요」 링크를 보일지 |
| `checkGuide` | `카탈로그` | 「어디서 확인하나요?」. A3 `checkGuide`와 같은 모양이다. 없으면 `null` |
| `inputType` | `카탈로그` | 입력 형식. A23 「`value` 모양」 참고 |
| `fields[]` | `카탈로그` | 시트의 입력 칸. 시·도와 시·군·구는 한 질문에 칸이 둘이다 |
| `subjects[]` | `BE` | 답의 대상자. 본인 질문은 `SELF`, 배우자 질문은 `SPOUSE` 한 건이고, 자녀별 질문은 자녀 수만큼이다. 자녀·세대원의 `subjectId`는 세대원 행 `person_id`이고 엔진 `member_id`와 같다 |
| `list` | `BE` | `LIST`일 때만. 아래 참고 |
| `flow` | `BE` | 선행 관계. 없으면 `null`. 「선행 질문」 참고 |
| `currentAnswers[]` | `BE` | 이미 저장된 답. 모양은 A23의 `answers[]`와 같다. 자녀 일부만 답한 경우 시트에 미리 채운다 |

### `fields[]`

| 필드 | 설명 |
| --- | --- |
| `fieldKey` | 카탈로그 식별자. FE는 받은 값을 A23에 그대로 되돌려 보낸다 |
| `label` | 입력 칸 위 라벨. 칸이 하나인 예/아니오·선택 질문은 `null` |
| `unit` | 표시 단위 `원`·`회`·`개월`·`일`·`순위`. 없으면 `null` |
| `placeholder` | 입력 칸 예시. 날짜는 `null`이고 FE가 `YYYY.MM.DD`를 쓴다 |
| `regionLevel` | `REGION`일 때 `SIDO`·`SIGUNGU` |
| `options[]` | 선택지 |
| `quickValues[]` | 칸 아래 빠른 값 칩. `소득 없음`처럼 값이 정해진 버튼 |

### `options[]`

```json
[
  { "code": "RECIPIENT", "label": "수급자", "answerState": "ANSWERED", "exclusive": false },
  { "code": "NEAR_POOR", "label": "차상위", "answerState": "ANSWERED", "exclusive": false },
  { "code": "NOT_APPLICABLE", "label": "해당 없음", "answerState": "NOT_APPLICABLE", "exclusive": true }
]
```

`answerState`가 `NOT_APPLICABLE`인 선택지를 고르면 FE는 A23에 `{ "answerState": "NOT_APPLICABLE", "value": null }`로 보낸다. 그 선택지의 `code`는 보내지 않는다. `exclusive`가 `true`면 다른 선택지와 함께 고를 수 없다.

#### 자녀별 질문·목록 질문

`subjects[].child`는 자녀별 질문에서 카드 표시에 쓴다. 나이는 다른 화면과 같이 FE가 계산한다.

```json
{
  "subjectId": "child-1",
  "relation": "CHILD",
  "label": "자녀 1",
  "child": { "birthDate": "2020-03-12", "isResidentTogether": true }
}
```

`list`는 `LIST` 질문의 항목 정의다. `itemFields[]`는 추가·수정 시트의 칸이고, `items[]`는 이미 있는 항목이다.

```json
{
  "kind": "PERIOD",
  "itemFields": [
    { "fieldKey": "start_date", "label": "시작일", "inputType": "DATE" },
    { "fieldKey": "end_date", "label": "종료일", "inputType": "DATE" }
  ],
  "items": []
}
```

`kind`는 `PERIOD`(Q21-6), `HOUSEHOLD_MEMBER`(Q05-1)다. `PERIOD`는 A23으로 배열을 통째 저장하고, 세대원은 A24~A26으로 저장한다.

- `HOUSEHOLD_MEMBER`는 `itemFields`가 `null`이고 `items[]`가 `member` 카드 모양이다. 값은 세대원 저장소에 있으므로 A23으로 배열을 보내지 않는다.

## A23 답 저장

### Endpoint

```text
PUT /me/notices/{noticeId}/additional-questions/{questionId}/answer
```

### 역할

- 질문 하나의 답을 저장한다. 같은 답을 다시 보내도 결과가 같다.
- 저장 위치는 서버가 질문의 `saveScope`로 정한다.
  - `PROFILE`: 프로필·세대원에 저장하고 다른 공고에서 다시 쓴다. BE는 그 칸의 출처를 「공고에서 답함」으로 남긴다(저장 구조 제안의 표별 `notice_answered_keys`). 출처는 -281 조회가 보여 주고, 이 API는 내려 주지 않는다.
  - `NOTICE_ONLY`: 회원·공고 ID·공고 버전·규칙 ID·칼럼 키·답·답 시각으로 저장하고 그 공고 버전에만 쓴다. 규칙 ID는 서버가 물을 칸의 `rule_ids`로 채우므로 FE가 보내지 않는다.
- 공통 답은 값이 바뀔 때만 입력 버전을 올린다. 공고 전용 답은 올리지 않는다(판정 요청 본문이 바뀌어 그 공고만 다시 판정된다).
- 저장한 뒤 A2와 같은 판정을 돌려 남은 질문을 알려 준다(-270 D28). 판정이 실패해도 저장은 성공이다.

### Request

```json
{
  "answers": [
    {
      "fieldKey": "sido_residence_start_date",
      "subjectId": "SELF",
      "answerState": "ANSWERED",
      "value": "2021-03-12"
    }
  ]
}
```

| 필드 | 필수 | 설명 |
| --- | --- | --- |
| `answers[].fieldKey` | 예 | `fields[].fieldKey` 그대로 |
| `answers[].subjectId` | 예 | `subjects[].subjectId` 그대로 |
| `answers[].answerState` | 예 | `ANSWERED`·`UNKNOWN`·`NOT_APPLICABLE` |
| `answers[].value` | 조건부 | `ANSWERED`일 때 필수, 그 밖에는 `null` |

한 번에 한 질문만 저장한다. 시트에 칸이 둘이거나 자녀가 여럿이면 `answers[]`에 모두 담는다. 「잘 모르겠어요, 넘어갈게요」는 시트의 모든 칸을 `UNKNOWN`으로 보낸다.

### 값 상태

| 화면 | `answerState` | `value` | 판정 입력 | 다시 묻나 |
| --- | --- | --- | --- | --- |
| 값 입력, `아니요`, `소득 없음` | `ANSWERED` | 입력값·`false`·`0` | `facts` | 아니요 |
| `잘 모르겠어요, 넘어갈게요` | `UNKNOWN` | `null` | `unknown_fields` | 자동으로는 아니요. `입력하기`로 다시 연다 |
| `해당 없음`, 앞 답으로 안 나옴 | `NOT_APPLICABLE` | `null` | `not_applicable_fields`(-414) | 아니요 |
| 아직 답 안 함, `✕`로 닫음 | `NOT_ANSWERED` | `null` | 키 없음 | 예 |

`NOT_ANSWERED`는 조회에서만 보이고, A23으로 보내면 `400`이다. 선택지 `해당 없음`은 `options[].answerState`로 내려 주므로 FE가 라벨로 판단하지 않는다.

`value` 모양:

| `inputType` | Figma 유형 | `value` |
| --- | --- | --- |
| `DATE` | T1 | `"2021-03-12"` |
| `NUMBER` | T2 | 정수 |
| `YES_NO` | T3 | `true` / `false` |
| `SINGLE_CHOICE` | T4 | 선택지 코드 |
| `MULTI_CHOICE` | T5 | 선택지 코드 배열 |
| `REGION` | T6 | 칸마다 5자리 지역 코드(`"41000"`, `"41150"`). 온보딩 저장과 같다(-309) |
| `LIST` | T7 | 항목 배열 |
| `AMOUNT` | T9 | 원 단위 정수 |

T8 「자녀별 확인」은 입력 형식이 아니다. `YES_NO`·`DATE` 질문의 `subjects[]`에 자녀가 여럿 오는 경우다.

### 요청 예

시·도와 시·군·구(Q02-1):

```json
{
  "answers": [
    { "fieldKey": "workplace_sido", "subjectId": "SELF", "answerState": "ANSWERED", "value": "41000" },
    { "fieldKey": "workplace_sigungu", "subjectId": "SELF", "answerState": "ANSWERED", "value": "41150" }
  ]
}
```

자녀별(Q19-1):

```json
{
  "answers": [
    { "fieldKey": "children[].is_adopted", "subjectId": "child-1", "answerState": "ANSWERED", "value": true },
    { "fieldKey": "children[].is_adopted", "subjectId": "child-2", "answerState": "ANSWERED", "value": false }
  ]
}
```

#### 요청 예 더 보기

같이 사는 부모(Q22-1, URL의 `questionId`가 `Q22-1:parents-together`):

```json
{
  "answers": [
    { "fieldKey": "co_registered_parents_monthly_income", "subjectId": "parents-together", "answerState": "ANSWERED", "value": 2800000 }
  ]
}
```

목록(Q21-6, 공고 전용). 항목 추가·수정·삭제는 시트 안에서만 하고 시트의 `저장하기`에서 배열을 통째로 보낸다.

```json
{
  "answers": [
    {
      "fieldKey": "district_residence_periods",
      "subjectId": "SELF",
      "answerState": "ANSWERED",
      "value": [
        { "start_date": "2009-07-10", "end_date": "2015-03-01" },
        { "start_date": "2016-02-01", "end_date": "2020-04-29" }
      ]
    }
  ]
}
```

모름:

```json
{
  "answers": [
    { "fieldKey": "last_school_type", "subjectId": "SELF", "answerState": "UNKNOWN", "value": null }
  ]
}
```

### Response

```json
{
  "savedQuestionId": "Q06-1p",
  "followUpQuestion": null,
  "remainingQuestionIds": ["Q01-1"]
}
```

| 필드 | 설명 |
| --- | --- |
| `savedQuestionId` | 저장한 질문 |
| `followUpQuestion` | 방금 답으로 열린 뒤 질문. 모양은 A22 `questions[]` 한 건과 같다. 없으면 `null`. 여러 개면 아직 답 없는 첫 질문이고, 그 뒤 질문을 저장하면 다음 뒤 질문이 온다(Q12-1·Q15-8p·Q16-6) |
| `remainingQuestionIds` | 저장한 뒤 다시 판정한 남은 질문 ID, 엔진 순서. 저장한 질문은 뺀다. 판정하지 못했으면(분석 중·실패) `null` |

`followUpQuestion`이 없으면 FE는 이어 묻던 질문 중 `remainingQuestionIds`에 남은 다음 질문을 묻고(`null`이면 처음 받은 목록의 다음 질문), 남은 질문이 없으면 시트를 닫는다. 시트를 닫은 뒤 A1부터 다시 부른다.

## 선행 질문

선행 질문은 뒤 질문을 열지 정하는 예/아니오 질문이다. Figma `…p` 프레임 12장과, 카탈로그 칼럼이 곧 선행인 질문이 있다.

```json
{ "role": "GATE", "opensOn": [true], "dependentQuestionIds": ["Q06-1"] }
```

`opensOn`은 뒤 질문을 여는 답의 목록이다. 예/아니오 선행은 `[true]`, 선택 선행은 선택지 코드 목록(Q10-2 → Q10-3은 `["RECIPIENT"]`)이다. 사람별 선행의 `dependentQuestionIds`는 같은 사람의 인스턴스 ID(`Q22-3:parents-together`)다.

```json
{ "role": "DEPENDENT", "gateQuestionId": "Q06-1p" }
```

| 선행 답 | 저장 | 뒤 질문 | A23 응답 |
| --- | --- | --- | --- |
| 네 | 선행 `ANSWERED` `true` | 열림 | `followUpQuestion`이 뒤 질문 |
| 아니요 | 선행 `ANSWERED` `false`, 뒤 칸을 **서버가** `NOT_APPLICABLE`로 저장 | 다시 묻지 않음 | `followUpQuestion: null` |
| 잘 모르겠어요 | 선행 `UNKNOWN`, 뒤 칸을 **서버가** `UNKNOWN`으로 저장 | 자동으로 다시 묻지 않음 | `followUpQuestion: null` |
| `✕` | 저장 안 함 | 다음에 선행부터 다시 묻는다 | 호출 없음 |
| 네 뒤에 뒤 질문을 `✕` | 칼럼 있는 선행만 저장됨 | 칼럼 있는 선행은 뒤 질문부터, `…p`는 선행부터 다시 묻는다 | — |
| 「아니요」였던 선행을 뒤에 「네」로 고침 | 뒤 칸을 서버가 `NOT_ANSWERED`로 되돌리고 값을 지움 | 다음 판정에서 다시 나옴 | 고친 쪽 API의 응답(-244면 그쪽) |
| 「네」였던 선행을 다시 「네」로 저장 | 뒤 칸은 그대로 둠 | 이미 답한 값 유지 | `followUpQuestion: null` |

`…p` 선행 12개는 판정에 쓰지 않는 거쳐 가는 값이라 저장하지 않는다. 표의 선행 저장은 칼럼 있는 선행에만 해당하고, `…p`는 뒤 칸 상태만 남는다.

뒤 칸 상태는 서버가 답을 저장할 때 카탈로그 노출 조건으로 다시 계산해 덮어쓴다. FE는 처리하지 않는다.

#### 선행과 뒤 질문 목록

| 선행 | 뒤 질문 | 비고 |
| --- | --- | --- |
| Q06-1p 주택 처분 여부 | Q06-1 | 칼럼 없음 |
| Q09-3p 배우자 청약통장 유무 | Q09-3 | 칼럼 없음 |
| Q09-6p 배우자 공고 지역 거주 여부 | Q09-6 | 칼럼 없음 |
| Q11-1p 같은 유형 주택 계약 여부 | Q11-1 | 칼럼 없음. 결격 판정에 쓰지 않는다 |
| Q11-2p 국민임대 계약 여부 | Q11-2 | 칼럼 없음 |
| Q11-3p 장기전세 계약 여부 | Q11-3 | 칼럼 없음 |
| Q11-4p 통합공공임대 계약 여부 | Q11-4 | 칼럼 없음 |
| Q15-7p 비주택 거주 여부 | Q15-7 | 칼럼 없음 |
| Q15-8p 주거취약 거처 거주 여부 | Q15-8, Q15-9 | 칼럼 없음 |
| Q22-3p 부모 자동차 유무 | Q22-3 | 칼럼 없음. 같은 등본 부모는 한 건, 따로 사는 부모는 사람별 |
| Q22-7p 배우자 자동차 유무 | Q22-7 | 칼럼 없음 |
| Q22-10p 세대원 자동차 유무 | Q22-10 | 칼럼 없음. 같은 등본 세대원은 한 건, 따로 사는 가족은 사람별 |
| Q10-2 부모 수급 자격 | Q10-3 | 칼럼 있음. `수급자`일 때만 |
| Q12-1 국가유공자 등 | Q12-2, Q12-3 | 칼럼 있음 |
| Q14-1 아동복지시설 퇴소 | Q14-2 | 칼럼 있음 |
| Q14-3 청소년쉼터 퇴소 | Q14-4 | 칼럼 있음 |
| Q16-1 중소기업 근로자 | Q16-2 | 칼럼 있음 |
| Q16-6 건설근로자 | Q16-7, Q16-8 | 칼럼 있음 |
| Q19-1 입양 여부 | Q19-2 | 칼럼 있음. `true`인 자녀만 `subjects[]`에 온다 |

## 세대원 카드

Q05-1 시트의 카드다. 온보딩 저장·내 정보 수정 때 서버가 인원만큼 세대원 행을 만든다. `co_registered_counts`가 `{ "PARENT": 2 }`면 「부모 1」·「부모 2」가 생기고, `+ 따로 사는 가족 추가`로 더한다. 칸은 생년월일·같은 등본 여부다. 온보딩 카드는 같은 등본이 「예」로 고정이라 생년월일만 입력한다.

| 동작 | API |
| --- | --- |
| 따로 사는 가족 추가 | A24 |
| 카드 저장 | A25 |
| 카드 삭제 | A26 |
| 목록 시트 `완료` | 호출 없음. 시트를 닫는다 |
| 시트 `✕` | 호출 없음. 카드 시트는 그 카드를 저장하지 않고, 목록 시트는 이미 저장한 카드를 그대로 둔다 |

카드마다 바로 저장하는 이유는 사람별 질문이 이 `memberId`를 `subjectId`로 쓰기 때문이다.

### `member` 카드

```json
{
  "memberId": "31",
  "relation": "PARENT",
  "ordinal": 1,
  "label": "부모 1",
  "origin": "ONBOARDING",
  "relationLocked": true,
  "deletable": false,
  "isComplete": false,
  "birthDate": { "answerState": "NOT_ANSWERED", "value": null },
  "isResidentTogether": { "answerState": "ANSWERED", "value": true }
}
```

| 필드 | 설명 |
| --- | --- |
| `memberId` | 세대원 ID. 카드에는 항상 있다 |
| `ordinal` | 같은 관계 안의 순서. 「부모 1」의 1 |
| `relation` | `PARENT`·`GRANDPARENT`·`SPOUSE_PARENT_OR_GRANDPARENT`·`GRANDCHILD`·`OTHER`. 저장 구조 제안의 세대원 행 CHECK와 같다. 배우자는 본인 표 칼럼이고 자녀는 `CHILD` 행이라 이 카드에 없다. `OTHER`는 인원을 묻지 않아 온보딩 카드가 생기지 않고, Figma 추가 시트에도 선택지가 없다 |
| `label` | 카드 제목과 사람별 질문 제목에 쓰는 이름 |
| `origin` | `ONBOARDING`(온보딩 인원으로 만듦) / `MANUAL`(따로 사는 가족 추가). -281 조회의 출처 `source`(온보딩 / 공고에서 답함)와 다른 뜻이라 이름을 달리 둔다 |
| `relationLocked` | `true`면 수정 시트의 관계 칸을 고정한다 |
| `deletable` | `세대원 삭제`를 보일지. 온보딩 카드는 `false`다. 인원은 내 정보에서 바꾼다 |
| `isComplete` | `false`면 카드에 「정보 입력 필요」 |
| `birthDate`·`isResidentTogether` | `{answerState, value}` |

소득·자산·자동차·주택은 Q22로 받는다. 같은 등본 카드는 묶음 질문(`parents-together`·`members-together`)이라 카드에 값이 없고, 따로 사는 가족 카드는 그 행에 저장한다(-456). 카드를 지우면(A26) 그 행의 답도 지워진다.

## A24 세대원 추가

```text
POST /me/household-members
```

```json
{
  "relation": "SPOUSE_PARENT_OR_GRANDPARENT",
  "birthDate": { "answerState": "ANSWERED", "value": "1965-09-30" },
  "isResidentTogether": { "answerState": "ANSWERED", "value": false }
}
```

따로 사는 가족을 더할 때 쓴다. `relation`은 필수이고, 서버가 `origin: MANUAL`로 저장한다.

## A25 세대원 수정

```text
PUT /me/household-members/{memberId}
```

Body는 A24와 같다. `relationLocked`인 카드는 `relation`을 바꿀 수 없다. 온보딩 카드는 같은 등본이 고정이라 `birthDate`만 바꾼다.

## A26 세대원 삭제

```text
DELETE /me/household-members/{memberId}
```

`deletable: true`인 카드만 지운다. 그 사람에게 저장한 답과 연결된 공고 전용 답을 모두 지운다. 회원 한 칸에 저장된 답과 과거 판정 기록은 그대로 둔다. 남은 카드 번호는 다시 매기고 답은 `memberId`로 이어 간다.

## A24~A26 공통 Response

```json
{
  "members": []
}
```

저장 뒤의 카드 전체를 준다. 세 API 모두 값이 바뀌면 입력 버전을 올리고 재판정은 하지 않는다. 다음 A1이 `404`를 내고 FE가 A2를 부른다.

## A27 자녀 추가

```text
POST /me/children
```

자녀별 질문 시트의 `+ 자녀 추가`에서 쓴다. 기존 자녀는 그대로 두고 한 명을 더한다. 자녀 수정·삭제는 여기서 하지 않는다.

```json
{
  "birthDate": "2024-05-01",
  "isResidentTogether": true
}
```

| 필드 | 필수 | 설명 |
| --- | --- | --- |
| `birthDate` | 예 | 생년월일 또는 출산 예정일. 오늘 이후면 태아다 |
| `isResidentTogether` | 출생한 자녀만 | 주민등록상 같은 세대인지. 태아면 `null`이다. 출생한 자녀인데 없으면 `400`이다 |

### Response

```json
{
  "children": [
    {
      "subjectId": "33",
      "relation": "CHILD",
      "label": "자녀 3",
      "child": { "birthDate": "2024-05-01", "isResidentTogether": true }
    }
  ]
}
```

저장 뒤의 자녀 전체를 준다. 모양은 A22 `subjects[]`와 같고, FE는 열린 시트의 자녀 카드를 이 값으로 바꾼다. 입력 버전을 올리고 재판정은 하지 않는다. 열린 질문의 답은 저장하지 않으므로, 시트의 `저장하기`(A23)로 따로 저장한다.

## A24~A27 BE 구현(-455)

세대원 행을 만드는 규칙의 배경은 [ADR 0012](../../backend/docs/adr/0012-household-member-rows-from-onboarding-counts.md)이다.

- 경로는 `/api/me/household-members`, `/api/me/household-members/{memberId}`, `/api/me/children`이다.
- `memberId`·`subjectId`는 세대원·자녀 행 id(`person_id`) 문자열이다(예 `"31"`). 판정 요청 `members[].member_id`와 같은 값이고 FE는 해석하지 않는다. 위 예시의 `"member-1"`·`"child-3"`은 설명용이었다.
- 온보딩 1-4-2 인원을 저장할 때마다 서버가 관계별 인원만큼 온보딩 카드(출처 `ONBOARDING`)를 맞춘다. 늘리면 뒤 번호를 더하고, 줄이거나 관계를 빼면 뒤 번호부터 지우며 그 사람에게 저장한 답도 지운다. 1-4 「아니요」면 온보딩 카드를 모두 지운다. 인원이 「잘 모르겠어요」면 있던 카드를 그대로 둔다. 따로 사는 가족 카드(`MANUAL`)는 바뀌지 않는다.
- 온보딩 인원 최대는 부모 2·조부모 4·배우자의 부모·조부모 4·손자녀 9다(FE와 같음). 넘으면 U1이 400 `PROFILE_ANSWER_INVALID`다.
- A24·A25의 두 칸은 `{answerState, value}`이고 상태는 `ANSWERED`·`UNKNOWN`이다. 칸을 빼거나 `null`이면 `NOT_ANSWERED`로 저장한다. A25는 보낸 내용으로 두 칸을 통째 바꾼다.
- 온보딩 카드는 관계가 지금 값과 같아야 하고(다르면 400), 같은 등본은 늘 「예」다. 같은 등본을 빼면 「예」로 두고, 다른 값이면 400이다.
- A24 관계는 `PARENT`·`GRANDPARENT`·`SPOUSE_PARENT_OR_GRANDPARENT`·`GRANDCHILD`만 받는다. `OTHER`는 400이다.
- 카드 순서는 관계(부모 → 조부모 → 배우자의 부모·조부모 → 손자녀 → 그 외 사람) 안에서 온보딩 카드, 따로 사는 가족(등록 순서) 순이고 `ordinal`·`label`은 이 순서로 매긴다. `label`은 「부모 1」·「배우자의 부모·조부모 1」처럼 FE 온보딩 관계 이름을 쓴다.
- `isComplete`는 두 칸 모두 `NOT_ANSWERED`가 아니면 `true`다.
- 없는 `memberId`, 남의 세대원, 숫자가 아닌 id, 자녀 행 id는 404 `MEMBER_NOT_FOUND`다.
- 입력 버전: A24·A26·A27은 +1, A25는 값이 바뀔 때만 +1이다.
- A26은 행과 그 행에 저장한 답을 지운다. 사람별 공고 전용 칸은 자녀 칸(`children[].is_enrolled_seoha_elementary`)뿐이고 A26은 세대원 행만 지우므로 지울 공고 전용 답이 없다(-309). 자녀 행이 지워지면 판정 요청을 만들 때 없는 사람의 답을 뺀다.
- A27은 4-1 「자녀가 있나요?」가 「예」가 아니면 「예」로 바꾼다. 그대로 두면 다음 온보딩 4단계 저장이 자녀 목록을 비운다. 자녀 `label`은 등록 순서로 「자녀 n」이다.
- 온보딩 4단계에서 자녀 목록을 다시 저장하면 생년월일이 같은 자녀(쌍둥이는 등록 순서)의 행을 그대로 두고 같은 세대 칸만 고친다. 그래서 남은 자녀의 `subjectId`와 자녀별 답이 이어진다. 생년월일을 고치면 다른 자녀로 본다.

## `linkAction.questionIds` 채우기

기존 세 곳의 `linkAction.questionIds`를 -309에서 채운다. 모양은 바뀌지 않는다.

| 위치 | 언제 `INPUT`인가 |
| --- | --- |
| A1·A2 `tracks[].trackResult.linkAction` | `NEED_USER_INFO` |
| A3 `conditions[].linkAction` | `NEEDS_INPUT`, 모름 답 때문의 `NEEDS_REVIEW`(`USER_UNKNOWN`) |
| A4 `points.items[].linkAction` | 빠진 칸이나 모름 칸이 있음 |

```json
{
  "type": "INPUT",
  "questionIds": ["Q22-1:parents-together"]
}
```

채우는 규칙:

1. 그 조건의 빠진 칸(`missingFields`)을 물을 칸의 `for_rule_ids`로 찾아 질문 인스턴스로 바꾼다.
2. 순서는 엔진 `order`다.
3. 뒤 질문의 선행이 아직 답이 없으면 뒤 질문 대신 선행 ID를 넣는다.
4. 값은 A22 `questionId`와 같아야 한다.
5. 카탈로그 질문이 없는 칸과 A22가 주지 않는 칸(엔진이 결과를 바꿀 수 없다고 물을 칸에서 뺀 칸)은 빠진다. 다 빠지면 `{ "type": "INPUT", "questionIds": [] }`이고, FE는 `입력하기` 없이 「미확인」으로 보여 준다(-481).
6. 모름 조건은 모름으로 답한 칸의 질문을 넣는다. 칸 이름은 엔진이 낸다(-414).

A3 `checkGuide`는 첫 질문의 `checkGuide`다(-309). 질문이 없으면 `null`이다.

## 추가 질문 주요 오류

`error`는 기존 `ApiError`(`code`·`message`·`errors[]`) 모양이다.

| HTTP | code | 언제 | 화면 |
| --- | --- | --- | --- |
| `400` | `VALIDATION_FAILED` | 값 형식, 없는 선택지, 없는 칸, 기간 앞뒤, `ANSWERED`인데 값 없음, `relationLocked` 카드의 관계 변경. `errors[].field`는 `answers[0].value` 꼴 | 칸 오류. 시트 유지 |
| `400` | `ANSWER_STATE_NOT_ALLOWED` | 이 질문에 허용하지 않는 `UNKNOWN`·`NOT_APPLICABLE`, `NOT_ANSWERED` 전송 | 저장 실패 |
| `401` | — | 인증 필요 | 로그인 |
| `404` | `NOTICE_NOT_FOUND` | 없는 공고 | 공고 없음 |
| `404` | `ASSESSMENT_NOT_FOUND` | A22에서 현재 기준 판정 없음 | A2 뒤 A22 |
| `404` | `QUESTION_NOT_FOUND` | 없는 질문 ID, 본인 세대원이 아닌 ID | 질문이 사라짐 |
| `404` | `MEMBER_NOT_FOUND` | 없는 세대원 / 본인 세대원 아님 | 목록 다시 조회 |
| `409` | `QUESTION_NOT_AVAILABLE` | 정정 등으로 이 공고에 더 묻지 않는 질문 | 질문이 사라짐. A22 다시 조회 |
| `409` | `GATE_NOT_ANSWERED` | 칼럼 있는 선행 답 없이 뒤 질문 저장 | A22 다시 조회 |
| `409` | `MEMBER_NOT_DELETABLE` | `deletable: false`인 카드 삭제 | 삭제 실패 |
| `503` | — | 점검 | 다시 시도 |

정상 응답으로 다루는 것: 온보딩 전 `NOT_EVALUATED`(A22 `200`), 판정 미지원 `NOT_SUPPORTED`(A22 `200`).

### A22·A23 BE 구현(-309)

초안의 「추가 질문 구현 전 맞출 것」 표 항목은 모두 정했다(-309 계획서 D1~D10). 계약에 영향이 있는 규칙만 적는다.

- 경로는 `/api/me/notices/{noticeId}/additional-questions`, `/api/me/notices/{noticeId}/additional-questions/{questionId}/answer`다.
- 질문 정의는 서버가 켜질 때 카탈로그 파일(BE 복사본) `questions[]`에서 읽는다. 질문이 가리키는 칼럼이 없으면 서버가 시작하지 않는다.
- 질문 ID: 본인·배우자 질문과 자녀별 질문은 코드(`Q06-1`, `Q19-1`), 같은 등본 묶음은 `{코드}:parents-together`·`{코드}:members-together`, 따로 사는 가족은 `{코드}:{memberId}`다. 자녀별 질문은 질문 하나에 엔진이 물은 자녀를 `subjects[]`로 담는다(42번: 태아도 엔진이 물으면 나온다).
- 칼럼 없는 선행(`…p`)의 `fields[0].fieldKey`는 질문 코드다(`Q06-1p`). A23에 그대로 보낸다. 값은 예/아니오이고 저장하지 않는다.
- 모름 칸: 엔진은 모름 칸을 물을 칸으로 내지 않고 조건의 모름 칸(`unknown_fields`)으로 낸다. `questionIds`로 부르면 이 칸의 질문도 준다. A3에서 사유가 `USER_UNKNOWN`인 `NEEDS_REVIEW` 줄의 `linkAction`은 이 질문을 연다.
- 이유 문구의 `{판정 조건}`은 그 칸을 부른 첫 규칙의 조건 이름(A3 `sourceLabel`)이고, 없으면 「이 공고의 조건」이다. `{시·도}`·`{공고 시·군}`·`{공고 지역}`은 공고 모집단위 지역 이름이고, 전국이거나 모르면 「공고 지역」이다.
- 표시 조건 `EQ_NOTICE_REGION`은 회원 지역 코드와 공고 지역 코드를 비교한다. 공고 지역이 전국이거나 모르면 거르지 않는다.
- 선택지: 칼럼 선택지는 `answerState: ANSWERED`, `exclusive: false`다. 특수 답(부모 수급 자격 「해당 없음」)은 코드 `NONE`, `exclusive: true`이고 저장할 때 카탈로그 값(빈 목록)으로 바뀐다.
- 값 검사(43번): 범위는 A22로 내리지 않는다. 서버는 형식과 공통 범위(금액·정수 0 이상, 순위 1 이상, 날짜는 오늘 이전, 기간은 시작 ≤ 끝)만 보고 `VALIDATION_FAILED`(`errors[].field`는 `answers[0].value` 꼴)를 낸다. 지역은 5자리 코드다.
- 상태: `UNKNOWN`은 `allowUnknown` 질문만, `NOT_APPLICABLE`은 칼럼에 해당 없음 특수 답이 있을 때만 받는다. `NOT_ANSWERED`는 `ANSWER_STATE_NOT_ALLOWED`다.
- 뒤 칸 상태: 앞 칸 답이 바뀌면 같은 사람의 뒤 칸을 서버가 다시 계산한다(「선행 질문」 표). 칼럼의 노출 조건과 칼럼 있는 선행의 `opens_on`을 함께 쓴다. 온보딩 칸은 바꾸지 않는다.
- 출처 키: 공고 화면에서 답한 칼럼을 그 표(자녀·세대원은 그 행)의 `notice_answered_keys`에 중복 없이 넣고, 뒤 칸 계산으로 `NOT_ANSWERED`가 된 칼럼은 뺀다. 추가 정보·체크리스트 행이 없으면 만든다.
- 공고 전용 답(14번): 공고별 응답 행(`notice_specific_response`, 회원·공고당 한 행)의 `answers_json`에 `{noticeVersionId, items[{fieldKey, personId, ruleIds, answerState, value, answeredAt}]}`로 저장한다. 규칙 ID는 지금 판정의 물을 칸·모름 칸에서 서버가 채운다. 지금 판정이 그 칸을 묻지 않으면 `409 QUESTION_NOT_AVAILABLE`이다. 정정으로 공고 버전이 바뀌면 이어 쓰지 않고 다시 묻는다. 판정 요청에는 그 공고 버전의 답만 공고별 칸(`notice_answers`)으로 싣고, 자녀 답은 `members[]`에 칸 이름에서 `children[].`을 떼어 싣는다.
- 묶음 질문(`parents-together`·`members-together`)은 같은 등본 「예」인 그 관계 세대원 행이 있을 때만 받는다. 없으면 `404 QUESTION_NOT_FOUND`다. 따로 사는 가족 질문은 같은 등본 「예」가 아닌 세대원 행만 받는다.
- 로그에는 질문 ID·칼럼 키만 남기고 답 값은 남기지 않는다(18번).

---

## A28 단지 위치·생활환경

### Endpoint

```javascript
GET /notices/{noticeId}/complexes
```

### 역할

주택 탭의 단지 지도와 단지별 생활시설 요약(FUT-03·09~12, 개발 순서 S4-B). 현재 공고 버전의 기관 단지 목록을 기관 순서대로 준다. 로그인 필요.

### Response

```json
{
  "noticeId": "N-LH-2015122300020987",
  "complexes": [
    {
      "complexIndex": 0,
      "name": "인천논현3단지",
      "address": "인천광역시 남동구 논현로 45",
      "latitude": 37.4007,
      "longitude": 126.7246,
      "householdCount": 1094,
      "moveInMonth": "2006.04",
      "nearby": {
        "radiusM": 1000,
        "categories": [
          {
            "code": "SW8",
            "label": "지하철역",
            "radiusM": null,
            "count": 1,
            "places": [
              { "name": "논현역 수인분당선", "distanceM": 246, "latitude": 37.4009, "longitude": 126.7221 }
            ]
          },
          {
            "code": "BUS",
            "label": "버스 정류장",
            "radiusM": 500,
            "count": 7,
            "places": [
              { "name": "인천논현역앞", "distanceM": 31, "latitude": 37.4003, "longitude": 126.7249 }
            ]
          }
        ]
      },
      "photo": {
        "fileId": "DOC-9376bc767a60d13c",
        "label": "전경사진",
        "url": "https://…s3…/raw/…?X-Amz-Expires=300&…",
        "expiresAt": "2026-11-12T10:05:00+09:00"
      }
    }
  ]
}
```

| 필드 | 출처 | 설명 |
| --- | --- | --- |
| `complexes` | `DB` | `notice_complex`. LH는 기관 단지(-505), GH는 공고 상세의 지구(-507), SH는 SH주택정보에서 찾은 모집단위 단지(-507), 매입임대는 주택목록 주택의 건물(도로명+건물번호마다 한 곳, -506)이다. 어느 것도 없는 공고(전세임대, 주택목록 없는 매입임대, SH주택정보에 없는 SH 단지)는 빈 배열 |
| `complexIndex` | `DB` | 기관 목록 순번(0부터, -785). A15 `units[].complexIndex`·A30 `floorPlans[].complexIndex`가 이 값을 가리킨다 |
| `name` | `DB` | 기관이 준 단지명. A15 `name`과 다를 수 있다. 매입임대 건물은 주택목록의 건물 이름(SH `주택명`)이고 없으면 생략 |
| `address` | `DB` | 표준 도로명주소. 찾지 못했으면 기관 원문 주소(상세주소를 이음). 둘 다 없으면 생략 |
| `latitude`·`longitude` | `AI` | WGS84 좌표. 위치를 찾지 못했으면 둘 다 생략 |
| `householdCount` | `DB` | 기관이 준 총세대수. 모르면 생략. 매입임대 건물은 늘 생략(주택목록의 호 수는 건물 세대수가 아니다) |
| `moveInMonth` | `DB` | 입주 예정월 원값. 형식이 공고마다 다르다(`2018.06`, `2018년 11월`) |
| `nearby` | `AI` | 반경 생활시설. 구하지 않았으면 생략 |
| `nearby.categories[]` | `AI` | 지하철역 `SW8`·버스 정류장 `BUS`·대형마트 `MT1`·편의점 `CS2`·카페 `CE7`·병원 `HP8`·약국 `PM9`·은행 `BK9`·공공기관 `PO3`·학교 `SC4`·어린이집·유치원 `PS3` 순서(화면 칩 순서, -520·-522). `count`는 반경 안 전체 개수, `places`는 가까운 순 최대 5곳. 버스 정류장은 0곳이거나 정보가 없는 지역이면 빠진다 |
| `nearby.categories[].radiusM` | `AI` | 이 종류만의 반경(m). 버스 정류장 `500`, 그 밖은 `null`(`nearby.radiusM`을 쓴다) (-522) |
| `photo` | `DB` | 단지 사진 한 장(-737). LH 상세 API 단지 이미지 중 「전경사진」, 없으면 「단지조감도」 첫 장이다(F1 `complex.photo`와 같은 규칙, -608). 단지가 하나면 공고 이미지 전부에서, 여럿이면 이미지 문서의 기관 단지명(783)이 그 단지 이름과 같은 이미지에서 고른다(-785). 사진이 없거나 SH·GH·매입임대 공고면 생략 |
| `photo.fileId` | `DB` | 문서 id. 서명 주소가 닫히면 A9 `GET /files/{fileId}/access`로 새 주소를 받는다 |
| `photo.label` | `DB` | 기관 분류 이름(「전경사진」·「단지조감도」) |
| `photo.url`·`photo.expiresAt` | `BE` | A9와 같은 5분 서명 주소와 닫히는 시각(KST). 서명 설정이 없으면 생략 |

### BE 구현(-505)

- `NoticeDetailApi`·`NoticeDetailController` 아래 `NoticeComplexService`가 `NoticeComplexQueryRepository`로 `notice_complex`를 읽는다. 없는 공고는 A14와 같은 404 `NOTICE_NOT_FOUND`다.
- 좌표·주변 시설은 AI 배치(이미 저장한 공고는 `fill-complexes`)가 도로명주소 검색·VWorld·카카오 로컬로 미리 구한다. BE는 외부 API를 부르지 않는다.
- 매입임대 건물(-506)은 AI 배치가 기관 단지가 없는 공고에 넣는다(이미 저장한 공고는 `fill-house-complexes`). BE·응답 모양은 같다.
- GH 지구·SH주택정보 단지(-507)도 AI 배치가 공고를 저장할 때 넣는다(이미 저장한 공고는 `fill-complexes --agency GH|SH`). BE·응답 모양은 같다.
- 단지 행은 규칙 차수와 무관하다. 재추출해도 그대로다.
- 단지 사진(-737)은 `NoticeComplexQueryRepository.findComplexImages`(받은 단지 이미지 문서)에서 `detail/domain/ComplexPhotoRule`로 고르고, `FileUrlSigner`로 서명한다. 찜 F1(`HouseLikeService`)과 같은 규칙이다.

## A29 출퇴근 경로

### Endpoint

```javascript
POST /me/commutes
```

### 역할

매물(주택) 상세·공고 상세 지도 아래 단지 카드 밑에 늘 펼쳐 두는 「출퇴근 시간」(FUT, 개발 순서 S4-B. 칩에서 옮김 -746). 단지·매물 좌표에서 회원이 저장한 장소(U6~U9, 직장·학교 등)까지 대중교통 경로를 보여 준다. 이상형 월드컵 어필 한 마디(-534)도 같은 API를 쓸 수 있다. 로그인 필요. FE는 저장한 장소가 없으면 먼저 장소를 받는다(U7).

### Request

```json
{
  "placeId": "12",
  "departAt": "08:00",
  "origins": [
    { "key": "N-LH-2015122300020987#0", "latitude": 37.4007, "longitude": 126.7246 },
    { "key": "N-LH-2015122300020987#1", "latitude": 37.4051, "longitude": 126.7302 }
  ]
}
```

| 필드 | 필수 | 설명 |
| --- | --- | --- |
| `placeId` | Y | 도착 장소. U6 `placeId`. 서버가 저장된 좌표를 읽는다(도착 좌표는 요청에 싣지 않는다) |
| `departAt` | N | 출발 시각 `HH:mm`(KST). 없으면 `08:00`. BE가 오늘 뒤 가장 가까운 평일의 그 시각으로 경로를 찾는다(주말·심야 운행 차이를 피한다) |
| `origins[]` | Y | 출발점 1~10개. `key`는 FE가 정하는 구분값으로 응답에 그대로 돌려준다(예: A28 단지는 `{noticeId}#{순번}`). 좌표는 A28 `latitude`·`longitude` 등. 매물 상세는 1개, 공고 상세는 단지 수만큼 |

### Response

```json
{
  "provider": "TMAP",
  "departAt": "2026-11-10T08:00:00+09:00",
  "place": { "placeId": "12", "label": "직장", "name": "역삼역" },
  "items": [
    {
      "key": "N-LH-2015122300020987#0",
      "status": "OK",
      "totalMinutes": 27,
      "transferCount": 0,
      "walkMinutes": 8,
      "fare": 1550,
      "legs": [
        { "mode": "WALK", "minutes": 3, "routeName": null, "routeColor": null,
          "startName": "출발지", "endName": "건대입구역" },
        { "mode": "SUBWAY", "minutes": 18, "routeName": "수도권2호선", "routeColor": "009D3E",
          "startName": "건대입구역", "endName": "역삼역" },
        { "mode": "WALK", "minutes": 5, "routeName": null, "routeColor": null,
          "startName": "역삼역", "endName": "도착지" }
      ]
    },
    {
      "key": "N-LH-2015122300020987#1",
      "status": "UNAVAILABLE",
      "totalMinutes": null,
      "transferCount": null,
      "walkMinutes": null,
      "fare": null,
      "legs": []
    }
  ]
}
```

| 필드 | 출처 | 설명 |
| --- | --- | --- |
| `provider` | `BE` | 경로 출처. FE는 화면에 따로 표시하지 않는다(-746) |
| `departAt` | `BE` | 실제로 찾은 출발 시각 |
| `place` | `DB` | 도착 장소(U6과 같은 `placeId`·`label`·`name`). 카드 문장 「직장까지 27분 걸려요」에 쓴다 |
| `items[]` | `BE` | `origins` 순서 그대로 |
| `status` | `BE` | `OK` · `NO_ROUTE`(경로 없음: 너무 가깝거나 주변 정류장 없음) · `UNAVAILABLE`(제공사 오류·10초 초과·하루 호출 상한·키 없음) |
| `totalMinutes` | 제공사 | 가장 빠른 경로의 총 소요 시간(분, 반올림). `OK`가 아니면 `null` |
| `transferCount` | 제공사 | 그 경로의 환승 횟수 |
| `walkMinutes` | 제공사 | 그 경로의 총 도보 시간(분, 반올림) |
| `fare` | 제공사 | 대중교통 요금(원). 모르거나 제공사가 0원으로 주면 `null`이다(무료 노선과 요금 미제공을 구별할 수 없음, 508 시험 정선 농어촌버스). FE는 `null`이면 요금을 숨긴다 |
| `legs[]` | 제공사 | 구간 순서. 구간 막대(분 비율)와 구간 목록에 쓴다. `OK`가 아니면 `[]` |
| `legs[].mode` | 제공사 | `WALK` · `BUS` · `SUBWAY` · `EXPRESSBUS` · `TRAIN` · `AIRPLANE` · `FERRY` 등 TMAP 수단 그대로. 모르는 값이면 FE는 일반 아이콘 |
| `legs[].minutes` | 제공사 | 구간 시간(분, 반올림) |
| `legs[].routeName` | 제공사 | 노선 이름(예: 「수도권2호선」, 「간선:472」). 도보는 `null` |
| `legs[].routeColor` | 제공사 | 노선 색(16진수 6자리, `#` 없음). 없으면 `null` |
| `legs[].startName` · `endName` | 제공사 | 구간 시작·끝 이름(정류장·역). 첫 구간 시작은 「출발지」, 마지막 구간 끝은 「도착지」 |

### 오류

| 상황 | 응답 |
| --- | --- |
| `placeId`가 없거나 본인 장소가 아님 | 404 `PLACE_NOT_FOUND` |
| `origins` 0개·10개 초과, 좌표가 국내 범위 밖(위도 33~39, 경도 124~132), `departAt` 형식 오류 | 400 `VALIDATION_FAILED` |
| 회원별 요청 한도 초과(분당 20회) | 429 `COMMUTE_RATE_LIMITED` |
| 칸별 실패(경로 없음·제공사 오류·하루 상한) | 200, 해당 칸 `status`로 알림 |

### 화면 표시

| 상황 | 표시 |
| --- | --- |
| `OK` | 「{label}까지 {totalMinutes}분 걸려요」, 「환승 n회 · 도보 n분 · 요금 {fare}원」, 구간 막대(`legs[].minutes` 비율, 도보는 회색), 구간 목록(수단 아이콘 · 노선 · `startName`) |
| `NO_ROUTE` | 「대중교통 경로를 찾지 못했어요」 |
| `UNAVAILABLE` | 「지금은 경로를 불러올 수 없어요」. 다시 시도 버튼 |
| 저장한 장소 없음 | 안내와 「장소 추가」(장소 입력 U7) |
| 단지 좌표 없음(SH·GH·매입 등) | 출퇴근 시간 칸을 숨긴다 |

### BE 구현(-508)

- BE가 요청 때 TMAP 대중교통 전체 경로(`POST https://apis.openapi.sk.com/transit/routes`, `searchDttm`)를 출발점마다 동시에 부른다. 호출당 10초 제한. 결과 중 `totalTime`이 가장 짧은 경로를 쓴다. 구간 정보가 필요해 요약 API(`/transit/routes/sub`)는 쓰지 않는다.
- 같은 (출발 좌표, 도착 좌표를 소수 넷째 자리로 반올림, 출발 시각)은 10분 메모리 캐시한다. DB에 쓰지 않는다. 장소 좌표·주소는 로그에 남기지 않는다.
- 예산 보호: 하루(KST) 제공사 호출 상한 `TRANSIT_DAILY_CALL_LIMIT`(기본 200). 넘으면 부르지 않고 `UNAVAILABLE`. 0이면 비상 정지. 키(`TMAP_APP_KEY`)가 없어도 `UNAVAILABLE`.
- TMAP에는 출발·도착 좌표만 보낸다. 장소 이름·주소와 회원 정보는 보내지 않는다.

---

## A30 공고 평면도

### Endpoint

```text
GET /notices/{noticeId}/floor-plans
```

### 역할

주택 상세 「평면도」 칸(NTC-05, -628). 공고의 **현재 버전**에 저장한 주택형별 평면도 이미지를 준다. 로그인 필요.

평면도는 AI 배치가 공고를 저장한 뒤 찾는다(-623). 출처 순서는 LH·GH 공고 상세 화면 → 없으면 단지 출처(LH 기존 단지는 마이홈포털, SH 단지는 SH주택정보)다. 이미지는 S3에 받아 둔다. 매입·전세임대처럼 단지가 없는 공고와 출처에 평면도가 없는 단지는 빈 목록이다.

### Response

```json
{
  "noticeId": "N-LH-2015122300020995",
  "floorPlans": [
    {
      "fileId": "DOC-b6fa6e2ef4c60045",
      "houseType": "31A(청년)",
      "complexName": "정선사북 행복주택",
      "complexIndex": 0,
      "houseTypeKey": "31A",
      "fileName": "31A_평면도정선사북1029.jpg",
      "sourceName": "LH청약플러스",
      "sourceUrl": "https://apply.lh.or.kr/upload/Files/upload_dec/2025/LSE/10/30/2025103064124842.jpg",
      "imageUrl": "https://oinkoink-dev-notice-files.s3.ap-northeast-2.amazonaws.com/raw/...?X-Amz-Expires=300&...",
      "expiresAt": "2026-11-10T10:05:00+09:00"
    }
  ]
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `fileId` | `DB` | 문서 id. A9로도 열 수 있다 |
| `houseType` | `DB` | 주택형 기관 원값(`payload_json.house_type`). 예: 31A(청년)·49A·36L·20평형A·29S. 한 장에 모든 형이 있으면 `null` |
| `complexName` | `DB` | 평면도가 속한 단지 이름 원값(`payload_json.complex_name`). SH는 모집단위 이름, 마이홈포털·LH는 기관 단지명, GH는 지구명. 모르면 `null` |
| `complexIndex` | `DB` | `complexName`이 글자까지 같은 기관 단지(A28)의 순번(-785). 같은 이름 단지가 없거나 둘 이상이면 `null`. 화면은 모집단위 단지의 순번과 같은 평면도를 먼저 쓴다 |
| `houseTypeKey` | `AI` | 저장된 주택형 키(`payload_json.house_type_key`, -799). AI가 평면도 주택형을 그 단지(단지를 모르면 공고 모든 단지)의 LH 공급 주택형에 맞춰 저장한다. 못 맞췄거나 LH가 아닌 공고면 `null` |
| `fileName` | `DB` | 원문 파일명이나 탭 이름 |
| `sourceName` | `BE` | 출처 이름. 원문 주소 호스트로 정한다(apply.lh.or.kr → LH청약플러스, apply.gh.or.kr·apply-cdn.gh.or.kr → GH주택청약센터, www.myhome.go.kr → 마이홈포털, www.i-sh.co.kr → SH주택정보, 그 밖은 호스트) |
| `sourceUrl` | `DB` | 기관 원문 이미지 주소. 화면의 「원문 보기」 |
| `imageUrl`·`expiresAt` | `BE` | 받은 이미지의 서명 주소(A9와 같은 5분)와 만료 시각. 받지 못했거나 서명 설정이 없으면 `null` |

순서는 단지 이름(없음 먼저) → 주택형 → 문서 id다. 없는 공고는 `404`(A10과 같은 오류).

### FE 규칙

- **모집단위 평면도**: `complexName`이 있으면 모집단위 이름과 지명 부분이 서로 포함되는 평면도만 보인다(A28 단지 맞추기와 같은 규칙). 공고의 평면도에 `complexName`이 하나도 없으면(단지 하나 공고) 전부 보인다.
- **주택형 맞추기**: 괄호 안·대괄호 안·공백·「형」·「㎡」·「타입」을 빼고 대문자로 바꾼 값이 A17 `houseType`과 같으면 같은 주택형이다. 그렇게 맞는 평면도가 없으면 `houseTypeKey`가 A15 `houseTypeKeys`·A17 `houseTypeKey`와 같은 평면도다(-799). 맞는 평면도를 임대 조건 순서대로 앞에 두고, 못 맞춘 평면도는 뒤에 둔다. `houseType`이 없으면 「단지 평면도」로 적는다.
- **표시**: 이미지 아래에 「출처: {sourceName} · 원문 보기」(`sourceUrl`)를 붙인다. `imageUrl`이 없으면 이미지 대신 원문 링크만 둔다. 누르면 크게 본다. 평면도가 없으면 「평면도가 없어요」.
- 서명 주소는 5분이라 FE는 4분이 지나면 다시 받는다.

---

## A31 · A32 직접 확인 체크

### Endpoint

```text
PUT    /me/assessments/{assessmentId}/direct-checks/{conditionId}   // A31 「해당 없음」 체크
DELETE /me/assessments/{assessmentId}/direct-checks/{conditionId}   // A32 체크 풀기
```

### 역할

공고 상세 1단계 결격 직접 확인 목록(A3 직접 확인 줄, 화면 제목 「결격 사유에 해당하는지 확인해요」)의 「해당 없음」 체크를 저장·삭제한다(-665, 화면 FE -485. 화면 글자는 「비해당」). 앱은 이 줄을 판정하지 않으므로 체크는 사용자가 공고문을 읽고 스스로 확인했다는 표시다. 해당하는 사람은 체크하지 않는다.

- 체크해도 판정 결과는 바뀌지 않는다. 판정 요청·판정 기록에 넣지 않아 A1·A2가 다시 판정하지 않는다
- 체크는 판정 기록의 공고 버전과 규칙 id(`conditionId`)에 묶인다. 같은 버전에서 규칙을 다시 뽑아도 남고, 정정공고(새 버전)에는 넘어가지 않는다
- 같은 규칙이 여러 신청 구분에 나오면 한 번 체크로 모든 신청 구분의 줄이 체크된다
- 같은 요청을 다시 보내도 결과가 같다. 이미 체크한 줄의 A31, 체크하지 않은 줄의 A32도 200이다

### Path

| 칸 | 설명 |
| --- | --- |
| `assessmentId` | A1·A2 `tracks[].assessmentId`. A3을 부른 값 그대로 |
| `conditionId` | A3 `conditions[].conditionId`. 그 신청 구분의 신청 자격 조건 중 `reasonCode`가 `DIRECT_CHECK`인 줄만 받는다 |

### Response

```json
{
  "conditionId": "R-M08-15",
  "checked": true
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `conditionId` | `BE` | 요청한 조건 |
| `checked` | `BE` | 처리한 뒤 체크 상태. A31은 늘 `true`, A32는 늘 `false`. FE는 이 값으로 A3 줄의 `checked`를 바꾼다 |

### 오류

| 상태 | 코드 | 경우 |
| --- | --- | --- |
| `400` | `VALIDATION_FAILED` | `assessmentId`·`conditionId` 모양 오류 |
| `404` | `ASSESSMENT_RECORD_NOT_FOUND` | 없는 판정 id, 본인 판정이 아님, 기록에 없는 신청 구분(A3과 같다) |
| `404` | `SUBJECT_NOT_FOUND` | 그 신청 구분에 없는 조건, 직접 확인 줄이 아닌 조건, 계약·입주 단계 조건. 메시지 「직접 확인 조건이 없습니다.」 |

### FE 규칙

- 확인 상태는 FE가 A3 직접 확인 줄의 `checked`로 센다: 체크 0개면 확인 전, 일부면 확인 중, 전부면 확인 완료.
- 체크를 누르면 A31·A32를 부르고 그 줄의 `checked`를 바꾼다(-485는 응답 전에 먼저 바꾸고 실패하면 되돌린다). 같은 규칙이 다른 신청 구분에도 있으면 그 줄도 체크되므로, 저장 뒤 다른 신청 구분의 A3는 새로 받는다.
- 화면(-485): 목록은 늘 접힌 채 시작하고 머리에 「확인 전 0/3」·「확인 중 1/3」·「확인 완료」 배지를 단다. 줄은 `이름 ›`(근거 시트, 근거가 없으면 공고 원문)과 `비해당 ☐`이다. 「해당 없음」은 조건 배지(`NOT_APPLICABLE`)와 겹쳐 「비해당」으로 쓴다.

---

## B1 홈 신청 기록 카드

### Endpoint

```javascript
GET /me/home/applications
```

### 역할

홈 「내 공고」 카드 목록(APP-05·DUP-01). 완료 여부가 false인 신청 기록만 최근 등록순으로 조회한다. 카드 조립은 07 내 신청 목록(-252)과 같은 규칙이다. 로그인 필요. BE 티켓은 -375.

### Request

없음.

### Response

```json
{
  "asOf": "2026-10-28T09:30:00+09:00",
  "items": [
    {
      "applicationId": "1024",
      "noticeId": "notice-lh-jeju",
      "agency": "LH",
      "noticeTitle": "제주 청년 매입임대",
      "corrected": true,
      "statusFlow": "STANDARD",
      "status": "DOCUMENT_TARGET",
      "applicantType": "YOUTH",
      "supplyClass": "GENERAL",
      "assessment": {
        "assessmentState": "JUDGED",
        "failureReason": null,
        "rank": { "state": "RANKED", "value": 2 }
      },
      "multipleApplicationNotice": {
        "applicationId": "1024",
        "restrictionId": "DX-M08-01",
        "restrictionCode": "DOC_SUBMITTED",
        "label": "CURRENT_RESTRICTION",
        "wording": "RESTRICTED",
        "sourceNoticeId": "N-M08",
        "sourceNoticeName": "제주 청년매입",
        "releaseEvent": "ANNOUNCEMENT",
        "releaseDate": "2026-12-14",
        "regionCheckRequired": false,
        "sameTypeNames": ["청년 매입임대", "든든전세주택"]
      }
    }
  ]
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `asOf` | `BE` | D-day 기준 시각(KST) |
| `applicationId` | `DB` | 신청 기록 ID(`housing_application_record_id`) 문자열. `assessmentId`가 판정 기록을 가리키는 것과 같은 방식. B4 신청 상태 변경에 쓴다 |
| `noticeId` | `DB` | 연결된 공고. 직접 입력 신청 기록이면 `null` |
| `agency` | `DB` | 공급기관 코드(로고). 직접 입력이면 입력값, 없으면 `null` |
| `noticeTitle` | `DB` | 현재 공고 버전 제목. 직접 입력이면 `manual_notice_name` |
| `corrected` | `DB` | 정정공고로 공고 버전이 2개 이상 → 「정정」 배지. A11과 같은 값 |
| `statusFlow` | `BE` | 공고 절차에 따른 신청 상태 구성. `STANDARD`(단지형·호별형, 서류 먼저) · `STANDARD_NO_DOC_TARGET`(단지형·호별형, 당첨 먼저) · `HOUSING_SEARCH`(물색형). 「Reference · 신청 관리 코드」의 「정하는 규칙」을 따른다(-252). 직접 입력·분류 미확인이면 `null`이며 진행 막대를 숨기고 상태만 표시한다. |
| `status` | `DB` | 신청 상태(`housing_application_record.current_status`). 아래 대응표 |
| `applicantType` · `supplyClass` | `DB` | 회원이 기록한 신청 구분의 신청자 유형·공급구분(A1 `tracks[]`와 같은 코드) → 카드 요약 줄 「청년 · 일반공급」. 신청 구분을 아직 기록하지 않았으면 둘 다 `null` |
| `assessment` | `AI·BE` | 그 신청 구분의 판정 기록 요약. `assessmentState`·`failureReason`은 A11 `items[].assessment`, `rank`는 A1 `tracks[].rank`와 같으며 없을 수 있다. `JUDGED`이고 `rank.value`가 있을 때만 FE가 예상 순위 「예상 2순위」를 붙인다. 신청 구분이 없으면 `null` |
| `multipleApplicationNotice` | `BE` | 이 기록의 중복신청 안내 한 건. 모양은 B14 `items[]`와 같고 여러 건이면 B14 정렬의 첫 항목이다. 없거나 확인 실패면 `null`이며 카드는 유지한다(-376). 건설형 예비 지위 교체 안내(`RESERVE_REPLACED`)도 같은 모양이며 `counterpartNoticeId`·`counterpartNoticeName`이 추가로 온다(-312, B15 「예비 지위 교체 안내」). 입주에 따른 대기명부 제외 안내(`MOVE_IN_CLEAR`)도 같은 모양이며 `counterpartStatus`가 더 온다(-380, B15 「입주에 따른 대기명부 제외 안내」). 한 기록에 둘이 겹치면 예비 지위 교체가 먼저다 |

FE 표기:

- 홈 신청 카드에는 다음 일정을 표시하지 않는다. 신청 관리의 일정과 홈 달력은 별도다.
- 계약 완료(`CONTRACTED`)면 중복신청 안내 대신 「계약 완료를 축하드려요!」와 「종료 목록으로 옮기기」

### `status` 대응

화면의 「진행 단계 수정」 선택지는 신청 상태다(용어사전 「신청 상태」 코드).

| `statusFlow` | 진행 단계(화면) | 선택지 → `status` |
| --- | --- | --- |
| `STANDARD` | 신청 완료 · 서류제출 대상 · 당첨·예비 · 계약 완료 | 신청 완료 `SUBMITTED` · 서류제출 대상 `DOCUMENT_TARGET` · 당첨 `SELECTED` · 예비입주자 `RESERVE` · 계약 완료 `CONTRACTED` |
| `HOUSING_SEARCH` | 신청 완료 · 입주대상자 선정 · 계약 완료 | 신청 완료 `SUBMITTED` · 입주대상자 선정 `HOUSING_SELECTED` · 계약 완료 `CONTRACTED` |
| 공통 | — | 미선정 `NOT_SELECTED` · 취소·포기 `WITHDRAWN`은 별도 종료 사유와 완료 여부로 표현한다. 완료된 기록은 홈에서 빠진다 |

- 현재 상태 모름(`UNKNOWN`)은 진행 중으로 보고 넣는다. 막대는 첫 칸 `검토 필요`
- 계약 완료 카드는 「종료 목록으로 옮기기」 전까지 홈에 남는다. 완료 여부는 신청 진행 상태와 별도로 저장하며 변경 API는 -186에서 다룬다.

### 빈 값·상태

| 경우 | 응답 | FE |
| --- | --- | --- |
| 진행 중 신청 기록 없음 | `items: []` | 「진행 중인 신청이 없어요」 빈 카드 |
| 신청 구분 미기록 | `applicantType`·`supplyClass`·`assessment: null` | 요약 줄·예상 순위 생략 |
| 공고 미연결 | `noticeId`·`statusFlow`·`assessment`가 `null` | 「직접 입력」, 진행 단계 숨김 |
| 판정 전(프로필 없음) | `assessment.assessmentState: NOT_EVALUATED` | 예상 순위 생략 |
| 갱신 중 | `UPDATING` | 예상 순위 생략(-249: 이전 결과를 보이지 않음) |
| 판정 요청 실패 | `FAILED` + `REQUEST_FAILED` | 예상 순위 생략. 카드는 그대로 |
| 중복신청 검토 실패 | `multipleApplicationNotice: null` | 줄 없음. 제한이 없다는 뜻의 문구를 만들지 않는다 `검토 필요` |
| 조회 실패 | 공통 오류(COM-04) | 「내 공고」 자리에 「다시 시도」. 빈 카드로 그리지 않는다 |

### 화면·기획과 다르게 정한 것

| 항목 | 화면(-195) | 기획·-247 | 정한 것 |
| --- | --- | --- | --- |
| 정정 | 카드 안 「정정」 배지 | 별도 정정 카드(문구 + 09-1 이동) | 배지만(`corrected`). 별도 카드는 디자인이 나오면 추가 |
| 서류 준비 n/m | 없음 | 카드에 있음 | 넣지 않음. 디자인이 나오면 -252와 같은 칸으로 추가 |
| 진행 막대·선택지 | 목 데이터가 가짐 | — | FE 고정 표. 서버는 `statusFlow`·`status`만 |
| 다음 일정 | 이전 목 데이터에 있음 | 신청 관리 카드에 있음 | 홈 카드에서는 제외 |

### B1 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| 직접 입력·구조 미분류 시 `statusFlow: null`, 진행 막대는 숨김 | `BE + FE` |
| 「종료 목록으로 옮기기」는 별도 완료 여부를 저장 | `BE`(-186) |
| 중복신청 검토 카드용 결과 모양과 실패 표시 | `BE`(-188) |

---

> **신청 관리** · 내 신청 목록, 신청 상세, 상태 변경, 제출 기록과 앱 기록 삭제를 다룬다. 호출 구성은 위 「신청 관리 호출 구성」 참고.

## Reference · 신청 관리 코드

### B2~B13 구현 전 맞출 것

B2~B13은 모두 구현에 맞췄다(-252·-241·-406·-310·-242·-186). -375(ADR 0008)와 달랐던 표 항목(종료 표현, 계약 완료를 종료로 옮기기, 종료할 때 입력 버전)은 모두 정했고 표를 지웠다. 정한 내용은 각 API 본문과 변경 이력에 있다.

| 코드 | 값 |
| --- | --- |
| `status` | `SUBMITTED` · `DOCUMENT_TARGET` · `SELECTED` · `RESERVE` · `HOUSING_SELECTED` · `CONTRACTED` · `UNKNOWN`. 종료 여부는 `completed`로 따로 준다. 폐지한 `AWAITING_OCCUPANCY`는 `UNKNOWN`으로 이관했다(ADR 0008) |
| `completed` | 종료 목록에 속하면 `true`. 계약 완료도 「종료 목록으로 옮기기」 전에는 `false` |
| `terminationReason` | `NOT_SELECTED` · `WITHDRAWN` · `OTHER`. 종료한 기록에만 있다. 계약 완료로 종료한 기록은 `null`이고, FE는 `completed && status == CONTRACTED`로 「계약 완료로 기록」을 그린다 |
| `stage` | `APPLY` · `REVIEW` · `CONTRACT` · `AFTER_HOUSING` |

### `statusFlow`

| 값 | 공고 | 진행 단계 | 선택지 |
| --- | --- | --- | --- |
| `STANDARD` | 단지형·호별형 + 서류 먼저(`DOCS_FIRST`) | 신청 완료 · 서류제출 대상 · 당첨·예비 · 계약 완료 | `SUBMITTED` · `DOCUMENT_TARGET` · `SELECTED` · `RESERVE` · `CONTRACTED` |
| `STANDARD_NO_DOC_TARGET` | 단지형·호별형 + 당첨 먼저(`WIN_FIRST`)·신청 시 서류(`DOCS_AT_APPLY`) | 신청 완료 · 당첨·예비 · 계약 완료 | `SUBMITTED` · `SELECTED` · `RESERVE` · `CONTRACTED` |
| `HOUSING_SEARCH` | 물색형 | 신청 완료 · 입주대상자 선정 · 계약 완료 | `SUBMITTED` · `HOUSING_SELECTED` · `CONTRACTED` |
| `null` | 공고 미연결, 또는 공고 절차를 정하지 못함 | 숨김 | 위 상태 전부 |

모든 흐름에 종료 사유 3개와 `UNKNOWN`이 더해진다.

#### 정하는 규칙

BE가 공고의 `supply_frame`과 공고 일정(`notice_schedule`)으로 위에서부터 차례로 정한다. `schedule_pattern`은 11/06(-493)부터 AI가 채우지만 신청 방법마다 서류 시점이 다른 공고는 비어 있어, 신청 흐름은 지금처럼 일정 순서로 정한다. 스키마 문서도 비어 있으면 일정 순서로 정한다고 적었다(R4).

| 순서 | 조건 | 결과 |
| --- | --- | --- |
| 1 | 공고 미연결, 또는 `supply_frame` 미매핑 | `null` |
| 2 | `supply_frame`이 `SEARCH` | `HOUSING_SEARCH` |
| 3 | 일정이 하나도 없음 | `STANDARD` |
| 4 | `DOC_TARGET_ANNOUNCE`가 있음 | `STANDARD` |
| 5 | `DOC_SUBMIT`이 `WINNER_ANNOUNCE`보다 앞 | `STANDARD` |
| 6 | 그 밖 | `STANDARD_NO_DOC_TARGET` |

- 일정은 공고 현재 버전·현재 규칙 차수의 일정 전체다(신청 구분과 관계없음). 공개한 차수가 없으면 일정이 없는 것으로 본다(규칙 3)
- 규칙 5의 「앞」: 두 일정이 모두 확정 날짜(`FIXED`)이고 시작 날짜가 있으면 시작 날짜로 비교한다. 그렇지 않으면 공고 기재 순서로 비교한다. 둘 중 하나라도 없으면 규칙 5를 만족하지 않는다

- 규칙 3처럼 절차를 모르면 `STANDARD`로 둔다. 없는 선택지가 하나 더 보이는 쪽이 있는 상태를 못 고르는 쪽보다 낫다
- 대기자 모집은 이번 API에서 만들지 않는다. 추출 스키마에 판별 칸이 없다. 추출에 칸이 생기면 값과 규칙을 더한다
- 정정으로 흐름이 바뀌어 저장된 `status`가 선택지에 없으면, 배지는 그대로 보이고 진행 단계는 첫 칸이다. 회원이 고칠 때까지 상태를 자동으로 바꾸지 않는다

---

## B2 내 신청 목록

### Endpoint

```javascript
GET /me/housing-applications
```

### 역할

07 목록 카드(APP-05). 최근 등록순이고 정렬 파라미터는 없다. 카드 조립은 B1과 같은 규칙이다(-252). 로그인 필요. BE 티켓은 -252.

### Request — Query

| 파라미터 | 타입 | 설명 |
| --- | --- | --- |
| `scope` | enum | `ACTIVE`(진행 중) · `CLOSED`(종료). 07 탭은 값 하나씩 보낸다. 없으면 전체 |
| `noticeId` | string | 그 공고의 기록만. 공고 상세의 기록 버튼을 정하고, 2건 이상일 때 거른 목록을 보여 준다(결정 75) |

`CLOSED`는 종료 목록에 옮긴 기록(`completed: true`)이다. 나머지는 `UNKNOWN`·`CONTRACTED`를 포함해 `ACTIVE`다. B1 홈 카드와 같은 기준이다.

공고 상세의 기록 버튼(접수 상태 줄 오른쪽)은 `scope` 없이 `noticeId`만 보내 정한다. 종료 기록도 센다. 하단 버튼은 A14를 따른다.

| B2 결과 | 버튼 | 누르면 |
| --- | --- | --- |
| 0건 | 「+ 신청 기록」 | 07-3 ②, 공고 고정 |
| 1건 | 현재 상태 칩(「신청 완료 ▾」) | 그 기록 상세. 종료 기록이면 과거 신청 상세 |
| 2건 이상 | 「내 신청 2건 ▾」 | 그 공고 기록만 걸러진 목록. 진행 중·종료를 탭 없이 한 목록으로 보인다 |
| 조회 실패 | 표시하지 않음 | 공고 상세의 나머지는 그대로 보인다 |

### Response

```json
{
  "asOf": "2026-11-04T09:30:00+09:00",
  "items": [
    {
      "applicationId": "1024",
      "noticeId": "notice-lh-jeju",
      "agency": "LH",
      "noticeTitle": "제주 청년 매입임대",
      "corrected": false,
      "statusFlow": "STANDARD",
      "completed": false,
      "status": "DOCUMENT_TARGET",
      "terminationReason": null,
      "statusRecordedAt": "2026-10-20T14:02:00+09:00",
      "applicantType": "YOUTH",
      "supplyClass": "GENERAL",
      "priorityCategory": null,
      "assessment": {
        "assessmentState": "JUDGED",
        "failureReason": null,
        "rank": { "state": "RANKED", "value": 2 }
      },
      "nextSchedule": {
        "event": "DOC_SUBMIT",
        "point": "END",
        "sourceLabel": "서류 제출",
        "dateStatus": "FIXED",
        "date": "2026-11-10",
        "time": null
      },
      "nextTaskGuide": "SUBMIT_DOCUMENTS",
      "house": null
    }
  ]
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `asOf` | `BE` | D-day 기준 시각(KST) |
| `applicationId` | `DB` | B1과 같다 |
| `noticeId` | `DB` | 연결된 공고. 직접 입력이면 `null` → 「직접 입력」 |
| `agency` | `DB` | 공급기관 코드. 직접 입력이면 입력값, 없으면 `null` |
| `noticeTitle` | `DB` | 현재 공고 버전 제목. 직접 입력이면 `manual_notice_name` |
| `corrected` | `DB` | A11과 같다 |
| `statusFlow` | `BE` | 공고 절차에 따른 신청 상태 구성. 「Reference · 신청 관리 코드」의 「정하는 규칙」을 따른다 |
| `completed` | `DB` | 종료 목록 소속(`is_completed`). 「Reference · 신청 관리 코드」 |
| `status` · `terminationReason` | `DB` | 신청 상태와 종료 사유. 종료한 기록도 `status`는 마지막 진행 상태다 |
| `statusRecordedAt` | `DB` | 지금 상태를 앱에 기록한 시각 → 종료 카드 「2026.09.02 계약 완료로 기록」. 사건이 일어난 날이 아니다. 상태 변경 시각 칸이 없어 지금은 기록의 마지막 수정 시각(`updated_at`)이다. 상태가 아닌 칸을 고쳐도 바뀐다(-252) |
| `applicantType` · `supplyClass` | `DB` | B1과 같다. 없으면 `null` |
| `priorityCategory` | `DB` | 회원이 등록할 때 고른 선정순위(B10) `{answerState, rank}`. `answerState`는 `ANSWERED`·`UNKNOWN`·`NOT_PROVIDED`, `rank`는 `ANSWERED`일 때만 있다. 직접 입력이면 `null`. 예상 순위(`assessment.rank`)와 다르다. 칸별 답이 없는 기록(-310 전에 만든 기록)도 `null`이다 |
| `assessment` | `AI·BE` | B1과 같다. 종료 기록·공고 미연결·신청 구분 미기록이면 `null` |
| `nextSchedule` | `DB/BE` | 지금 신청 상태 다음의 공고 일정 하나(아래 규칙). `dateStatus`는 날짜 상태 `FIXED` · `TBD` · `INDIVIDUAL_NOTICE`, 확정이 아니면 `date`·`time`이 `null`. `time`은 `HH:mm`. 「다음 행동」(신청 상태별 할 일 안내)과 다르다. 종료 기록·공고 미연결이면 `null` |
| `nextTaskGuide` | `BE` | 카드 「다음 할 일」의 안내 코드(-837). 같은 기록의 B17 `guide`와 같은 값·같은 규칙이다(제출 기록·공고 절차·공고 행동을 본다). 값은 B17 「상태별 안내」의 코드(`WAIT_DOC_TARGET_ANNOUNCE` · `WAIT_RESULT_ANNOUNCE` · `SUBMIT_DOCUMENTS` · `SELECT_HOUSE_AND_CONTRACT` · `WAIT_RESERVE_TURN` · `SEARCH_HOUSE` · `CONTRACTED` · `REGISTER_STATUS` · `CLOSED`). 종료 기록은 `CLOSED`. `nextSchedule`과 달리 제출 기록을 보므로, 날짜 줄과 안내가 가리키는 일이 다를 수 있다 |
| `house` | `DB/BE` | 「주택 바로보기 ›」의 주택 `{recruitUnitId, houseType}`(-535). 등록(B10) 때 그 공고의 저장한 주택(F4)을 기록에 옮겨 적은 것이고, 지금 차수의 모집단위 id로 바꿔 준다. 주택 이름은 싣지 않는다(FE가 A15로 연다). 저장한 주택 없이 등록했거나, 직접 입력이거나, 지금 공고에 그 주택이 없으면 `null` → 버튼을 숨긴다. 진행 중·종료 모두 같다 |

### `nextSchedule` 규칙

공고 **현재 버전·현재 규칙 차수**의 일정에서 고른다(정정으로 바뀐 일정을 보이기 위해). 기록의 신청 구분 일정과 공통 일정만 쓰고, 신청 구분이 없으면 공통 일정만 쓴다. 상태별 후보를 앞에서부터 보고 아직 지나지 않은 첫 일정을 고른다.

| `status` | 후보 `event` |
| --- | --- |
| `SUBMITTED` | `DOC_TARGET_ANNOUNCE` → `WINNER_ANNOUNCE` |
| `DOCUMENT_TARGET` | `DOC_SUBMIT` → `WINNER_ANNOUNCE` |
| `SELECTED` · `RESERVE` · `HOUSING_SELECTED` | `HOUSE_SEARCH_DEADLINE` → `CONTRACT` |
| `UNKNOWN` | `DOC_TARGET_ANNOUNCE` → `DOC_SUBMIT` → `WINNER_ANNOUNCE` → `HOUSE_SEARCH_DEADLINE` → `CONTRACT` |
| `CONTRACTED`, 종료 기록 | 없음(`null`) |

- 지나지 않음: `FIXED`면 끝 날짜(없으면 시작 날짜)가 오늘(KST) 이후다. 오늘은 지나지 않은 것으로 본다. `TBD`·`INDIVIDUAL_NOTICE`는 날짜가 없으므로 지나지 않은 것으로 본다
- `point`: 시작과 끝이 다른 기간 일정이면 `END`이고 `date`·`time`은 끝 값이다. 하루짜리면 `null`이고 시작 값(없으면 끝 값)이다. A21과 같은 기준이다

### 빈 값·상태

| 경우 | 응답 | FE |
| --- | --- | --- |
| 그 탭 0건 | `items: []` | 탭은 그대로 두고 그 탭의 빈 화면. 전체 0건을 따로 구분하지 않는다 |
| 공고 미연결 | `noticeId`·`statusFlow`·`assessment`·`nextSchedule`이 `null` | 「직접 입력」, 일정 줄 없음 |
| 상태 모름 | `status: UNKNOWN` | 칩 「상태 모름」 + 「상태 등록하기」, 진행 단계는 첫 칸 |
| 판정 전·갱신 중·실패 | B1 표와 같다 | 예상 순위 생략, 카드는 그대로 |
| 계약 완료 | `completed: false`, `status: CONTRACTED`, `nextSchedule: null` | 진행 중 탭에 축하 안내와 「종료 목록으로 옮기기」. B1 카드와 같다 |
| 계약 완료 후 종료 | `completed: true`, `status: CONTRACTED`, `terminationReason: null` | 종료 탭 「계약 완료로 기록」 |
| 다음 일정 없음 | `nextSchedule: null` | FE가 `statusFlow`·`status`로 안내 문구를 만든다(「주택을 찾고 계약을 준비해요」) |
| 조회 실패 | 공통 오류(COM-04) | 캐시가 없으면 네트워크 오류 화면 + 「다시 시도」, 있으면 이전 내용 + 「최신 정보를 불러오지 못했어요 · 다시 시도」(COM-02). 기록 없음 화면으로 그리지 않는다 |

### 오류

| HTTP | code | 언제 |
| --- | --- | --- |
| `400` | `TYPE_MISMATCH` | 모르는 `scope` |
| `401` | `UNAUTHORIZED` | 로그인 필요 |

없는 `noticeId`는 오류가 아니라 `items: []`다.

### B2 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| 공고 정정 뒤 신청 구분을 어떻게 이을지. S3에서 정한다 | `BE` |
| `statusFlow` 규칙을 개발 DB 공고로 확인(당첨 먼저 공고는 샘플에 없음. -252는 테스트 픽스처로만 확인) | `BE` |

---

## B3 신청 상세

### Endpoint

```javascript
GET /me/housing-applications/{applicationId}
```

### 역할

07-6 상세와 종료 상세의 기록 정보(APP-02·03). 진행 중·종료가 같은 API다. 공고 정보는 주지 않고 `noticeId`로 A14를 부른다. 로그인 필요. BE 티켓은 -252(-242의 과거 신청 상세를 합침).

### Response

공고 연결 기록:

```json
{
  "applicationId": "1024",
  "noticeId": "notice-lh-jeju",
  "manualNotice": null,
  "track": {
    "trackId": "track-youth",
    "applicantType": "YOUTH",
    "supplyClass": "GENERAL"
  },
  "priorityCategory": null,
  "answers": null,
  "assessment": {
    "assessmentState": "JUDGED",
    "failureReason": null,
    "rank": { "state": "RANKED", "value": 2 }
  },
  "statusFlow": "STANDARD",
  "completed": false,
  "status": "DOCUMENT_TARGET",
  "terminationReason": null,
  "statusRecordedAt": "2026-10-20T14:02:00+09:00",
  "submissions": [
    { "stage": "REVIEW", "submittedOn": null, "recordedAt": "2026-10-21T10:00:00+09:00" }
  ],
  "house": { "recruitUnitId": "RU-c8036b71-B08-2-12", "houseType": "29" }
}
```

직접 입력 기록:

```json
{
  "applicationId": "1031",
  "noticeId": null,
  "manualNotice": {
    "name": "2024 대구 청년 매입임대",
    "agency": "LH",
    "url": null
  },
  "track": null,
  "priorityCategory": null,
  "answers": null,
  "assessment": null,
  "statusFlow": null,
  "completed": false,
  "status": "UNKNOWN",
  "terminationReason": null,
  "statusRecordedAt": "2026-10-20T14:02:00+09:00",
  "submissions": [],
  "house": null
}
```

공고 연결 기록은 `priorityCategory`·`answers`가 B10에서 저장한 칸별 답으로 채워진다. 직접 입력 기록과 -310 전에 만든 기록은 `null`이다.

```json
{
  "priorityCategory": { "answerState": "ANSWERED", "rank": 3 },
  "answers": {
    "applicantType": { "answerState": "ANSWERED", "value": "YOUTH", "basis": "ASSESSMENT" },
    "supplyClass": { "answerState": "UNKNOWN" },
    "priorityCategory": { "answerState": "ANSWERED", "rank": 3, "conditionId": "R-rank3", "optionId": "track-youth:R-rank3", "basis": "USER" }
  }
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `noticeId` | `DB` | A14와 [공고 상세 보기]에 쓴다. 직접 입력이면 `null` |
| `manualNotice` | `DB` | 직접 입력 기록의 공고명·공급기관·링크. 공고 연결 기록이면 `null` |
| `track` | `DB` | 기록한 신청 구분. 없으면 `null` |
| `priorityCategory` | `DB` | B2와 같다 |
| `answers` | `DB` | 등록·수정 때 저장한 칸별 값과 입력 상태. B10 응답 `answers`와 같은 모양이다. 수정 화면은 선정순위 `optionId`로 고른 값을 채운다. 직접 입력이면 `null` |
| `assessment` | `AI·BE` | B2와 같다 |
| `statusFlow` · `completed` · `status` · `terminationReason` · `statusRecordedAt` | `DB/BE` | B2와 같다 |
| `submissions[]` | `DB` | 제출 기록(`document_submission_fact`). 서류 단계 순서(`APPLY`·`REVIEW`·`CONTRACT`·`AFTER_HOUSING`). 없으면 `[]` |
| `submissions[].stage` | `DB` | 서류 단계 |
| `submissions[].submittedOn` | `DB` | 실제 제출일. 모르면 `null`이고 기록 시각으로 채우지 않는다 |
| `submissions[].recordedAt` | `DB` | 앱에 기록한 시각 |
| `house` | `DB/BE` | B2와 같다(-535). 상세의 「주택 바로보기 ›」 |

### 오류

| HTTP | code | 언제 |
| --- | --- | --- |
| `401` | `UNAUTHORIZED` | 로그인 필요 |
| `404` | `APPLICATION_NOT_FOUND` | 없는 기록이거나 본인 기록이 아님. 숫자가 아닌 `applicationId`도 같다 |

---

## B4 신청 상태 변경

### Endpoint

```javascript
PUT /me/housing-applications/{applicationId}/status
```

### 역할

07-1 상태 변경 시트 저장과 계약 완료 카드의 「종료 목록으로 옮기기」(APP-02). 로그인 필요. BE 티켓은 -186.

### Request

```json
{
  "status": "CLOSED",
  "terminationReason": "WITHDRAWN"
}
```

| 필드 | 필수 | 설명 |
| --- | --- | --- |
| `status` | 예 | 그 기록의 `statusFlow` 선택지와 `CLOSED`·`UNKNOWN`. `statusFlow`가 `null`이면(직접 입력·절차 미상) 위 상태 전부 |
| `terminationReason` | `CLOSED`일 때만 | 다른 상태에서는 보내지 않는다. 시트는 미선정·취소·포기·그 외 종료만 보내고, 계약 완료 카드의 버튼은 `CONTRACT_COMPLETED`를 보낸다 |

날짜와 예비순번은 받지 않는다.

### Response

200 + `{ "success": true }`. `data`는 없다. FE는 B3을 다시 부른다.

### 규칙

- `CONTRACTED`로 저장해도 종료되지 않는다. 회원이 계약 완료 카드의 버튼을 누르면 `CLOSED` + `CONTRACT_COMPLETED`를 보내고, 서버는 `completed: true` + `status: CONTRACTED` + 사유 `null`로 저장해 종료 탭으로 간다
- 그 밖의 사유로 `CLOSED`를 보내면 진행 상태는 마지막 값을 두고 `completed: true`와 사유를 저장한다
- `CONTRACT_COMPLETED`는 지금 상태가 `CONTRACTED`일 때만 받는다
- 중간 단계를 건너뛰어도 된다. 지금 상태에서 어느 상태로든 바꿀 수 있다. 종료 기록에 진행 상태를 보내면 진행 중으로 되돌아간다
- 같은 값을 보내도 절차 검사를 먼저 한다. 정정으로 절차에서 빠진 상태를 그대로 다시 보내면 400 `STATUS_NOT_IN_FLOW`다
- 값이 실제로 바뀌면 입력 버전을 +1 한다. 같은 값이면 저장만 성공으로 답하고 올리지 않는다(공통 정책 4)
- 저장할 때 판정·중복 대조를 돌리지 않는다
- 상태를 고쳐도 실제 해지·포기 기록을 만들지 않는다
- `SELECTED`·`RESERVE`·`HOUSING_SELECTED`로 바꾸면 `selection_facts_json`에, `CONTRACTED`로 바꾸면 `contract_facts_json`에 사실을 남긴다. 계약일은 넣지 않는다. 진행 중 상태로 되돌릴 때 사실을 지울지는 화면에 쓰게 될 때 정한다
- 이 신청의 상태 확인 건(07-5, B18)은 저장 뒤 다음 B18 조회에서 해소된다. B18이 상태로 다시 계산하므로 B4가 따로 해소 기록을 남기지 않는다(-313)
- 판정 요청의 `applicationStatus`에 이 값을 넣는다. 제출 기록은 `submittedDocStages`다. 지금은 임시 프로필 값이라 -186에서 잇는다

### 오류

| HTTP | code | 언제 |
| --- | --- | --- |
| `400` | `VALIDATION_FAILED` | `status` 없음, `CLOSED`인데 `terminationReason` 없음, `CLOSED`가 아닌데 있음 |
| `400` | `MALFORMED_REQUEST` | 모르는 코드 값 |
| `400` | `STATUS_NOT_IN_FLOW` | 그 공고 절차에 없는 상태, `CONTRACTED`가 아닌데 `CONTRACT_COMPLETED`를 보냄 |
| `401` | `UNAUTHORIZED` | 로그인 필요 |
| `404` | `APPLICATION_NOT_FOUND` | 없는 기록이거나 본인 기록이 아님 |

### 동시 수정

A6처럼 `If-Match`를 쓰지 않고 마지막 저장을 따른다. 다른 기기를 함께 쓸 가능성이 적어 충돌 감지는 두지 않는다.

---

## B5 제출 기록

### Endpoint

```javascript
PUT /me/housing-applications/{applicationId}/submissions/{stage}
```

### 역할

「제출했어요」(APP-02). 신청 상태가 아니라 제출 사실을 기록한다. 로그인 필요. BE 티켓은 -186.

### Request

본문 없음. 5.2에서 FE는 `stage`에 `REVIEW`만 보낸다. PRE-06 매핑표에서 서류제출 대상은 언제나 심사 단계다. 당첨 먼저 공고의 할 일 체크(결정 67)는 S2-C에서 같은 기록을 쓴다.

### Response

200 + `{ "success": true }`. `data`는 없다. FE는 B3을 다시 부른다.

### 규칙

- 한 기록·한 단계에 1건이다. 이미 있으면 그대로 성공이고 입력 버전을 올리지 않는다
- 새로 기록하면 입력 버전을 +1 한다
- `submitted_on`은 `null`로 둔다. 기록 시각은 `recorded_at`에 남는다
- 07-5 「제출했나요?」 확인 건(B18)은 저장 뒤 다음 B18 조회에서 해소된다. B6으로 취소하면 조건이 맞는 확인 건이 다시 생긴다(숨김 설정은 따른다, -313)

### 오류

| HTTP | code | 언제 |
| --- | --- | --- |
| `400` | `TYPE_MISMATCH` | 모르는 `stage` |
| `401` | `UNAUTHORIZED` | 로그인 필요 |
| `404` | `APPLICATION_NOT_FOUND` | 없는 기록이거나 본인 기록이 아님 |
| `409` | `APPLICATION_CLOSED` | 종료 기록(`completed: true`) |

---

## B6 제출 취소

### Endpoint

```javascript
DELETE /me/housing-applications/{applicationId}/submissions/{stage}
```

### 역할

「제출 취소」(APP-02). 앱 기록만 되돌린다. 로그인 필요. BE 티켓은 -186.

### Response

200 + `{ "success": true }`. `data`는 없다. FE는 B3을 다시 부른다. 「앱 기록만 바뀌고 기관에 낸 서류는 취소되지 않아요」는 FE 고정 문구다.

### 규칙

- 기록을 지우면 입력 버전을 +1 한다
- 기록이 없어도 성공이고 입력 버전을 올리지 않는다

### 오류

B5와 같다.

---

## B7 앱 기록 삭제

### Endpoint

```javascript
DELETE /me/housing-applications/{applicationId}
```

### 역할

종료 상세의 「앱에서 기록 삭제」(APP-03). 삭제 확인은 FE가 먼저 받는다(문구 「앱 기록만 지워져요. 기관에 낸 신청이나 결과는 바뀌지 않아요」는 FE 고정). 로그인 필요. BE 티켓은 -242(구현).

### Response

200 + `{ "success": true }`. `data`는 없다. FE는 종료 목록으로 돌아가 B2를 다시 부르고 토스트를 띄운다.

### 규칙

- 종료 목록 기록(`completed: true`)만 지울 수 있다. 진행 중 기록을 잘못 등록했으면 종료로 바꾼 뒤 지운다
- 그 기록의 준비 항목·제출 기록·상태 확인 안내 숨김 설정·사용자 할 일도 함께 지운다(DB `ON DELETE CASCADE`)
- 입력 버전을 +1 한다. 종료 기록은 판정 요청 `history.records`에 들어가기 때문이다
- 마지막 기록을 지워도 「신청한 적 없음」으로 해석하지 않는다. 회원의 이력 인지 값(`history_awareness`)과 다른 기록은 바꾸지 않는다
- 중복신청 안내(B14·B15·카드)는 진행 중 기록만 대조하므로 지운 종료 기록은 원래 대조에 없다

### 오류

| HTTP | code | 언제 |
| --- | --- | --- |
| `401` | `UNAUTHORIZED` | 로그인 필요 |
| `404` | `APPLICATION_NOT_FOUND` | 없는 기록이거나 본인 기록이 아님 |
| `409` | `APPLICATION_NOT_CLOSED` | 진행 중 기록 |

---

## 신청 관리 FE 고정 항목

서버가 주지 않고 FE에 둔다.

| 항목 | FE 기준 |
| --- | --- |
| 상태 변경 선택지·진행 단계 칸 | `statusFlow` 표 |
| 시트의 「서류 제출은 상세의 '제출했어요'로 기록해요」 | `statusFlow`가 `STANDARD`일 때만 |
| 상태·종료 사유 라벨 | `status`·`terminationReason` |
| 종료 상세 화면, 삭제 버튼 노출 | `completed`면 종료 |
| 시트의 선택값 | `completed`이고 `status`가 `CONTRACTED`면 「계약 완료」를 고른 상태로 연다. 고른 값이 그대로면 저장하지 않는다 |
| 계약 완료 축하 안내·종료 버튼 | `status`가 `CONTRACTED` |
| 종료 상세 「확인된 이력」 | `completed`이고 `status`가 `CONTRACTED`면 「계약 완료 이력 있음 · 실제 계약일 미입력」, 그 밖은 칸을 표시하지 않음 |
| 「직접 입력」 | `noticeId`가 `null` |
| 공고 상세 기록 버튼 | B2 `noticeId` 결과 건수. 표는 B2 참고 |
| 요약 줄 | `applicantType`·`supplyClass`와 순위를 잇는다. 회원이 고른 선정순위(`priorityCategory.rank`)가 있으면 「1순위」, 없으면 예상 순위(`assessment.rank`)로 「예상 2순위」 |
| 종료 카드 기록 줄 | `statusRecordedAt` + 사유별 문구(「계약 완료로 기록」·「결과 등록」·「취소로 기록」) |
| 「제출했어요」·제출 완료 표시 | `DOCUMENT_TARGET`이고 `submissions`에 `REVIEW`가 있는지 |
| 안내 문구 | 상태 모름 안내, 계약 완료 축하 안내, 「잘못 고른 상태는 그냥 바꾸면 돼요」, 제출 취소 안내, 삭제 확인 |
| D-day | `asOf`와 `nextSchedule` |

---

> **신청 기록 등록** · 공고 검색, 입력 정보, 공고 연결 등록, 직접 입력 등록, 입력 내용 수정을 다룬다. 호출 흐름은 위 「등록 호출 흐름」 참고.

## B8 신청 기록용 공고 검색

### Endpoint

```javascript
GET /me/housing-applications/notice-search
```

### 역할

07-3 ① 「검색」. 회원이 과거 또는 현재 신청한 공고를 찾는다(APP-01). 로그인 필요.

A11 `GET /notices`를 쓰지 않는 이유: A11은 마감 후 30일까지만 보이고 접수 상태 순으로 정렬한다. 신청 기록은 오래전에 마감된 공고도 찾아야 한다. 그래서 A11과 합치지 않고 따로 둔다(-406).

### Request — Query

| 파라미터 | 타입 | 설명 |
| --- | --- | --- |
| `q` | string | 필수. 검색어. 공고명(모든 공고 버전 제목)·공급기관명·지역명 부분 일치. 앞뒤 공백 제거. 200자까지. 비었거나 공백뿐이면 400 |
| `page` | int | 0부터. 기본 0. 음수면 400 |
| `size` | int | 1~20. 기본 20. 범위 밖이면 400 |

규칙:

- 노출 범위: 수집된 공고 전부. 마감·취소 공고 포함(기간 제한 없음)
- 정렬(고정): 공고일 최신순. 공고일을 모르는 공고는 맨 뒤
- 공고당 카드 1장(현재 공고 버전). 현재 버전이 없는 공고는 공고 제목으로 보이고 `noticeDate`·`region`은 `null`, `canceled`는 `false`다

### Response

```json
{
  "page": 0,
  "size": 20,
  "hasNext": false,
  "totalCount": 1,
  "items": [
    {
      "noticeId": "notice-lh-jeju",
      "title": "제주지역본부 청년 매입임대주택 예비입주자 모집공고",
      "agency": "LH",
      "region": {
        "nationwide": false,
        "first": { "province": "제주", "district": "제주시" },
        "otherCount": 0
      },
      "noticeDate": "2026-10-02",
      "canceled": false,
      "recordedCount": 0
    }
  ]
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `page` · `size` · `hasNext` · `totalCount` | `BE` | A11과 같은 이름. `totalCount` → 화면 「검색 결과 1건」 |
| `noticeId` | `DB` | B9·B10에 넘긴다. A1·A14와 같은 ID |
| `title` | `DB` | 현재 공고 버전 제목. 「[정정공고]」 접두어를 뗀다(A11과 같음) |
| `agency` | `DB` | 공급기관 코드 |
| `region` | `DB/BE` | A11 카드와 같은 모양. 모르면 `null` |
| `noticeDate` | `DB` | 공고일. 원문에서 못 찾으면 `null`(수집일로 채우지 않음) |
| `canceled` | `DB` | 취소공고. FE 「공고 취소」 표시. 기록은 막지 않는다 |
| `recordedCount` | `DB/BE` | 이 회원이 이 공고에 남긴 공고 연결(`LINKED`) 기록 수. 종료 목록 기록(`completed: true`)도 센다 |

FE:

```text
카드 제목 : title
보조 줄  : LH · 2026.10.02 · 제주시     (agency · noticeDate · region)
이미 기록 : recordedCount 1 이상 → 「기록함」 표시. 「다음」은 그대로 ②로
```

### 빈 값

| 경우 | 응답 | FE |
| --- | --- | --- |
| 결과 0건 | `items: []`, `totalCount: 0` | 「공고를 찾지 못했나요? · 직접 입력하기」 강조. `검토 필요`: 화면 없음 |
| 지역 미확인 | `region: null` | 보조 줄에서 지역 생략 |
| 공고일 미확인 | `noticeDate: null` | 보조 줄에서 날짜 생략 |
| 조회 실패 | 공통 오류(COM-04) | 결과 자리에 「다시 시도」. 0건으로 그리지 않는다 |

### 오류

| HTTP | code | 언제 |
| --- | --- | --- |
| `400` | `VALIDATION_FAILED` | 검색어 없음·공백뿐·200자 초과, `page`·`size` 범위 밖 |
| `401` | `UNAUTHORIZED` | 로그인 필요 |

### 화면·기획과 다르게 정한 것

| 항목 | Figma | 정한 것 |
| --- | --- | --- |
| 카드 보조 줄 | 「LH · 2026.10.20 · 제주」 | 공고일은 `noticeDate`(제주 공고는 2026.10.02). ②·④ 공고 카드와 같은 값이 나오도록 Figma를 고친다 |
| 결과 선택 | 선택 상태 없음 + 「다음」 | 카드를 고르기 전에는 「다음」 비활성. 선택 상태 디자인 필요 |
| 「직접 입력하기」 | 카드 | API 없음. 검색어를 직접 입력 1/2의 공고명에 미리 채운다(FE) |

### BE 구현(-406)에서 정한 것

| 항목 | 정한 것 |
| --- | --- |
| 경로 | 저장소 관례대로 `/api`를 붙인 `GET /api/me/housing-applications/notice-search` |
| A11과 합칠지 | 따로 둔다. A11은 마감 30일 제한·접수 상태 정렬·판정 집계가 기본이고 응답 모양도 다르다 |
| 입력 검증 | `q` 필수·최대 200자, `page` 0 이상, `size` 1~20. 어기면 400 `VALIDATION_FAILED`. `%`·`_`는 글자로 찾는다 |
| 공급기관명 | 코드와 정식 이름을 고정 대응한다. LH 한국토지주택공사 · SH 서울주택도시공사 · GH 경기주택도시공사 |
| 지역명 | 현재 공고 버전 모집단위의 지역명·별칭(A11과 같음) |
| 정렬 동점 | 공고일이 같으면 나중에 등록된 공고(내부 ID 역순) 먼저 |
| `recordedCount` | 공고 연결(`LINKED`) 기록만 센다. 직접 입력 기록은 공고가 없어 세지 않는다 |

---

## B9 신청 기록 입력 정보

### Endpoint

```javascript
GET /me/notices/{noticeId}/housing-application-form
```

### 역할

07-3 ② 진입 때 한 번 부른다. 이 공고를 기록할 때 받을 칸(신청자 유형·공급구분·선정순위), 선택지, 추천값, ③에 쓸 `statusFlow`를 내린다. 선택 시트·③·④은 이 응답을 그대로 쓰고 다시 부르지 않는다. 로그인 필요.

Python 판정을 실행하지 않는다. 선택지는 공고의 신청 구분(A1 `tracks[]`)과 선정순위 규칙(A5 `rankLevels`)에서, 추천값은 저장된 판정 기록·내 신청 구분(A6)에서 만든다.

### Request

#### Path

| 필드 | 타입 | 담당 | 설명 |
| --- | --- | --- | --- |
| `noticeId` | string | `FE → BE` | B8에서 고른 공고 ID. 영문·숫자·`_.-` 1~128자. 형식이 틀리면 400 `VALIDATION_FAILED` |

Body 없음.

### Response

```json
{
  "notice": {
    "noticeId": "notice-lh-jeju",
    "title": "제주지역본부 청년 매입임대주택 예비입주자 모집공고",
    "agency": "LH",
    "region": { "nationwide": false, "first": { "province": "제주", "district": "제주시" }, "otherCount": 0 },
    "noticeDate": "2026-10-02"
  },
  "statusFlow": "STANDARD",
  "tracks": [
    { "trackId": "track-youth", "applicantType": "YOUTH", "supplyClass": "GENERAL" },
    { "trackId": "track-student", "applicantType": "STUDENT", "supplyClass": "GENERAL" },
    { "trackId": "track-jobseeker", "applicantType": "JOB_SEEKER", "supplyClass": "GENERAL" }
  ],
  "fields": {
    "applicantType": {
      "inputMode": "PREFILLED",
      "suggested": "YOUTH",
      "suggestedBasis": "ASSESSMENT"
    },
    "supplyClass": {
      "inputMode": "HIDDEN",
      "suggested": null,
      "suggestedBasis": null
    },
    "priorityCategory": {
      "inputMode": "SELECT",
      "suggested": null,
      "suggestedBasis": null
    }
  },
  "priorityCategoryOptions": [
    {
      "optionId": "track-youth:R-rank1-basic",
      "trackId": "track-youth",
      "rank": 1,
      "conditionId": "R-rank1-basic",
      "itemCode": "WELFARE_BASIC",
      "sourceLabel": "「국민기초생활보장법」 제7조에 따른 생계·의료·주거급여 중 어느 하나에 해당하는 급여를 받는 수급자 가구",
      "regionLabel": null,
      "subjectLabel": null
    },
    {
      "optionId": "track-youth:R-rank3",
      "trackId": "track-youth",
      "rank": 3,
      "conditionId": "R-rank3",
      "itemCode": "INCOME_ASSET",
      "sourceLabel": "본인의 월평균 소득이 전년도 도시근로자 1인 가구 월평균소득 100% 이하",
      "regionLabel": null,
      "subjectLabel": null
    }
  ]
}
```

예시는 줄였다. 제주 청년 매입은 신청 구분마다 선정순위 선택지 5개(1순위 수급자·한부모가족·차상위계층, 2순위, 3순위)가 온다.

#### 최상위 필드

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `notice` | `DB` | ②·④ 공고 카드. B8 카드의 `noticeId`·`title`·`agency`·`region`·`noticeDate`와 같은 이름·규칙(`canceled`·`recordedCount`는 없다) |
| `statusFlow` | `BE` | 「Reference · 신청 관리 코드」와 같은 값 `STANDARD` · `STANDARD_NO_DOC_TARGET` · `HOUSING_SEARCH`. ③ 선택지를 FE 고정 표에서 고른다. 정하지 못하면 `null` |
| `tracks[]` | `DB` | 공고의 신청 구분 목록. 신청자 유형·공급구분 선택지는 FE가 여기서 만든다 |
| `fields` | `BE` | 칸 세 개의 표시 방식과 추천값 |
| `priorityCategoryOptions[]` | `추출 DB` | 선정순위 선택지. 신청 구분별. `regionLabel`은 규칙 거주지 조건의 지역 요약(「대전광역시 유성구 거주」·「천안시·아산시 외 4곳 거주」·「그 밖의 지역 거주」), 거주지 조건이 없으면 `null`. `subjectLabel`은 규칙 대상 이름을 다듬은 값(「국가유공자 등 또는 그 유족」), 순위만 말하거나 비면 `null`(-672) |

### 칸과 선택지

②의 칸은 순서대로 **신청자 유형 → 공급구분 → 선정순위**다. 앞 칸을 고르면 뒤 칸은 그 조합에 있는 선택지만 보인다.

| 칸 | 용어사전 | 선택지 출처 | FE 표기 |
| --- | --- | --- | --- |
| 신청자 유형 | Applicant Category | `tracks[].applicantType` 중복 제거 | `YOUTH` → 청년 (19~39세) |
| 공급구분 | Supply Category | 고른 신청자 유형의 `tracks[].supplyClass` | `GENERAL` → 일반공급, `PRIORITY` → 우선공급 |
| 선정순위 | Priority Category | 고른 신청 구분(`trackId`)의 `priorityCategoryOptions[]` | 아래 |

선정순위 표기:

```text
3순위
같은 순위에 선택지가 여럿이면 itemCode를 붙인다
  WELFARE_BASIC         → 1순위 · 수급자
  WELFARE_SINGLE_PARENT → 1순위 · 한부모가족
  WELFARE_NEAR_POVERTY  → 1순위 · 차상위계층
  itemCode가 위에 없고 regionLabel 있음 → 2순위 · regionLabel (예: 2순위 · 대전광역시 유성구 거주)
  위 둘이 없고 subjectLabel 있음      → 1순위 · subjectLabel (예: 1순위 · 국가유공자 등 또는 그 유족)
  둘 다 없음            → 1순위 · sourceLabel
```

모든 칸의 시트 마지막 줄에 FE가 「기억나지 않아요」를 붙인다. 고르면 그 칸은 `UNKNOWN`이다.

선정순위 시트 안내(「신청할 때 고른 순위를 선택해 주세요. 신청 후에는 바꿀 수 없어요.」)는 FE 고정 문구다.

### `fields.*.inputMode`

공고 전체 기준으로 BE가 정한다. 화면 분기(Figma 「07-3 ② 신청 항목 선택 · 분기」)를 정한다.

| 값 | 조건 | FE |
| --- | --- | --- |
| `HIDDEN` | 공고 전체에서 선택지가 0~1개라 물을 필요가 없음(예: 제주는 공급구분이 일반공급 하나) | 칸을 만들지 않는다. 선택지가 1개면 그 값을 자동으로 쓴다(`basis: AUTO`). 세 칸 모두 `HIDDEN`이면 ②를 건너뛰고 ③ |
| `PREFILLED` | 선택지 여러 개 + `suggested` 있음 | `suggested`로 채운 드롭다운. 바꿀 수 있다 |
| `SELECT` | 선택지 여러 개 + 추천 없음 | 「선택해 주세요」 |

앞 칸을 고른 뒤 뒤 칸의 선택지가 1개만 남으면 FE가 자동 선택하고 「하나뿐이라 자동으로 선택했어요」를 보인다(`basis: AUTO`).

### `suggested` 정하는 순서 (신청자 유형)

신청유형 처리 규칙(후보만 계산, 확정은 회원)을 따른다.

| 순서 | 조건 | `suggested` | `suggestedBasis` |
| --- | --- | --- | --- |
| 1 | 내 신청 구분을 지정함(A6) | 그 신청 구분의 신청자 유형 | `MY_TRACK` |
| 2 | 현재 기준 판정 기록이 있고 `idStatus: MATCH`인 신청자 유형이 하나 | 그 유형 | `ASSESSMENT` |
| 3 | `MATCH` 유형이 여럿(예: 청년이면서 신혼부부) / 하나도 없음 / 판정 전(`NOT_EVALUATED`) | `null` | `null` |

- 추천은 판정을 새로 실행하지 않는다. A1 재사용 기준으로 현재 판정이 없으면 3번이다
- 공급구분은 1번(A6)일 때만 추천한다
- 선정순위는 항상 `null`. 신청 후 바꿀 수 없는 값이라 예상 순위(A4)로 채우지 않는다

### 빈 값·상태

| 경우 | 응답 | FE |
| --- | --- | --- |
| 세 칸 모두 물을 필요 없음 | 모두 `inputMode: HIDDEN` | ② 건너뜀, 헤더 1/3~3/3 |
| 판정 전(프로필 없음) | `suggested: null` | 칸 모두 「선택해 주세요」 |
| 선정순위 규칙 미추출 | `priorityCategoryOptions: []`, `priorityCategory.inputMode: HIDDEN` | 선정순위 없이 기록. 서류 선별이 제한된다 |
| 판정 미지원 공고(`NOT_SUPPORTED`) | 신청 구분은 있으면 내린다. 판정 추천(`ASSESSMENT`)은 없고, 내 신청 구분(A6)이 있으면 `MY_TRACK` 추천은 나온다 | 그대로 기록 가능 |
| 공고 없음(현재 버전 없음 포함) | `404 NOTICE_NOT_FOUND` | ①로 돌아감 |
| 공고 ID 형식 오류 | `400 VALIDATION_FAILED` | ①로 돌아감 |
| 조회 실패 | 공통 오류(COM-04) | 「다시 시도」 |

### 화면·기획과 다르게 정한 것

| 항목 | Figma | 정한 것 |
| --- | --- | --- |
| 「공급구분」 칸 | 1순위 세부 3개·2·3순위를 담음 | 용어사전상 순위는 **선정순위**다. 제주는 공급구분 칸을 숨기고 「선정순위」 칸으로 받는다. Figma 칸 이름 수정 필요 |
| 「신청유형」 칸 이름 | 신청유형 | 용어사전 표제는 「신청자 유형」. 화면 라벨을 맞출지 결정 필요 |
| 신청 대상(모집단위·주택형) | 받지 않음 | 1차는 받지 않는다. 용어사전의 신청 기록 정의에는 들어 있으므로 중복신청 검토(-188)에 필요해지면 칸을 추가 |
| 추천 안내 문구 | 「프로필 기준으로 채웠어요」 빠짐 | `suggestedBasis`는 남겨 두고 문구는 FE가 정한다 |

### BE 구현(-241)

- `GET /api/me/notices/{noticeId}/housing-application-form`. housingapplication 모듈 `HousingApplicationFormService`가 공고 모듈(`NoticeQueryRepository`·`NoticeTrackQueryRepository`·`NoticeDetailService.getNoticeBasics`)과 판정 모듈(`MyTrackService.findMyTrackId`·`NoticeAssessmentService.getAssessment`)의 공개 계약을 조합한다
- `notice`의 제목·기관은 A11 카드, 지역 요약은 B8과 같은 계산이다
- 공개한 분석 결과(규칙 차수)가 없는 공고는 `tracks`·`priorityCategoryOptions`가 빈 배열이고 칸 셋이 모두 `HIDDEN`이다. `statusFlow`는 일정이 없으므로 단지형·호별형이면 `STANDARD`다
- `HIDDEN` 조건: 신청자 유형·공급구분은 공고 신청 구분의 값 종류가 0~1개, 선정순위는 모든 신청 구분에서 선택지가 1개 이하일 때다. `HIDDEN` 칸은 추천도 `null`이다
- 내 신청 구분(A6)이 지금 버전 신청 구분에 없으면(정정으로 없어짐) 판정 추천으로 넘어간다. 판정 추천은 A1이 `JUDGED`이고 `CURRENT`일 때만 쓴다
- 선정순위 선택지는 A5와 같은 순위 규칙(`effect.kind = ASSIGN_RANK`)이다. 신청 구분 순서 → 순위 오름차순 → 공고 기재 순서. 신청 구분이 없는 공고 공통 순위 규칙은 A5처럼 뺀다
- `conditionId`는 규칙 id(`source_rule_id`, A3 `conditionId`와 같은 값)다. `itemCode`는 판정 엔진과 같은 규칙으로 정한다: `topic_code`, 없으면 `natural_key`의 마지막 조각(`UNSUPPORTED|…`는 `OTHER_UNSUPPORTED`). 그래서 지금은 `null`이 나오지 않는다(샘플 2·3순위는 `INCOME_ASSET`)
- `statusFlow`는 B1·B2·B3와 같은 규칙(`housingapplication/domain/ApplicationFlowRule`, -252)으로 정한다. 일정은 신청 구분과 상관없이 공고 전체를 본다
- 판정 입력은 아직 개발용 프로필이라(-402) 실제 회원은 판정 추천(`ASSESSMENT`)이 나오지 않는다

---

## B10 신청 기록 등록 — 공고 연결

### Endpoint

```javascript
POST /me/housing-applications
```

### 역할

07-3 ④ 등록 내용 확인의 「등록하기」. ①~③에서 들고 온 공고·칸별 답변·현재 상태를 한 번에 저장한다. 로그인 필요.

④ 화면은 들어올 때 부르는 API가 없다. 화면 값은 B9 응답과 회원이 고른 값이다.

직접 입력은 B11로 따로 저장한다. 받는 정보가 다르기 때문이다(공고 선택지 중에서 고름 / 공고 정보 자체를 적음).

### Request — Body

```json
{
  "noticeId": "notice-lh-jeju",
  "answers": {
    "applicantType": { "answerState": "ANSWERED", "value": "YOUTH", "basis": "ASSESSMENT" },
    "supplyClass": { "answerState": "ANSWERED", "value": "GENERAL", "basis": "AUTO" },
    "priorityCategory": { "answerState": "ANSWERED", "value": "track-youth:R-rank3", "basis": "USER" }
  },
  "status": "SUBMITTED",
  "terminationReason": null
}
```

「기억나지 않아요」를 고른 칸:

```json
"priorityCategory": { "answerState": "UNKNOWN" }
```

| 필드 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `noticeId` | string | 필수 | ①에서 고른 공고 ID. 형식은 B9와 같고 틀리면 400 |
| `answers.{칸}.answerState` | enum | — | `ANSWERED` · `UNKNOWN` · `NOT_PROVIDED`. `answers`나 칸을 보내지 않거나 `answerState`를 빼면 `NOT_PROVIDED`로 본다 |
| `answers.applicantType.value` | enum | `ANSWERED`일 때 | A1 신청자 유형 코드 |
| `answers.supplyClass.value` | enum | `ANSWERED`일 때 | A1 공급구분 코드 |
| `answers.priorityCategory.value` | string | `ANSWERED`일 때 | B9 `priorityCategoryOptions[].optionId` 그대로. FE는 해석하지 않는다 |
| `answers.{칸}.basis` | enum | `ANSWERED`일 때 | 값의 출처. `MY_TRACK`·`ASSESSMENT`(추천을 그대로 둠) · `AUTO`(선택지 1개) · `USER`(회원이 고르거나 바꿈) |
| `status` | enum | 필수 | ③ 신청 상태. 진행 상태 7개(`CLOSED` 없음). 「잘 모르겠어요」는 `UNKNOWN`(현재 상태 모름). 종료한 기록은 마지막 진행 상태, 모르면 `UNKNOWN` |
| `terminationReason` | enum \| null | 선택 | `NOT_SELECTED` · `WITHDRAWN` · `OTHER`. 보내면 종료 목록 기록(`completed: true`)으로 저장한다. FE의 「종료 · 사유」 선택은 `status: UNKNOWN` + 사유로 보낸다 |

규칙:

- BE는 `UNKNOWN`·`NOT_PROVIDED` 칸을 기본값으로 채우지 않는다. `UNKNOWN`·`NOT_PROVIDED` 칸에 `value`·`basis`가 있거나 `ANSWERED` 칸에 둘 중 하나가 없으면(`value`가 공백뿐이어도) 400
- `status`는 B9 `statusFlow`와 대조하지 않는다(B4와 다름). 그래서 FE ③ 선택지를 B4와 같게 둔다
- 고른 값은 공고 현재 버전의 B9 `tracks`·`priorityCategoryOptions`로 검사한다. 답한 신청자 유형·공급구분을 가진 신청 구분이 없거나, 선정순위 `value`가 선택지에 없으면 409 `OPTION_NOT_AVAILABLE`
- `trackId`는 신청자 유형·공급구분으로 하나로 정해질 때 저장한다. B9가 숨긴 칸(공고에 값이 하나뿐)은 `NOT_PROVIDED`여도 그 값으로 본다. `UNKNOWN` 칸은 정하지 않는다. 두 칸으로 정하지 못하면 고른 선정순위 선택지의 `trackId`를 쓴다. 정할 수 없으면 `trackId: null`
- 선정순위 선택지의 신청 구분이 답한 신청자 유형·공급구분이나 위에서 찾은 `trackId`와 다르면 400
- 같은 공고의 기록은 여러 건 허용한다. 공고와 신청 구분이 같은 기록이 이미 있으면 FE가 실수 저장인지 확인만 하고 막지 않는다
- 기록은 A6 내 신청 구분을 바꾸지 않는다
- 기록은 등록 당시 값으로 남는다. 프로필이 바뀌어도 고치지 않는다. 회원 입력 버전은 종료 목록 기록을 등록할 때만 올린다(아래 「저장 뒤 BE 처리」)

### Response — 201

```json
{
  "applicationId": "1024",
  "source": "LINKED",
  "noticeId": "notice-lh-jeju",
  "trackId": "track-youth",
  "answers": {
    "applicantType": { "answerState": "ANSWERED", "value": "YOUTH", "basis": "ASSESSMENT" },
    "supplyClass": { "answerState": "ANSWERED", "value": "GENERAL", "basis": "AUTO" },
    "priorityCategory": { "answerState": "ANSWERED", "rank": 3, "conditionId": "R-rank3", "optionId": "track-youth:R-rank3", "basis": "USER" }
  },
  "manualNotice": null,
  "status": "SUBMITTED",
  "completed": false,
  "terminationReason": null,
  "createdAt": "2026-11-04T10:00:00+09:00"
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `applicationId` | `DB` | 신청 기록 ID 문자열. B1과 같은 값. FE는 07-6 신청 상세로 이동 |
| `source` | `DB` | 항상 `LINKED`. 07 목록·07-6에서 연결 기록과 직접 입력 기록을 구분하는 값 |
| `noticeId` | `DB` | 요청 그대로 |
| `trackId` | `DB/BE` | 저장한 신청 구분. 정할 수 없으면 `null` |
| `answers` | `DB/BE` | 저장한 칸별 값과 입력 상태. B3 `answers`와 같다. 답한 칸은 `{answerState, value, basis}`, 선정순위는 `value` 대신 `{answerState, rank, conditionId, optionId, basis}`다. 모름·미입력 칸은 `answerState`만 온다 |
| `manualNotice` | `DB` | 항상 `null` |
| `status` | `DB` | 저장한 신청 상태 |
| `completed` · `terminationReason` | `DB` | 종료 목록 기록인지와 사유. B2와 같다 |
| `createdAt` | `DB` | 저장 시각(KST) |

### 저장 뒤 BE 처리

| 할 일 | 담당 |
| --- | --- |
| 신청 기록 저장(`source: LINKED`) | `BE/DB` |
| 그 공고에 저장한 주택(F4)이 있으면 실제 신청 대상으로 옮겨 적기(-535). B2·B3 `house`가 이 값이다. 요청 칸은 없고 FE가 할 일도 없다. 등록 뒤에 저장한 주택을 바꾸거나 처음 저장해도 이미 만든 기록은 그대로다 | `BE/DB` |
| 서류 선별·중복신청 검토·다음 행동이 다음 조회 때 최신 신청 기록으로 다시 계산되도록 변경 사실 기록(APP-01) | `BE` |

Python 판정은 실행하지 않는다. 진행 중 기록은 판정 입력 정보가 아니다(판정용 선택과 실제 신청 기록은 구분). 종료 목록 기록은 판정 요청 `history.records`에 실리므로(-242), `terminationReason`을 보낸 등록은 회원 입력 버전을 +1 한다. 진행 중 기록 등록은 올리지 않는다.

### 오류

| HTTP | code | 경우 | FE |
| --- | --- | --- | --- |
| `400` | `VALIDATION_FAILED` | 필수 값(`noticeId`·`status`) 없음, 공고 ID 형식 오류, `answerState`와 값·출처 불일치, 선정순위와 신청 구분 불일치 | ②로 돌아감 |
| `400` | `MALFORMED_REQUEST` | JSON 형식 오류, 모르는 enum 코드(`status: CLOSED`, `answerState`·`basis`·`terminationReason` 포함) | ②로 돌아감 |
| `401` | `UNAUTHORIZED` | 로그인 필요 | 로그인 |
| `404` | `NOTICE_NOT_FOUND` | 없는 공고(현재 버전 없음 포함) | ①로 돌아감 |
| `409` | `OPTION_NOT_AVAILABLE` | 고른 신청자 유형·공급구분·선정순위가 공고 현재 버전 선택지에 없음(정정공고 등) | B9를 다시 부르고 ②로 |
| `5xx` | — | 저장 실패 | 입력값을 유지한 채 「다시 시도」(COM-04) |

### 화면·기획과 다르게 정한 것

| 항목 | Figma | 정한 것 |
| --- | --- | --- |
| ④ 「중복신청 유의사항」 | 고정 문구 | 저장 전 중복신청 검토 API는 두지 않는다. 실제 검토 결과를 보이려면 -188과 함께 추가 |
| ④ 확인 행 | 신청유형 · 공급구분 · 현재 상태 | 제주는 「선정순위」 행으로 바꾼다. `UNKNOWN`이면 「모름」, `NOT_PROVIDED`면 「미입력」으로 구분해 보인다 |

---

## B11 신청 기록 등록 — 직접 입력

### Endpoint

```javascript
POST /me/housing-applications/manual
```

### 역할

07-3 · 직접 입력 확인(2/2)의 「등록하기」. 공고를 찾지 못한 회원이 1/2에서 적은 공고 정보와 현재 상태를 저장한다. 로그인 필요.

직접 입력 1/2·2/2 화면은 들어올 때 부르는 API가 없다. 칸이 고정이라 FE가 그린다.

### Request — Body

```json
{
  "name": "제주 청년 매입임대 2차",
  "status": "SUBMITTED",
  "terminationReason": null,
  "agency": "LH",
  "url": null
}
```

| 필드 | 타입 | 필수 | 화면 칸 | 설명 |
| --- | --- | --- | --- | --- |
| `name` | string | 필수 | 공고명 | 회원이 적은 공고명. DB `manual_notice_name`. 앞뒤 공백 제거. 200자까지. 비었거나 공백뿐이면 400 |
| `status` | enum | 필수 | 현재 상태 | 신청 상태. 「잘 모르겠어요」는 `UNKNOWN` |
| `terminationReason` | enum \| null | 선택 | 현재 상태 | B10과 같다. 보내면 종료 목록 기록 |
| `agency` | string \| null | 선택 | 공급기관 · 선택 | 자유 입력 문자열(코드로 바꾸지 않음). 앞뒤 공백 제거, 비우면 `null`. 100자까지 |
| `url` | string \| null | 선택 | 공고 링크 · 선택 | 공고문 주소. 호스트가 있는 http(s) 주소만. 2048자까지. 앞뒤 공백 제거, 비우면 `null`. FE가 먼저 확인, BE도 형식이 틀리면 400 |

규칙:

- 공고 ID·신청 구분·선정순위는 받지 않는다. 공고에 연결되지 않아 선택지를 알 수 없기 때문이다
- 현재 상태 선택지는 공고 절차를 몰라서 FE가 신청 상태 전체를 보인다
- 같은 공고명의 직접 입력 기록이 이미 있으면 FE가 실수 저장인지 확인만 하고 막지 않는다

### Response — 201

```json
{
  "applicationId": "1025",
  "source": "MANUAL",
  "noticeId": null,
  "manualNotice": {
    "name": "제주 청년 매입임대 2차",
    "agency": "LH",
    "url": null
  },
  "trackId": null,
  "answers": null,
  "status": "SUBMITTED",
  "completed": false,
  "terminationReason": null,
  "createdAt": "2026-11-04T10:00:00+09:00"
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `applicationId` | `DB` | 신청 기록 ID. B10과 같은 체계. FE는 07-6 신청 상세로 이동 |
| `source` | `DB` | 항상 `MANUAL` |
| `noticeId` | `DB` | 항상 `null` |
| `manualNotice` | `DB` | 저장한 공고명·공급기관·링크. B3과 같은 이름 |
| `trackId` · `answers` | `DB` | 항상 `null` |
| `status` · `completed` · `terminationReason` | `DB` | B10과 같다 |
| `createdAt` | `DB` | 저장 시각(KST) |

### 저장 뒤 BE 처리

| 할 일 | 담당 |
| --- | --- |
| 신청 기록 저장(`source: MANUAL`) | `BE/DB` |
| 중복신청 검토 대상에서 뺀다(결정 53). 일정·서류 선별·다음 행동도 제공하지 않는다(화면 안내 문구와 같은 규칙) | `BE` |

### 오류

| HTTP | code | 경우 | FE |
| --- | --- | --- | --- |
| `400` | `VALIDATION_FAILED` | 공고명·현재 상태 없음, 공고명·공급기관·링크 길이 초과, 링크 형식 오류 | 1/2로 돌아감 |
| `400` | `MALFORMED_REQUEST` | JSON 형식 오류, 모르는 상태·종료 사유 코드 | 1/2로 돌아감 |
| `401` | `UNAUTHORIZED` | 로그인 필요 | 로그인 |
| `5xx` | — | 저장 실패 | 입력값을 유지한 채 「다시 시도」(COM-04) |

### 화면·기획과 다르게 정한 것

| 항목 | Figma | 정한 것 |
| --- | --- | --- |
| 2/2 「공고 파일 · 없음」 | 행 있음 | 1/2에 파일 칸이 없어 받지 않는다. Figma에서 행을 빼거나, 받을 거면 파일 업로드 API와 `fileId`를 추가 `검토 필요` |
| 1/2 「공급기관」 | 자유 입력 | 문자열 그대로 저장. B1 `agency`는 코드인데 직접 입력은 입력값(B1과 같은 규칙) |
| 1/2 「현재 상태」 선택지 | 「신청 완료 ▾」 | 공고가 없어 `statusFlow`를 모른다. FE가 신청 상태 전체를 보인다. 상태 목록 API는 두지 않는다 |
| 공고 연결 | 「공고 연결 전」 문구 | 1차에 두지 않는다. 필요하면 공고를 검색해 새로 등록하고 직접 입력 기록은 종료 후 삭제한다. 표시는 「직접 입력」으로 바꾼다 |

---

## B12 입력 내용 수정 — 공고 연결

### Endpoint

```javascript
PUT /me/housing-applications/{applicationId}/answers
```

### 역할

신청 상세 「수정」과 과거 신청 상세 「입력 내용 수정」의 저장(APP-03). 공고 연결 기록의 신청자 유형·공급구분·선정순위를 고친다. 로그인 필요. BE 티켓은 -242(구현).

수정 화면은 07-3 ②를 다시 쓴다. 들어올 때 B9를 부르고 B3 `answers`로 칸을 채운다(선정순위는 `answers.priorityCategory.optionId`). ③·④는 거치지 않는다.

### Request — Body

```json
{
  "answers": {
    "applicantType": { "answerState": "ANSWERED", "value": "YOUTH", "basis": "USER" },
    "supplyClass": { "answerState": "ANSWERED", "value": "GENERAL", "basis": "AUTO" },
    "priorityCategory": { "answerState": "ANSWERED", "value": "track-youth:R-rank1-basic", "basis": "USER" }
  }
}
```

`answers`는 B10과 같다(선정순위 값 칸은 `value` = B9 `optionId`). 세 칸을 통째로 바꾸고, 보내지 않은 칸은 `NOT_PROVIDED`다.

### Response

200 + `{ "success": true }`. `data`는 없다. FE는 B3을 다시 부른다.

### 규칙

- `trackId`를 찾는 규칙, 기본값을 채우지 않는 규칙, 선정순위 검증은 B10과 같다
- 검사는 공고 **현재 버전**의 B9 선택지로 한다. 기록의 공고 버전·규칙 차수·신청 구분도 현재 버전 값으로 바꾼다
- 신청 상태는 받지 않는다. 상태는 B4로만 바꾼다
- 공고는 바꾸지 않는다
- 종료 기록도 고칠 수 있다
- 저장한 값(칸별 답·공고 버전·규칙 차수·신청 구분)과 같으면 아무것도 바꾸지 않고 성공으로 답한다
- 종료 목록 기록의 값이 바뀌면 입력 버전을 +1 한다(판정 요청 `history.records`). 진행 중 기록은 판정 입력이 아니라 올리지 않는다
- 저장하면 B2·B3 `statusRecordedAt`(행 수정 시각)도 바뀐다
- 저장할 때 판정·중복 대조를 돌리지 않는다. 다음 조회 때 최신 기록으로 다시 계산한다(B10과 같다)
- A6 내 신청 구분을 바꾸지 않는다
- 동시 수정은 B4처럼 마지막 저장을 따른다

### 오류

| HTTP | code | 경우 | FE |
| --- | --- | --- | --- |
| `400` | `VALIDATION_FAILED` | B10과 같은 입력 오류, 직접 입력 기록 | 수정 화면에 머문다 |
| `400` | `MALFORMED_REQUEST` | JSON 형식 오류, 모르는 enum 코드 | 수정 화면에 머문다 |
| `401` | `UNAUTHORIZED` | 로그인 필요 | 공통 처리 |
| `404` | `APPLICATION_NOT_FOUND` | 없는 기록이거나 본인 기록이 아님 | 목록으로 돌아감 |
| `404` | `NOTICE_NOT_FOUND` | 연결한 공고가 없어짐(현재 버전 없음 포함) | 목록으로 돌아감 |
| `409` | `OPTION_NOT_AVAILABLE` | 정정공고로 선택지가 사라짐 | B9를 다시 부른다 |
| `5xx` | — | 저장 실패 | 입력값을 유지한 채 「다시 시도」(COM-04) |

### 화면·기획과 다르게 정한 것

| 항목 | 기획·Figma | 정한 것 |
| --- | --- | --- |
| 수정 화면 | 기획안 「수정 → 07-3 ④」, Figma 프레임 없음 | ④에는 고치는 칸이 없어 ②를 다시 쓴다. Figma 프레임 추가 필요 |

---

## B13 입력 내용 수정 — 직접 입력

### Endpoint

```javascript
PUT /me/housing-applications/{applicationId}/manual-notice
```

### 역할

직접 입력 기록의 신청 상세 「수정」과 과거 신청 상세 「입력 내용 수정」의 저장(APP-03). 공고명·공급기관·링크를 고친다. 로그인 필요. BE 티켓은 -242(구현).

수정 화면은 직접 입력 1/2를 다시 쓰고 B3 `manualNotice`로 칸을 채운다. 현재 상태 칸은 보이지 않는다. 2/2는 거치지 않는다.

### Request — Body

```json
{
  "name": "2024 대구 청년 매입임대",
  "agency": "LH",
  "url": null
}
```

`name`·`agency`·`url`은 B11과 같다. 세 칸을 통째로 바꾼다.

### Response

200 + `{ "success": true }`. `data`는 없다. FE는 B3을 다시 부른다.

### 규칙

- 신청 상태는 받지 않는다. 상태는 B4로만 바꾼다
- 공고에 연결하지 않는다
- 종료 기록도 고칠 수 있다
- 같은 값(앞뒤 공백 정리 뒤)이면 아무것도 바꾸지 않고 성공으로 답한다
- 종료 목록 기록의 값이 바뀌면 입력 버전을 +1 한다. 진행 중 기록은 올리지 않는다(B12와 같다)
- 동시 수정은 B4처럼 마지막 저장을 따른다

### 오류

| HTTP | code | 경우 | FE |
| --- | --- | --- | --- |
| `400` | `VALIDATION_FAILED` | 공고명 없음, 길이 초과(B11과 같다), 링크 형식 오류, 공고 연결 기록 | 수정 화면에 머문다 |
| `400` | `MALFORMED_REQUEST` | JSON 형식 오류 | 수정 화면에 머문다 |
| `401` | `UNAUTHORIZED` | 로그인 필요 | 공통 처리 |
| `404` | `APPLICATION_NOT_FOUND` | 없는 기록이거나 본인 기록이 아님 | 목록으로 돌아감 |
| `5xx` | — | 저장 실패 | 입력값을 유지한 채 「다시 시도」(COM-04) |

---

## B14 공고 상세 중복신청 안내

### Endpoint

```javascript
GET /me/notices/{noticeId}/multiple-application-notices
```

### 역할

공고 상세 02의 중복신청 안내 줄(DUP-01). 본인의 진행 중 신청 기록을 이 공고와 대조한 안내 전체를 내린다. 로그인 필요. BE 티켓은 -377, 후속 FE는 -333이다.

A14와 분리한 호출이다. 대조가 실패해도 공고 상세 상단·하단 버튼에 영향을 주지 않는다. 판정 결과와 신청 버튼을 바꾸지 않으며 결과를 저장하지 않는다.

### Response

```json
{
  "totalCount": 3,
  "items": [
    {
      "applicationId": "1024",
      "restrictionId": "DX-M08-01",
      "restrictionCode": "DOC_SUBMITTED",
      "label": "CURRENT_RESTRICTION",
      "wording": "RESTRICTED",
      "sourceNoticeId": "N-M08",
      "sourceNoticeName": "제주 청년매입",
      "releaseEvent": "ANNOUNCEMENT",
      "releaseDate": "2026-12-14",
      "regionCheckRequired": false,
      "sameTypeNames": ["청년 매입임대", "든든전세주택"]
    }
  ]
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `totalCount` | `BE` | 자르지 않은 전체 안내 수 |
| `items` | `BE` | 안내 전체. 서버는 자르지 않는다. 3줄 이상이면 FE가 2줄 + 「외 n건」으로 표시한다 |
| `applicationId` | `DB` | 안내의 원인인 본인 신청 기록 ID 문자열 |
| `restrictionId` | `DB` | 근거 공고의 제한 조항 추출 ID. A8 `subjectId`로 쓴다 |
| `restrictionCode` | `DB` | `DOC_SUBMITTED` · `RESERVE_HOLD`. B14·B1·B15는 건설형 4종 예비 대조에 따라 `RESERVE_REPLACED`도 낼 수 있고, B1·B15는 `MOVE_IN_CLEAR`(-380, 「B15 입주에 따른 대기명부 제외 안내」)도 낸다 |
| `label` | `BE` | `CURRENT_RESTRICTION`(지금 신청 불가) · `FUTURE_IMPACT`(앞으로 영향) · `STATUS_CHECK`(상태 확인) |
| `wording` | `BE` | 문형 코드. 아래 「중복신청 안내의 문형 코드」 참고. FE가 이 코드와 값으로 화면 문장을 만든다 |
| `sourceNoticeId` | `DB` | 제한 조항이 있는 공고. 일반 안내에서는 기존 공고이고, B14 `RESERVE_REPLACED`에서는 대상 공고일 수도 있다 |
| `sourceNoticeName` | `BE` | 근거 공고의 짧은 이름(지역 + 공급유형명). 재료가 없으면 원문 공고명 |
| `releaseEvent` | `BE` | 제한이 풀리는 기준. `ANNOUNCEMENT`(발표) · `DOC_SUBMIT_END`(서류제출 종료) · `STATUS_END`(계약 또는 예비자 지위 종료) |
| `releaseDate` | `DB` | 확정된 해제 날짜. 미정·개별 안내면 `null`이고 FE는 날짜 없이 「발표 때까지」처럼 쓴다. `STATUS_END`는 예비자 유지기간 종료일이며 문장에는 쓰지 않는다 |
| `regionCheckRequired` | `BE` | 조항에 지역 범위가 있어 적용 지역 확인 문구를 덧붙인다 |
| `sameTypeNames` | `BE` | 비교 범위의 공급유형 표시명. 카드의 범위 줄에 쓰고 02에는 표시하지 않는다. 표시명을 못 찾는 유형이 있으면 범위를 줄여 보이지 않도록 `[]`이고 범위 줄을 숨긴다 |
| `counterpartNoticeId` · `counterpartNoticeName` | `DB·BE` | `RESERVE_REPLACED`·`MOVE_IN_CLEAR` 안내에서 상대 공고의 ID·짧은 이름. B14 `RESERVE_REPLACED`에서도 함께 오며, `MOVE_IN_CLEAR`에서는 당첨·계약 완료 기록의 공고다. 그 밖의 안내는 `null`이다(-312·-380·-612) |
| `counterpartStatus` | `DB` | `MOVE_IN_CLEAR` 안내(B1·B15)에서 상대 기록의 신청 상태. `SELECTED`(당첨) · `CONTRACTED`(계약 완료). 그 밖의 안내는 `null`이다(-380) |
| `recordNoticeId` · `recordNoticeName` | `DB·BE` | `SAME_NOTICE_DATE`와 B14 `RESERVE_REPLACED`에서 실제 신청 기록의 공고. `sourceNoticeId`가 근거 조항 공고이므로 두 공고를 구분할 때 사용한다. 그 밖의 안내는 `null`이다(-311·-612) |
| `recordStatus` | `DB` | `SAME_NOTICE_DATE` 안내에서 실제 신청 기록의 상태. 그 밖의 안내는 `null`이다(-311) |
| `recordNoticeDate` | `DB` | `SAME_NOTICE_DATE` 비교에 사용한 확정 공고일. 미확인 날짜는 안내하지 않으며 그 밖의 안내는 `null`이다(-311) |
| `affectedNoticeId` · `affectedNoticeName` | `DB·BE` | B14 `RESERVE_REPLACED`에서 예비 지위가 없어질 수 있는 공고. 순서를 결정할 수 없으면 둘 다 `null`, 그 외 안내·B1·B15에서는 필드 자체가 없다(-612) |

### 중복신청 안내의 문형 코드

BE는 어떤 문형인지까지 판단하고 문장은 FE가 화면 문맥에 맞게 만든다(B1·B14·B15 공통). 모르는 코드를 받으면 안내 줄만 숨기고 제한이 없다는 문구를 만들지 않는다.

| `wording` | 뜻 | 02 예 |
| --- | --- | --- |
| `WILL_RESTRICT` | 서류를 내면 제한된다 | 제주 청년매입에 서류를 내면 12.14 발표까지 이 공고는 신청할 수 없게 돼요 |
| `MAY_RESTRICT` | 서류를 내면 제한될 수 있다(원문 충돌·지역 범위) | 제주 청년매입에 서류를 내면 12.14 발표까지 이 공고의 신청이 제한될 수 있어요 |
| `RESTRICTED` | 지금 제한된다 | 제주 청년매입 때문에 12.14 발표까지 이 공고는 신청할 수 없어요 |
| `MAY_BE_RESTRICTED` | 지금 제한될 수 있다(원문 충돌·지역 범위) | 제주 청년매입 공고 규정에 따라 12.14 발표까지 이 공고의 신청이 제한될 수 있어요 |
| `STATUS_UNKNOWN` | 상태 모름. 상태 등록을 요청한다 | 제주 청년매입에 서류를 냈거나 예비·당첨 상태라면 신청이 제한될 수 있어요 · 상태 등록하기 |
| `RESULT_CHECK` | 해제 날짜가 지났다. 결과·상태 등록을 요청한다 | `releaseEvent`별로 발표가 났을 수 있어요 · 결과 등록 / 서류제출 기간이 끝났을 수 있어요 · 상태 등록 / 예비자 지위가 끝났을 수 있어요 · 상태 등록 |
| `RESERVE_MAY_BE_REPLACED` | 같은 유형의 더 늦은 공고(`counterpartNoticeName`)에 예비로 올라 이 공고의 예비 지위가 없어졌을 수 있다. 상태 확인을 요청한다. B1·B15에 나온다(-312) | (예) 「{counterpartNoticeName}」 예비로 이 예비 지위가 없어졌을 수 있어요 · 상태 확인 |
| `RESERVE_ONE_OF_TWO` | 같은 유형의 예비 두 건 중 어느 쪽이 먼저인지 알 수 없다(날짜가 모두 같거나 비교 날짜가 불확실). 양쪽 카드에 나오며 상태 확인을 요청한다. B1·B15에 나온다(-312) | (예) 「{counterpartNoticeName}」와 둘 중 한 곳만 예비 지위가 남을 수 있어요 · 상태 확인 |
| `RESERVE_FUTURE_MAY_BE_REPLACED` | B14 대상 공고에서 예비로 선정되면 먼저 나온 `affectedNoticeName`의 지위가 없어질 수 있다(-612) | 이 공고에서 예비로 선정되면 「{affectedNoticeName}」의 예비 지위가 없어질 수 있어요 |
| `RESERVE_FUTURE_ONE_OF_TWO` | B14 대상 공고에서 예비로 선정되면 기록 공고와 대상 공고 중 어느 쪽의 지위가 없어질지 알 수 없다(-612) | 이 공고에서 예비로 선정되면 「{recordNoticeName}」와 이 공고 중 한 곳의 예비 지위가 없어질 수 있어요 |
| `ALREADY_APPLIED_MAY_NOT_COUNT` | B14 대상 공고에 내 진행 중 기록이 있는데 `DOC_SUBMITTED`·`RESERVE_HOLD` 제한이 이미 걸렸다. 신청 순서를 알 수 없어 단정하지 않는다(-333) | `DOC_SUBMITTED`: 「{sourceNoticeName}」에 서류를 먼저 냈다면 이 신청은 인정되지 않을 수 있어요 / `RESERVE_HOLD`: 「{sourceNoticeName}」 예비·당첨 중에 신청했다면 이 신청은 인정되지 않을 수 있어요 |
| `MOVE_IN_WILL_CLEAR` | 건설형 4종 중 다른 공고(`counterpartNoticeName`)에 당첨했거나 계약했다(`counterpartStatus`). 입주하면 이 예비 카드의 대기명부에서 빠진다. 입주나 지위 소멸을 확정하지 않으며 상태 확인을 요청한다. B1·B15에만 나온다(-380) | (예) 「{counterpartNoticeName}」에 입주하면 이 공고의 대기명부에서 빠져요 · 상태 확인 |
| `MOVE_IN_MAY_CLEAR` | 위와 같으나 근거 조항에 원문 충돌이 있어 단정하지 않는다. B1·B15에만 나온다(-380) | (예) 「{counterpartNoticeName}」에 입주하면 이 공고의 대기명부에서 빠질 수 있어요 · 상태 확인 |
| `RESTRICTED` · `MAY_BE_RESTRICTED` · `STATUS_UNKNOWN` | `SAME_NOTICE_DATE`에서 각각 제한·가능성·상태 미확인을 나타낸다. `releaseEvent`는 `APPLICATION_RECORD_END`다(-311) | 같은 상품·같은 확정 공고일 공고의 신청 기록과 현재 공고를 함께 표시한다 |

`regionCheckRequired`가 `true`면 「적용 지역을 확인해 주세요」를 덧붙인다. 위 예는 188 구현 때의 02 문장이고 최종 카피는 화면 작업에서 정한다.

### 정렬·근거

정렬: `CURRENT_RESTRICTION` → `FUTURE_IMPACT` → `STATUS_CHECK`. 같은 라벨은 `applicationId`가 큰 기록 먼저, 그다음 `restrictionId` 오름차순이다. 한 기록이 조항 두 개에 걸리면 근거가 다르므로 두 줄이다.

근거 보기는 A8을 `GET /notices/{sourceNoticeId}/evidences?subjectType=DUPLICATE_RESTRICTION&subjectId={restrictionId}`로 연다. B14 예비 지위 교체의 근거는 신규 공고의 조항일 수도 있다.

### B14 건설형 예비 지위 영향 (-612)

- 공고 연결·진행 중인 예비 기록과 현재 보는 공고가 같은 건설형 법정 유형(국민·영구·행복·통합공공)일 때만 비교한다. 기관은 가리지 않는다.
- 기존 기록 각각을 현재 대상과만 비교하며 쌍당 최대 한 건이다. 기록끼리 비교하지 않는다. 양쪽에 조항이 없거나 검증·근거가 없으면 안내하지 않는다. 양쪽 조항이 모두 유효하면 기존 기록 공고 조항을 우선한다.
- 조항과 일정은 현재 공고 버전의 현재 공개 차수에서만 읽는다. 한쪽에 공개 차수가 없어도 현재 버전의 공고일·법정 유형이 확인되면 반대편의 공개 조항으로 대조할 수 있다. 공개 차수가 없는 쪽의 일정과 조항은 사용하지 않는다.
- 공고일 → 접수 시작일 → 발표일 순서로 먼저 다른 확정 날짜를 찾는다. 먼저 나온 공고가 영향 공고이고, 날짜가 모두 같거나 판단 중 불확실하면 영향 공고는 `null`이다.
- 신청 구분 미선택이면 공통·구분별 공개 일정이 모두 같은 확정 날짜일 때만 비교한다. 서로 다른 날짜나 미정 일정이 있으면 해당 날짜는 미확인으로 처리한다. 공통 일정이 없는데 공개 신청 구분 중 하나라도 해당 일정이 없으면 날짜를 확정하지 않는다.
- `applicationId`·`recordNoticeId`는 실제 기록, 요청 URL의 ID는 대상 공고다. `sourceNoticeId`와 영향 공고는 별개이며 `counterpartNoticeId`는 근거 공고의 반대편이다. 원문 충돌도 가능성 문형으로 표현한다.
- FE가 새 문형을 반영하기 전에는 모르는 코드를 숨기므로 안내가 표시되지 않을 수 있다. FE 반영과 배포 순서를 조율한다.

### 빈 값·상태

| 경우 | 응답 | FE |
| --- | --- | --- |
| 안내 없음 | 200, `totalCount: 0`, `items: []` | 줄 없음. 제한이 없다는 뜻이 아니므로 그런 문구를 만들지 않는다 |
| 진행 중 신청 기록 없음 | 200, 빈 목록 | 줄 없음 |
| 이 공고에 내 진행 중 기록이 있음 | `DOC_SUBMITTED`·`RESERVE_HOLD`의 앞으로 영향은 빠지고, 이미 걸린 제한은 `STATUS_CHECK`·`ALREADY_APPLIED_MAY_NOT_COUNT`(-333) | 신청 순서를 확인하도록 조건부 문장 |
| 없는 공고 | 404 `NOTICE_NOT_FOUND` | A14와 같다 |
| 미인증 | 401 `UNAUTHORIZED` | 공통 처리 |
| 대조 오류 | 공통 5xx | 안내 줄만 숨기고 공고 상세는 유지한다. |

### B14 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| 대조 오류 시 줄을 숨기는 FE 처리 | `FE`(-333) |
| 문형 코드로 02 문장 만들기 | `FE`(-333) |

## B15 신청 기록 카드 중복신청 안내

### Endpoint

```javascript
GET /me/housing-applications/multiple-application-notices
```

### 역할

07 목록과 07-6 상세 카드의 중복신청 안내 줄(DUP-01). 그 신청 때문에 생기는 제한을 알린다. 본인의 진행 중 기록 전체를 한 번에 계산하며 파라미터는 없다. 로그인 필요. BE 티켓은 -376, 후속 FE는 -333이다.

B2·B3와 분리한 호출이다. 대조가 실패해도 목록·상세에 영향을 주지 않는다. 판정 결과와 신청 버튼을 바꾸지 않으며 결과를 저장하지 않는다. 홈은 이 API를 부르지 않고 B1 `multipleApplicationNotice`를 쓴다.

### Response

공통 모양과 정렬은 B14와 같다. B14 전용 미래 문형·영향 공고 필드는 B15에 나오지 않는다. 07은 `applicationId`로 카드에 나눠 붙이고, 07-6은 자기 기록의 항목만 쓴다. 카드에는 기록별 첫 항목을 한 줄로 표시한다.

```json
{
  "totalCount": 1,
  "items": [
    {
      "applicationId": "1024",
      "restrictionId": "DX-M08-01",
      "restrictionCode": "DOC_SUBMITTED",
      "label": "CURRENT_RESTRICTION",
      "wording": "RESTRICTED",
      "sourceNoticeId": "N-M08",
      "sourceNoticeName": "제주 청년매입",
      "releaseEvent": "ANNOUNCEMENT",
      "releaseDate": "2026-12-14",
      "regionCheckRequired": false,
      "sameTypeNames": ["청년 매입임대", "든든전세주택"]
    }
  ]
}
```

### B15 예비 지위 교체 안내 (-312)

같은 법정 유형의 예비입주자 기록 두 건을 짝지어, 먼저 나온 공고의 카드에 예비 지위가 없어졌을 수 있다고 알린다. 기록 한 건씩 보는 기존 안내와 달리 두 기록을 함께 본다. 상태를 자동으로 바꾸지 않는다.

```json
{
  "applicationId": "1024",
  "restrictionId": "DX-M08-01",
  "restrictionCode": "RESERVE_REPLACED",
  "label": "STATUS_CHECK",
  "wording": "RESERVE_MAY_BE_REPLACED",
  "sourceNoticeId": "N-M08",
  "sourceNoticeName": "김제 국민임대",
  "releaseEvent": "STATUS_END",
  "releaseDate": null,
  "regionCheckRequired": false,
  "sameTypeNames": [],
  "counterpartNoticeId": "N-SH428",
  "counterpartNoticeName": "서울 국민임대"
}
```

- 짝짓기 조건: 둘 다 공고 연결·진행 중, 상태 `RESERVE`, 법정 유형(`legal_type`)이 같은 국민(`NATIONAL`)·영구(`PERMANENT`)·행복(`HAPPY`)·통합공공(`INTEGRATED`) 중 하나다. 기관은 가리지 않는다. 당첨·신청 완료·계약 완료·종료·직접 입력 기록은 짝짓지 않는다
- 근거: 두 공고 중 한 곳이라도 검증 통과·근거 있는 `RESERVE_REPLACED` 조항이 있어야 안내한다. `sourceNoticeId`·`restrictionId`는 그 조항이 있는 공고다(두 곳 모두 있으면 그 카드 자신의 공고). 비교 범위(`compare_basis`)는 조건으로 쓰지 않는다
- 방향: 공고일 → 접수 시작일 → 발표일 순으로 처음 다른 날짜가 빠른 쪽 카드에 `RESERVE_MAY_BE_REPLACED`. 세 날짜가 모두 같거나 비교한 날짜가 불확실하면(공고일 없음·`NEEDS_REVIEW`, 일정이 확정 날짜 하나가 아님) 양쪽 카드에 `RESERVE_ONE_OF_TWO`다. 앞 단계 날짜가 서로 다르면 뒤 단계가 불확실해도 앞 단계로 정한다
- 카드당 한 건이다. 상대는 짝지어진 공고 중 가장 늦은 공고이고, 같은 날짜면 최근 등록 기록의 공고다. 예비가 셋이면 A→B→C 순서일 때 A·B 카드에 C가 오고 C 카드에는 없다
- `label`은 `STATUS_CHECK`, `releaseEvent`는 `STATUS_END`, `releaseDate`는 `null`, `sameTypeNames`는 `[]`이다. 한쪽이 예비가 아니게 되면 다음 조회에서 사라진다
- 접수일은 `APPLY` 일정의 시작일이다. 사용자가 예비 선정을 `SELECTED`(당첨)로 기록하면 짝짓기에서 빠진다

### B15 입주에 따른 대기명부 제외 안내 (-380)

건설형 4종 중 한 곳에 당첨·계약 완료한 기록이 있으면 다른 4종 공고의 예비 카드에 「입주하면 대기명부에서 빠진다」고 알린다(공공임대주택 예비입주자 업무처리지침 제10조 제3항, 건설형 공공임대주택 공고의 명부 제외 문구). 당첨·계약 완료는 입주 영향을 확인하라는 신호일 뿐 실제 입주나 예비 지위 소멸을 확정하지 않는다. 상태를 자동으로 바꾸지 않는다.

```json
{
  "applicationId": "1024",
  "restrictionId": "DX-M08-01",
  "restrictionCode": "MOVE_IN_CLEAR",
  "label": "STATUS_CHECK",
  "wording": "MOVE_IN_WILL_CLEAR",
  "sourceNoticeId": "N-M08",
  "sourceNoticeName": "김제 국민임대",
  "releaseEvent": "STATUS_END",
  "releaseDate": null,
  "regionCheckRequired": false,
  "sameTypeNames": [],
  "counterpartNoticeId": "N-SH428",
  "counterpartNoticeName": "서울 행복주택",
  "counterpartStatus": "CONTRACTED"
}
```

- 카드 조건: 공고 연결·진행 중·상태 `RESERVE`, 법정 유형(`legal_type`)이 국민(`NATIONAL`)·영구(`PERMANENT`)·행복(`HAPPY`)·통합공공(`INTEGRATED`) 중 하나다. 직접 입력·종료 기록은 카드가 아니다
- 신호 조건: 같은 회원의 공고 연결 기록 중 법정 유형이 위 4종이고 다른 공고이며, 상태가 `SELECTED`(당첨)·`CONTRACTED`(계약 완료)다. 당첨은 진행 중일 때만, 계약 완료는 종료 목록으로 옮겼어도 신호다(ADR 0008: 계약 완료로 옮긴 기록은 종료 사유가 없다). 미선정·포기·기타 사유로 종료한 기록은 신호가 아니다. 앱에는 입주 완료 상태가 없어 이미 입주한 사용자는 계약 완료 기록으로만 드러난다
- 두 법정 유형이 서로 같을 필요는 없고 기관은 가리지 않는다. 4종 밖 유형(매입임대·전세임대 등)은 카드·신호 양쪽에서 제외한다. 법정 유형은 `supply_type_mapping.legal_type`으로만 판단하고 상품 표시명이나 `compare_basis`로 대신하지 않는다
- 근거: 두 공고 중 한 곳이라도 검증 통과·근거 있는 `MOVE_IN_CLEAR` 조항이 있어야 안내한다. `sourceNoticeId`·`restrictionId`는 그 조항이 있는 공고다(두 곳 모두 있으면 카드 자신의 공고)
- 문형: 근거 조항에 원문 충돌이 없으면 `MOVE_IN_WILL_CLEAR`, 있으면 `MOVE_IN_MAY_CLEAR`다. 둘 다 입주를 단정하지 않는다
- 카드당 한 건이다. 신호가 둘 이상이면 계약 완료 기록이 먼저이고, 같은 상태면 최근 등록한 기록의 공고다. `label`은 `STATUS_CHECK`, `releaseEvent`는 `STATUS_END`, `releaseDate`는 `null`, `sameTypeNames`는 `[]`이다
- 한 카드에 `RESERVE_REPLACED`와 겹치면 `RESERVE_REPLACED`가 먼저다
- 예비 카드가 종료되거나 신호 기록이 당첨·계약 완료가 아니게 되거나 종료 사유가 붙으면 다음 조회에서 사라진다. 이 `MOVE_IN_CLEAR` 안내는 B14에는 나오지 않는다
- 한계: 지침의 적용 범위 원문을 확인하지 못해 4종 밖 유형은 보수적으로 제외했다. 앱에 기록하지 않은 입주는 알 수 없다

### 빈 값·상태

| 경우 | 응답 | FE |
| --- | --- | --- |
| 안내 없음 | 200, `totalCount: 0`, `items: []` | 줄 없음. 제한이 없다는 뜻이 아니므로 그런 문구를 만들지 않는다 |
| 직접 입력·종료 기록 | 항목 없음 | 줄 없음. 종료 상세에서도 표시하지 않는다 |
| 미인증 | 401 `UNAUTHORIZED` | 공통 처리 |
| 대조 오류 | 공통 5xx | 안내 줄만 숨기고 목록·상세는 유지한다 |

### B15 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| 문형 코드로 카드 문장 만들기, 범위 줄(`sameTypeNames`) 표시 | `FE`(-333) |
| 「서류제출 마감 전 신청서 삭제 시 해제」를 `DOC_SUBMITTED` 카드에 넣을지 | `FE`(-333) |

---

## B16 서류 체크 저장

### Endpoint

`PUT /api/me/housing-applications/{applicationId}/document-checks`

서류 체크(10)의 한 항목을 저장한다. 체크 항목은 신청 기록 × 서류 요건 × 단계 × 사람이다. 처음 저장하면 항목을 만들고, 다시 보내면 `state`·`issuedOn`을 통째로 바꾼다. 저장한 적 없는 항목은 미준비로 본다.

### 요청

```json
{
  "requirementId": "DR-M08-04",
  "stage": "REVIEW",
  "targetKey": "SELF",
  "state": "PREPARED",
  "issuedOn": "2026-10-01"
}
```

| 필드 | 필수 | 설명 |
| --- | --- | --- |
| `requirementId` | O | 서류 요건 id(`source_doc_requirement_id`). 공고를 다시 분석하면 다른 서류로 옮겨 갈 수 있어 지금 B20이 내린 값을 보낸다. 최대 128자 |
| `stage` | O | 서류 단계. `APPLY`·`REVIEW`·`CONTRACT`·`AFTER_HOUSING`. 지금 서류 단계(B20 `currentStage`)만 저장한다 |
| `targetKey` | O | 준비하는 사람. `SELF` 본인, `SPOUSE` 배우자(세대원 행이 없다), `PERSON:{세대원 id}`, `HOUSEHOLD` 가구원 정보가 없어 「세대원 수만큼」 한 항목일 때. 값은 B20 `targets[].targetKey`를 그대로 보낸다 |
| `state` | O | `UNPREPARED` 미준비, `PREPARED` 준비 완료, `REPLACED_BY_MYMY` MyMy로 대체 |
| `issuedOn` | - | 실제 발급일. 모르면 `null` |

### 응답

```json
{
  "requirementId": "DR-M08-04",
  "stage": "REVIEW",
  "targetKey": "SELF",
  "state": "PREPARED",
  "issuedOn": "2026-10-01",
  "warnings": ["ISSUED_BEFORE_NOTICE_DATE"]
}
```

`warnings`는 저장을 막지 않는다. 없으면 `[]`이고 문장은 FE가 만든다. 모르는 코드는 표시하지 않는다.

| 코드 | 언제 | 경고 없음 |
| --- | --- | --- |
| `ISSUED_BEFORE_NOTICE_DATE` | 기준이 `NOTICE_DATE` + `AFTER`이고 발급일이 기준일보다 이름. 기준일은 `issue_window.base_date`, 없으면 공고일 | 기준일 당일 |
| `ISSUE_WINDOW_EXCEEDED` | 기준이 `APPLY_DATE`·`SUBMIT_DATE` + `WITHIN_DAYS`이고 오늘(KST)까지 `days`일을 넘김 | 정확히 `days`일째 |

발급일이 없거나 기준이 미기재거나, 공고일이 없거나 `NEEDS_REVIEW`면 경고하지 않는다.

### 오류

| HTTP | code | 언제 |
| --- | --- | --- |
| `400` | `VALIDATION_FAILED` | 필수값 누락, `targetKey` 형식 오류, 본인의 세대원이 아닌 `PERSON` |
| `400` | `MALFORMED_REQUEST` | 본문을 읽을 수 없음. 허용하지 않는 `stage`·`state`, 날짜 형식 오류 |
| `401` | `UNAUTHORIZED` | 로그인 필요 |
| `404` | `APPLICATION_NOT_FOUND` | 없는 기록이거나 본인 기록이 아님. 숫자가 아닌 `applicationId`도 같다 |
| `404` | `DOCUMENT_REQUIREMENT_NOT_FOUND` | 공고의 현재 판본·규칙 차수에 그 요건·단계가 없음. 직접 입력 기록도 같다 |
| `409` | `APPLICATION_CLOSED` | 종료 목록의 기록. 체크 기록은 열람만 한다 |
| `409` | `DOCUMENT_STAGE_NOT_CURRENT` | 지금 서류 단계가 아님. 지난 단계는 읽기 전용이고, 다음 단계(B20 미리 보기)는 그 단계가 되어야 체크한다 |
| `409` | `DOCUMENT_STAGE_SUBMITTED` | 그 단계에 제출 기록이 있음. 읽기 전용이다 |
| `409` | `MYMY_NOT_AVAILABLE` | 공고 서류표에 MyMy 대체 가능 표시가 없는 서류 |

검사 순서는 기록 → 대상자 → 요건 → 지금 단계 → 제출 → MyMy다. 그 단계에 없는 요건은 `DOCUMENT_STAGE_NOT_CURRENT`보다 `DOCUMENT_REQUIREMENT_NOT_FOUND`가 먼저다.

### BE 구현(-253)

- 준비했다고 다시 저장하면 `needs_reconfirmation`을 내린다. 미준비로 저장하면 값을 유지한다
- 선별 결과가 불필요인 요건의 저장은 막지 않는다

### BE 구현(-378)

- 지금 단계는 B20 `currentStage`와 같은 규칙(신청 상태 + 공고 절차)으로 정한다. 신청 상태를 바꿔 단계가 넘어가면 지난 단계의 체크는 지우지 않고 남는다. B20에 `stage`를 주면 볼 수 있다
- 같은 공고를 다시 분석하면(같은 판본의 새 규칙 차수) 요건 id가 다른 서류로 옮겨 갈 수 있다. 그래서 이전 차수에 같은 id로 저장한 행은 고치지 않고 새 행을 만든다. 이전 행은 값을 그대로 둔 채 이력으로 남는다(B20 「다시 분석한 공고의 체크」)

### B16 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| 서류 목록 응답에 `requirementId`·`stage`·`targetKey`와 현재 체크 값 내리기 | `BE`(-187) — B20에 반영 |
| 저장 실패 시 체크 되돌리기, 경고 코드로 문장 만들기 | `FE`(-334) |

---

## B17 다음 할 일

### Endpoint

`GET /api/me/housing-applications/{applicationId}/next-tasks`

### 역할

신청 상세(07-6)의 「현재 상태 → 바로 다음 할 일 → 기한」과 「펼쳐 보기」 목록(PRE-01·04·06, BE -243). 신청 기록의 상태·제출 기록과 공고 현재 버전의 일정·공고 행동(추출 `notice_action`)으로 상태 안내 코드와 기한을 정하고, 직접 추가 할 일(-379)은 -635에서 지웠다. 저장하지 않고 조회할 때마다 계산하므로 B4·B5·B6 뒤에 다시 부르면 새 상태 기준이 나온다. 로그인 필요.

전체 일정은 A16을 쓴다(A16 「07-6 전체 일정」). 서류 카드 값(n/m·단계 근거·마감)은 B22가 내리고, 이 API는 `documentStage`로 카드 자리만 알린다.

### 응답

```json
{
  "asOf": "2026-10-21T10:00:00+09:00",
  "applicationId": "1024",
  "noticeLinked": true,
  "status": "DOCUMENT_TARGET",
  "statusFlow": "STANDARD",
  "guide": "SUBMIT_DOCUMENTS",
  "due": { "event": "DOC_SUBMIT", "point": "END", "sourceLabel": "대상자 서류제출 10.27(화) ~ 10.28(수) 10:00~16:00", "dateStatus": "FIXED", "date": "2026-10-28", "time": "16:00" },
  "trackNeeded": false,
  "tasks": [
    {
      "taskKey": "NOTICE:NA-M08-doc-submit",
      "source": "NOTICE",
      "actionKind": "DOC_SUBMIT",
      "title": "서류제출대상자 서류 제출",
      "methodText": "LH청약플러스 온라인 제출",
      "due": { "dateStatus": "FIXED", "point": "END", "date": "2026-10-28", "time": "16:00" },
      "verified": true,
      "documentStage": "REVIEW",
      "current": true,
      "completed": false
    },
    {
      "taskKey": "NOTICE:NA-M08-house-select",
      "source": "NOTICE",
      "actionKind": "HOUSE_SELECT",
      "title": "동호 선택",
      "methodText": null,
      "due": null,
      "verified": false,
      "documentStage": null,
      "current": false,
      "completed": null
    }
  ]
}
```

| 필드 | 설명 |
| --- | --- |
| `asOf` | 계산 기준 시각(KST). FE가 D-n을 만든다 |
| `noticeLinked` | 공고에 연결한 기록인지. `false`(직접 입력)면 공고 일정·행동이 없어 `tasks`가 빈 목록이다 |
| `status` | 기록한 진행 상태(B3와 같음). 종료 기록이면 종료 직전 상태 |
| `statusFlow` | B3와 같음. 직접 입력이거나 공급 틀을 모르면 `null` |
| `guide` | 상태 안내 코드. 아래 「상태별 안내」 |
| `due` | 안내의 기한. 모양은 B2 `nextSchedule`과 같다. 고를 일정이 없으면 `null` |
| `trackNeeded` | 신청 구분을 고르면 일정·할 일이 더 보이는지. `true`면 FE가 미선택 안내를 띄우고 B12로 신청 구분을 받는다 |
| `tasks[]` | 할 일 목록. 첫 항목이 「바로 다음 할 일」, 나머지가 「펼쳐 보기」 |
| `tasks[].taskKey` | 목록 안에서 유일한 키. `NOTICE:{공고 행동 id}` |
| `tasks[].source` | `NOTICE` 공고 안내. 직접 추가 `CUSTOM`은 -635에서 지웠다(-254와 같은 값) |
| `tasks[].actionKind` | 공고 행동 종류 `DOC_SUBMIT`·`HOUSE_SELECT`·`CONTRACT_NOTICE`·`HOUSE_SEARCH`·`RIGHTS_ANALYSIS_REQUEST`·`OTHER` |
| `tasks[].title` | 공고 원문의 절차 이름 |
| `tasks[].methodText` | 공고가 안내한 방법 원문. 검증하지 못했거나 없으면 `null` |
| `tasks[].due` | `{dateStatus, point, date, time}`. 기간이면 `point: END`와 끝 날짜. `TBD`·`INDIVIDUAL_NOTICE`는 날짜 `null`. 검증하지 못했거나 기한 일정이 없으면 `null` |
| `tasks[].verified` | 추출 검증을 통과했는지. `false`면 FE는 기한·방법 자리에 「공고 원문에서 확인」과 「공고 원문 보기」(A14 `noticeFileId` → A9)를 붙인다 |
| `tasks[].documentStage` | 서류 카드를 붙일 서류 단계. `DOC_SUBMIT`만 `REVIEW`, 그 밖은 `null` |
| `tasks[].current` | 지금 상태에서 할 공고 행동인지 |
| `tasks[].completed` | `DOC_SUBMIT`은 B5 `REVIEW` 제출 기록이 있으면 `true`. 그 밖의 공고 행동은 완료를 저장하는 곳이 없어 `null` |

### 상태별 안내

「바로 다음」은 공고 행동 종류와 안내 코드의 고정 표로 고른다. 추출의 적용 상태(`apply_status`)는 기관마다 다른 원문이라 쓰지 않는다.

| 상태·제출 기록 | 절차 | `guide` | 지금 할 공고 행동(`current`) |
| --- | --- | --- | --- |
| `SUBMITTED` | `STANDARD` | `WAIT_DOC_TARGET_ANNOUNCE` | 없음 |
| `SUBMITTED` | 그 밖(`null` 포함) | `WAIT_RESULT_ANNOUNCE` | 없음 |
| `DOCUMENT_TARGET`, `REVIEW` 제출 전 | 모두 | `SUBMIT_DOCUMENTS` | `DOC_SUBMIT` |
| `DOCUMENT_TARGET`, `REVIEW` 제출함 | 모두 | `WAIT_RESULT_ANNOUNCE` | 없음 |
| `SELECTED`, `REVIEW` 제출 전, 서류 제출 행동이나 일정이 있음 | `STANDARD_NO_DOC_TARGET` | `SUBMIT_DOCUMENTS` | `DOC_SUBMIT`. 체크 = B5 `REVIEW`, 해제 = B6(결정 67) |
| `SELECTED`(그 밖) | 모두 | `SELECT_HOUSE_AND_CONTRACT` | `HOUSE_SELECT`·`CONTRACT_NOTICE` |
| `RESERVE` | 모두 | `WAIT_RESERVE_TURN` | `HOUSE_SELECT`·`CONTRACT_NOTICE`. FE는 「순번 도래 시」를 붙인다 |
| `HOUSING_SELECTED` | 모두 | `SEARCH_HOUSE` | `HOUSE_SEARCH`·`RIGHTS_ANALYSIS_REQUEST`·`CONTRACT_NOTICE` |
| `CONTRACTED` | 모두 | `CONTRACTED` | 없음 |
| `UNKNOWN` | 모두 | `REGISTER_STATUS` | 없음 |
| 종료 기록(`completed: true`) | — | `CLOSED` | 없음. 공고 행동·기한 없이 빈 목록 |

- 순번 도래나 물색·권리분석 체크로 신청 상태를 바꾸지 않는다. 이 API는 읽기만 한다
- 「제출했어요」는 `REVIEW` 단계만 본다(PRE-06 매핑표: 서류제출 대상은 언제나 심사 단계). 상태별 현재 서류 단계 매핑은 -187이다

### `tasks[]` 규칙

- 정렬: 지금 할 공고 행동(기재 순서) → 그 밖의 공고 행동(기재 순서)
- 공고 행동의 추출 검증(결정 59): 근거 없음(`NO_EVIDENCE`)이면 목록에서 뺀다. 그 밖의 실패(`UNRESOLVED`)면 이름만 내리고 `due`·`methodText`는 `null`, `verified: false`다
- 입주 대기 안내(`MOVE_IN_WAIT_NOTICE`)는 내리지 않는다. 대기자 모집을 이번에 다루지 않는다
- `OTHER`는 어느 상태의 일인지 몰라 「지금 할 일」로 두지 않고 펼쳐 보기에만 둔다
- 신청 구분: 기록한 `trackId`와 같거나 공고 공통인 행동만 넣는다. `trackId`가 없으면 공통 행동만 넣고, 그 공고에 신청 구분별 일정이나 행동이 있으면 `trackNeeded: true`다. 모집단위로 갈리는 일정은 A16이 모집 구분과 함께 모두 보인다(B9가 1차에서 모집단위를 받지 않는다)
- 정정: 공고 현재 버전·공개 규칙 차수의 일정·행동만 읽는다. 기록한 상태·제출 기록은 정정 뒤에도 그대로다. 공고가 취소(`CANCELLED`)면 공고 행동과 `due`를 내리지 않고 `trackNeeded: false`다

### `due` 규칙

B2 `nextSchedule`과 같은 후보(상태마다 앞에서부터 보고 지나지 않은 첫 일정)에 제출 기록을 더 본다.

- `guide`가 `SUBMIT_DOCUMENTS`이면 서류 제출(`DOC_SUBMIT`)을 먼저 본다. 당첨 먼저 공고의 당첨 기록이 여기에 해당한다
- `REVIEW` 제출 기록이 있으면 서류 제출을 건너뛰고 다음 발표일을 고른다
- 그래서 위 두 경우에는 B2 `nextSchedule`과 다를 수 있다. B2 `nextSchedule`은 제출 기록을 보지 않는다
- 안내 코드는 B2 `nextTaskGuide`가 `guide`와 같은 값을 내린다(-837). 기한은 맞추지 않았다

### 오류

| HTTP | code | 언제 |
| --- | --- | --- |
| `401` | `UNAUTHORIZED` | 로그인 필요 |
| `404` | `APPLICATION_NOT_FOUND` | 없는 기록이거나 본인 기록이 아님. 숫자가 아닌 `applicationId`도 같다(B3과 같음) |

### BE 구현(-243)

- 공고 행동은 `housing.procedure_guidance`를 읽는다(`NoticeActionQueryRepository`). 검증 결과는 `payload_json`의 `validation_status`·`failure_reasons`이고, 값이 없는 행은 `UNRESOLVED`로 읽는다
- 공고 할 일(물색·권리분석 등)의 완료 체크 저장 API는 없다. 생기면 `completed`를 채운다

### B17 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| `guide` 코드로 문장 만들기, 첫 할 일을 「바로 다음 할 일」로 보이기, `verified: false` 처리 | `FE`(-324) |
| B2 `nextSchedule`도 제출 기록을 볼지 | 안내 코드만 B2 `nextTaskGuide`로 맞춤(-837). `nextSchedule`은 그대로 |
| 공고 할 일 완료 체크 저장(`PROCEDURE`) 담당 티켓 | 미정 |

---

## B18 상태 확인 건 목록

### Endpoint

`GET /api/me/housing-applications/status-confirmations`

### 역할

07-5 상태 확인 팝업과 홈 알림(종)의 「확인할 것」(PRE-04·06, BE -313). 공고상 확정 일정이 지났는데 결과·제출을 기록하지 않은 진행 중 신청을 찾아 묻는다. 날짜가 지났다는 이유로 상태를 바꾸지 않는다(결정 1). 답은 FE가 `options`의 저장 방법대로 B4·B5로 저장하고, 다음 조회에서 그 건은 빠진다. 로그인 필요.

정정 건은 이 목록에 없다. FE가 정정 API와 합친다(「홈 호출 구성」).

### 응답

```json
{
  "asOf": "2026-10-21T10:00:00+09:00",
  "items": [
    {
      "confirmationKey": "SUBMITTED:DOC_TARGET_ANNOUNCE",
      "applicationId": "1024",
      "noticeId": "N-M08",
      "title": "[제주지역본부-제주시] 청년 매입임대주택 예비입주자 모집 공고",
      "status": "SUBMITTED",
      "statusFlow": "STANDARD",
      "schedule": { "event": "DOC_TARGET_ANNOUNCE", "sourceLabel": "서류제출 대상자 발표 10.19(월) 16:00 이후", "point": null, "date": "2026-10-19", "time": "16:00" },
      "options": [
        { "answer": "DOCUMENT_TARGET", "save": "STATUS", "status": "DOCUMENT_TARGET", "terminationReason": null, "stage": null },
        { "answer": "NOT_SELECTED", "save": "STATUS", "status": "CLOSED", "terminationReason": "NOT_SELECTED", "stage": null },
        { "answer": "NOT_YET", "save": "NONE", "status": null, "terminationReason": null, "stage": null }
      ]
    }
  ]
}
```

| 필드 | 설명 |
| --- | --- |
| `asOf` | 계산 기준 시각(KST) |
| `items[]` | 지난 일정 날짜가 이른 순, 같으면 기록 id 순. 기록 하나에 최대 한 건. 숨긴 건은 없다. 없으면 `[]` |
| `confirmationKey` | 기록 안에서 확인 건을 구별하는 키 `상태:일정 종류`. 날짜가 없어 정정으로 날짜만 바뀌어도 같다. B19에 그대로 보낸다 |
| `status`·`statusFlow` | B3과 같다. `statusFlow`는 공급 틀을 모르면 `null` |
| `schedule` | 지난 공고 일정. 기간이면 `point: END`와 끝 날짜. `time`은 원문에 있을 때만 |
| `options[].answer` | 답 코드. 버튼 문장은 FE가 만든다 |
| `options[].save` | `STATUS`(B4 본문 `{status, terminationReason}`) · `SUBMISSION`(B5 경로 `stage`) · `STATUS_SHEET`(07-1을 연다) · `NONE`(저장 안 함) |

### 확인 건

공고 현재 버전의 확정(`FIXED`) 일정만 본다. 그 기록에 적용되는 같은 종류 일정이 모두 지났을 때만 확인 건이 되고, 미정·개별 안내가 섞이면 만들지 않는다. 지났다 = 끝 날짜가 오늘(KST)보다 앞. 신청 구분 일정은 기록한 신청 구분과 같을 때만 보고, 신청 구분을 고르지 않았으면 공통 일정만 본다.

| 상태·제출 기록 | 절차 | 지난 일정 | `confirmationKey` | 답(`answer` → 저장) |
| --- | --- | --- | --- | --- |
| `SUBMITTED` | `STANDARD` | `DOC_TARGET_ANNOUNCE` | `SUBMITTED:DOC_TARGET_ANNOUNCE` | `DOCUMENT_TARGET` → B4 / `NOT_SELECTED` → B4 `CLOSED`+`NOT_SELECTED` / `NOT_YET` |
| `SUBMITTED` | `STANDARD_NO_DOC_TARGET` | `WINNER_ANNOUNCE` | `SUBMITTED:WINNER_ANNOUNCE` | `SELECTED` / `RESERVE` / `NOT_SELECTED` / `NOT_YET` |
| `SUBMITTED` | `HOUSING_SEARCH` | `WINNER_ANNOUNCE` | `SUBMITTED:WINNER_ANNOUNCE` | `HOUSING_SELECTED` / `NOT_SELECTED` / `NOT_YET` |
| `DOCUMENT_TARGET`, `REVIEW` 없음 | 모두 | `DOC_SUBMIT` | `DOCUMENT_TARGET:DOC_SUBMIT` | `SUBMITTED_DOCUMENTS` → B5 `REVIEW` / `NOT_SUBMITTED` → 07-1 / `NOT_YET` |
| `DOCUMENT_TARGET`, `REVIEW` 있음 | 모두 | `WINNER_ANNOUNCE` | `DOCUMENT_TARGET:WINNER_ANNOUNCE` | `SELECTED` / `RESERVE` / `NOT_SELECTED` / `NOT_YET` |
| `SELECTED`, `REVIEW` 없음 | `STANDARD_NO_DOC_TARGET` | `DOC_SUBMIT` | `SELECTED:DOC_SUBMIT` | `SUBMITTED_DOCUMENTS` → B5 `REVIEW` / `NOT_SUBMITTED` → 07-1 / `NOT_YET` (결정 67) |
| `SELECTED`(위 행이 아닐 때) | 모두 | `CONTRACT` | `SELECTED:CONTRACT` | `CONTRACTED` → B4 / `NOT_YET` / `CHANGE_STATUS` → 07-1 |
| `RESERVE` | 모두 | `CONTRACT` | `RESERVE:CONTRACT` | `CONTRACTED` → B4 / `NOT_YET` / `CHANGE_STATUS` → 07-1 |

- 기록 하나에 여러 건이 해당하면 표에서 앞 행 하나만 준다. 답하면 상태가 바뀌어 다음 건은 다음 조회에 나온다
- 종료 기록, 계약 완료, 상태 모름, 입주대상자 선정, 직접 입력, 취소된 공고, 공급 틀을 모르는 공고의 신청 완료는 확인 건이 없다
- 당첨 먼저 공고의 당첨자 서류 마감은 공고 일정 `DOC_SUBMIT`을 쓴다(A16·B17과 같은 값)
- 정정되면 현재 버전 일정으로 다시 계산하므로 연기된 옛 날짜로는 묻지 않는다
- 대기자 모집(「입주 대기가 됐어요」)과 예비 소멸일은 다루지 않는다

### 오류

| HTTP | code | 언제 |
| --- | --- | --- |
| `401` | `UNAUTHORIZED` | 로그인 필요 |

---

## B19 상태 확인 건 숨김

### Endpoint

`PUT /api/me/housing-applications/{applicationId}/status-confirmations/hidden`

### 역할

07-5에서 확인 건 하나를 「오늘 하루 보지 않기」·「다시 보지 않기」로 저장한다(PRE-04, BE -313). 상태는 바꾸지 않는다. 「그냥 닫기」는 저장하지 않고 다음 앱 진입 때 다시 보인다. 로그인 필요.

### 요청

```json
{ "confirmationKey": "SUBMITTED:DOC_TARGET_ANNOUNCE", "hide": "TODAY" }
```

| 필드 | 필수 | 설명 |
| --- | --- | --- |
| `confirmationKey` | O | B18 `confirmationKey` 그대로. B18 「확인 건」 표의 키만 받는다 |
| `hide` | O | `TODAY` 오늘(KST) 하루, 다음 날 다시 보인다 · `PERMANENT` 이 기록의 이 확인 건만 계속 숨긴다 |

### 응답

200 + `{ "success": true }`. FE는 B18을 다시 부르거나 그 건을 목록에서 뺀다.

### 규칙

- 기록 × 확인 건 키에 한 행이다(`confirmation_preference`). 오늘 숨김과 다시 보지 않기는 서로 지우지 않는다
- 키에 날짜가 없어 정정으로 날짜만 바뀌면 숨김이 유지된다. 상태가 바뀐 뒤의 확인 건은 다른 키라 따로 숨긴다
- 지금 B18 목록에 없는 키도 표에 있는 모양이면 저장한다
- B7로 기록을 지우면 숨김 설정도 함께 지워진다(DB `ON DELETE CASCADE`)

### 오류

| HTTP | code | 언제 |
| --- | --- | --- |
| `400` | `VALIDATION_FAILED` | `confirmationKey` 없음, 표에 없는 키, `hide` 없음 |
| `400` | 공통 입력 오류 | 모르는 `hide` 값 |
| `401` | `UNAUTHORIZED` | 로그인 필요 |
| `404` | `APPLICATION_NOT_FOUND` | 없는 기록이거나 본인 기록이 아님. 숫자가 아닌 `applicationId`도 같다 |

### B18·B19 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| 답 코드로 버튼 문장 만들기, `save`대로 B4·B5 부르기·07-1 열기, 정정 건과 합치기 | `FE` |
| 정정 건 목록 API | 미정(-246을 Jira에서 찾을 수 없음) |

---

## B20 서류 목록

### Endpoint

`GET /api/me/housing-applications/{applicationId}/documents`

### 역할

서류 체크(10)의 목록이다. 신청 상태로 정한 지금 서류 단계의 서류를 출처별로 묶고, 서류마다 필수(`REQUIRED`)인지 해당할 때만 내는 서류(`CONDITIONAL`)인지와 체크 항목, B16으로 저장한 체크 값을 내린다. 필수·해당자는 공고 추출의 서류 묶음으로 정하고 판정 기록은 읽지 않는다(-638). 그래서 판정을 했는지·언제 했는지와 상관없이 같은 목록이다. 미리 보기(10-3)는 응답의 `nextStage`를 `stage`로 다시 요청한다. 공고에 서류 정보가 없으면(10-2) 목록 없이 원문 주소만 준다. 저장하지 않고 조회할 때마다 만든다. 로그인 필요.

| 쿼리 | 필수 | 설명 |
| --- | --- | --- |
| `stage` | - | 보여 줄 단계 `APPLY`·`REVIEW`·`CONTRACT`·`AFTER_HOUSING`. 없으면 지금 단계 |

예전 `includeNotRequired`는 받아도 무시한다(-638부터 불필요 서류가 없다).

### 서류 단계

| 상태 | `STANDARD` | `STANDARD_NO_DOC_TARGET` | `HOUSING_SEARCH` |
| --- | --- | --- | --- |
| `UNKNOWN`·`SUBMITTED` | `APPLY` | `APPLY` | `APPLY` |
| `DOCUMENT_TARGET` | `REVIEW` | — | — |
| `SELECTED`·`RESERVE` | `CONTRACT` | `REVIEW` | — |
| `HOUSING_SELECTED` | — | — | `CONTRACT` |
| `CONTRACTED` | `AFTER_HOUSING` | `AFTER_HOUSING` | `AFTER_HOUSING` |

- 절차를 모르면(직접 입력·공급 틀 미확인) `STANDARD`로 본다
- 지금 단계에 서류가 없으면 목록이 비고 `nextStage`만 있다. 당첨 먼저 공고의 `SUBMITTED` 기록은 심사(`REVIEW`) 서류를 미리 보기로만 본다

### 응답

```json
{
  "applicationId": "1024",
  "documentInfo": "AVAILABLE",
  "sourceUrl": "https://apply.lh.or.kr/notice/1",
  "currentStage": "REVIEW",
  "nextStage": "CONTRACT",
  "stage": "REVIEW",
  "preview": false,
  "trackNeeded": false,
  "myConditionGroups": ["외국인"],
  "totalCount": 2,
  "groups": [
    {
      "acquireType": "EXTERNAL_ISSUE",
      "count": 2,
      "documents": [
        {
          "requirementId": "DR-M08-01",
          "stage": "REVIEW",
          "name": "주민등록표초본",
          "decision": "REQUIRED",
          "conditionGroup": null,
          "reasonText": "공고에서 제출하도록 한 서류예요.",
          "checkQuestion": null,
          "acquireTypes": ["EXTERNAL_ISSUE", "MYMY"],
          "myMyAvailable": true,
          "copies": 1,
          "disqualifyNotes": null,
          "evidenceClauseIds": ["C-M08-12"],
          "targets": [
            { "targetKey": "HOUSEHOLD", "label": "세대원 수만큼", "state": "PREPARED", "issuedOn": "2026-10-05", "needsReconfirmation": false }
          ]
        },
        {
          "requirementId": "DR-M08-04",
          "stage": "REVIEW",
          "name": "외국인등록사실 증명서",
          "decision": "CONDITIONAL",
          "conditionGroup": "외국인",
          "reasonText": "해당자만 제출: 배우자가 외국인인 경우",
          "checkQuestion": null,
          "acquireTypes": ["EXTERNAL_ISSUE"],
          "myMyAvailable": false,
          "copies": null,
          "disqualifyNotes": null,
          "evidenceClauseIds": [],
          "targets": [
            { "targetKey": "SELF", "label": "본인", "state": "UNPREPARED", "issuedOn": null, "needsReconfirmation": false }
          ]
        }
      ]
    }
  ]
}
```

| 필드 | 설명 |
| --- | --- |
| `documentInfo` | `AVAILABLE` 또는 `MISSING`. `MISSING`이면 「제출서류 미확인 — 원문 확인」과 `sourceUrl`만 보이고 `groups`는 `[]`다. 직접 입력 기록, 공개한 분석이 없는 공고, 그 공고 버전에 서류 요건이 하나도 없는 경우다 |
| `sourceUrl` | 공고 원문 주소. 직접 입력 기록이면 회원이 적은 링크, 없으면 `null` |
| `currentStage` | 신청 상태로 정한 지금 단계 |
| `nextStage` | 지금 단계 뒤로 서류가 있는 첫 단계. 없으면 `null` |
| `stage`·`preview` | 이 응답의 단계와, 그것이 지금 단계가 아닌지 |
| `trackNeeded` | 기록에 신청 구분이 없어 공통 서류만 담았고, 신청 구분별 서류가 더 있는지 |
| `myConditionGroups` | 이 기록에 맞는 해당자 서류 묶음 이름(`documents[].conditionGroup`과 같은 값, -642). 선정순위에서 정한 것을 먼저, 신청자 유형에서 정한 것을 그다음에 둔다. 정하지 못하면 `[]`. FE는 이 묶음을 맨 위에 펼친다 |
| `totalCount` | 묶음 `count`의 합 = 서류 수 |
| `groups[].acquireType` | `NOTICE_FORM` 공고문 양식 · `POST_FORM` 게시 양식 · `EXTERNAL_ISSUE` 외부 기관 발급(주민센터·정부24·학교 등) · `MYMY` · `ONLINE_SIGN` 온라인 동의 · `SELF` 본인 준비. 이 순서로 온다. 표시 이름은 FE가 정한다 |
| `documents` | 발급 소요 기간이 긴 순, 같으면 이름순 |
| `documents[].acquireTypes` | 구하는 방법 전체. 묶음은 `MYMY`를 뺀 첫 값이고, `MYMY`만 있으면 `MYMY` 묶음이다 |
| `documents[].decision` | `REQUIRED` 그 신청 구분이면 모두 낸다(서류 묶음 `COMMON`·`ELIGIBILITY`·`POST_SELECTION`. 대상자별 자격 증빙은 내 유형일 때만, -680) · `CONDITIONAL` 조건에 해당할 때만 낸다(`EXTRA`·묶음 없음, 다른 유형의 자격 증빙). FE는 필수를 출처별 묶음으로, 해당자 서류를 「해당하면 내는 서류」로 따로 보인다 |
| `documents[].conditionGroup` | 해당자 서류의 대상 유형 이름(-642). 「신혼부부·신생아」·「차상위계층」·「대리 신청」 등이고, 정하지 못하면 「그 밖의 경우」다. 필수 서류는 `null`. FE는 이 이름의 소제목으로 묶는다 |
| `documents[].reasonText` | 필요 이유 한 줄. 해당자 서류면 누가 내는지다. 공고 원문 조건 문구(`reason_text`)가 있으면 그것, 없으면 필수 「공고에서 제출하도록 한 서류예요.」·해당자 「해당하는 경우에만 내는 서류예요. 공고문에서 조건을 확인해 주세요.」 |
| `documents[].checkQuestion` | `CONDITIONAL`일 때 해당하는지 묻는 질문(공고 `self_check_question`). 없으면 `null` |
| `documents[].disqualifyNotes` | 실격 사유 경고. 없으면 `null` |
| `documents[].evidenceClauseIds` | 원문 근거 조항 id(`evidence_link`, 연결한 순서). 비어 있지 않으면 A8 `DOCUMENT_REQUIREMENT`(`subjectId` = `requirementId`)로 근거를 연다(-334, -638) |
| `targets[]` | 체크 항목 하나. 세대원별 서류면 `HOUSEHOLD`, 아니면 `SELF`다 |
| `targets[].targetKey` | B16에 그대로 보낸다. `SELF` · `HOUSEHOLD` |
| `targets[].label` | 「본인」·「세대원 수만큼」 |
| `targets[].state`·`issuedOn`·`needsReconfirmation` | B16으로 저장한 값. 저장한 적 없으면 `UNPREPARED`·`null`·`false` |

### 다시 분석한 공고의 체크(-378)

AI가 같은 공고를 다시 분석하면(같은 판본의 새 규칙 차수) 요건 id(`DR-…`)가 밀릴 수 있다. 저장한 체크는 요건 id가 아니라 다시 분석해도 같은 서류면 같은 키(`natural_key`: 서류명·대상자·단계)와 단계·`targetKey`로 서류에 붙인다.

- 같은 키의 체크가 여러 차수에 있으면 가장 최근 차수의 값을 쓴다. 다시 분석한 뒤 새로 저장한 값이 이긴다
- 새 차수에서 빠진 서류의 체크는 보이지 않고, 새로 생긴 서류는 미체크다
- 한 차수 안에서 같은 키의 요건이 둘 이상이면 서류 하나로 정할 수 없다. 그 요건은 지금 차수에 그 id로 저장한 체크만 붙인다. 다른 서류에 잘못 붙는 것보다 미체크가 낫다
- 서류명 표기가 바뀌어 키가 달라지면 미체크로 보인다
- 공고 정정(새 판본)은 다루지 않는다. 정정 기능이 들어올 때 정한다
- 신청 경로가 바뀌면 공통 요건의 체크는 그대로 보이고, 새 경로 전용 요건은 미체크다. 이전 경로 전용 요건의 체크는 남아 있어 경로를 되돌리면 다시 보인다

### 오류

| HTTP | code | 언제 |
| --- | --- | --- |
| `400` | 공통 입력 오류 | 모르는 `stage` 값 |
| `401` | `UNAUTHORIZED` | 로그인 필요 |
| `404` | `APPLICATION_NOT_FOUND` | 없는 기록이거나 본인 기록이 아님. 숫자가 아닌 `applicationId`도 같다 |

### BE 구현(-187, -638, -642)

- 서류 결정은 `document_requirement.payload_json.requirement_group`으로 정한다(`DocumentListRule.decide`). 판정 기록은 읽지 않는다(-638)
- 세대원별 서류는 `household_scope_id`와 `per_member`가 모두 있는 요건이다. 체크 항목은 `HOUSEHOLD` 하나다
- 근거 조항(B20·B21 `evidenceClauseIds`)은 `evidence_link`(`owner_kind = doc_requirement`, `source_owner_id` = 요건 id)를 `source_evidence`와 이어 `source_clause_id`를 연결 순서대로 읽는다. 추출은 근거를 `payload_json`에 두지 않는다
- 신청 구분이 없는 기록은 공통 요건(`apply_track_id`가 없는 요건)만 담는다
- `ELIGIBILITY`를 필수로 본 것은 신청 구분으로 이미 걸렀기 때문이다. 다만 한 신청 구분 안에서 사람마다 다른 자격 증빙(예: 청년 전세임대의 수급자 증명서, 영구임대의 대상자별 증명서)은 대상 유형(`conditionGroup`과 같은 단어표)이 사람의 자격 유형이면 `myConditionGroups`에 있을 때만 필수, 아니면 해당자 서류다. 원문 조건에 「대상자: …」가 있으면 유형을 못 정해도 대상자별 서류다. 대상자가 적혀 있지 않고 유형도 못 정하면 필수로 둔다(-680)
- 대상 유형(`conditionGroup`)은 `DocumentListRule.findConditionGroup`이 서류 이름 + `reason_text`에서 유형 단어를 찾아 정한다. 표의 위에서부터 먼저 맞는 유형 하나다(예: 「배우자가 대리 신청할 때」 → 대리 신청). 단어 표는 개발 서버 공고 36개의 해당자 서류에서 모았다. 추출이 공고문 소제목을 담는 칸을 만들면 그 값으로 바꾼다
- 내 묶음(`myConditionGroups`)은 `DocumentListRule.findMyConditionGroups`가 정한다. 신청 기록 답(`answers_json`)의 선정순위 규칙 id로 지금 공고 차수의 순위 규칙(`ASSIGN_RANK`)을 찾고, 항목 코드(B9 `itemCode`)를 먼저 본다(`WELFARE_BASIC` → 수급자, `WELFARE_SINGLE_PARENT` → 한부모가족, `WELFARE_NEAR_POVERTY` → 차상위계층. 신청 기록 화면이 같은 코드로 「1순위 · 수급자」를 보여 준다). 표에 없는 코드면 규칙의 다듬은 대상 이름(B9 `subjectLabel`)과 원문 이름을 이어 같은 단어 규칙을 적용한다(-672). 그다음 신청자 유형을 잇는다. 신청자 유형은 등록 때 회원이 고른 답(`answers_json.applicantType`)을 먼저 보고, 답하지 않았으면 기록의 신청 구분이 가진 유형이다(유형은 골랐지만 공급구분을 몰라 신청 구분이 정해지지 않은 기록 때문). 유형 → 묶음(`NEWLYWED` → 신혼부부·신생아, `SINGLE_PARENT` → 한부모가족, `ELDERLY` → 고령자·부양, `YOUTH`·`STUDENT`·`JOB_SEEKER` → 청년·대학생). 「그 밖의 경우」와 겹침은 뺀다

---

## B21 서류 발급 기준 상세

### Endpoint

`GET /api/me/housing-applications/{applicationId}/documents/{requirementId}`

### 역할

서류 하나의 발급 기준 상세(10-1a·10-1b)다. 공고에 적힌 값만 내리고 없는 값은 `null`이다. 서류 사전의 일반 안내로 채우지 않는다. 로그인 필요.

### 응답

```json
{
  "requirementId": "DR-M08-01",
  "stage": "REVIEW",
  "name": "주민등록표초본",
  "acquireTypes": ["EXTERNAL_ISSUE", "MYMY"],
  "myMyAvailable": true,
  "sourceUrl": "https://apply.lh.or.kr/notice/1",
  "issuer": "주민센터·정부24",
  "issueCriteria": {
    "anchor": "NOTICE_DATE",
    "windowKind": "AFTER",
    "days": null,
    "issuedFrom": "2026-10-02",
    "text": "2026.10.02 이후 발급분",
    "missing": false
  },
  "onlineIssue": "정부24 온라인 발급",
  "fillRules": null,
  "submitMethods": "LH청약플러스 온라인 제출",
  "issueNotes": "주민등록번호 뒷자리 포함",
  "leadTimeNote": null,
  "disqualifyNotes": null,
  "evidenceClauseIds": ["C-M08-12"],
  "formFile": {
    "fileId": "DOC-b40127b8ea0f0d07",
    "kind": "NOTICE",
    "format": "PDF",
    "categoryLabel": "공고문(PDF)",
    "fileName": "청년매입임대주택_공고문.pdf",
    "openAction": "PDF_VIEWER",
    "sourceUrl": "https://apply.lh.or.kr/notice/1",
    "originalFile": null,
    "pageFrom": 12
  }
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `formFile` | `DB` + `BE` | 서류 양식 파일(-614). 추출이 연결한 양식(`payload_json.form_ref`, -286)이 기록의 공고 버전에 있을 때만 있고, 아니면 `null`이다. 추출은 확실할 때만 연결하므로 양식을 내는 서류도 `null`일 수 있다 |
| `formFile.fileId` ~ `originalFile` | `DB` + `BE` | A10 `files[]` 한 줄과 같은 값·규칙. 열 때는 `fileId`로 A9를 부른다 |
| `formFile.pageFrom` | `DB` | 공고문 안 양식의 시작 쪽(1부터). 게시글에 따로 첨부한 양식이면 `null` |

| 기준 | `issuedFrom` | `text` 예 |
| --- | --- | --- |
| `NOTICE_DATE` + `AFTER`, 기준일 있음 | 기준일 | 「2026.10.02 이후 발급분」 |
| `NOTICE_DATE` + `WITHIN_DAYS` | `null` | 「공고일(2026.10.02) 기준 30일 이내 발급분」 |
| `APPLY_DATE`·`SUBMIT_DATE` | `null` | 「신청일 기준 14일 이내 발급분」·「제출일 이후 발급분」 |
| 기준 없음, 공고일 기준인데 기준일 없음 | `null` | 「발급 기준일 공고 미기재 — 공급기관 확인 필요」, `missing: true` |

기준일은 B16 경고와 같다. 정정이 밝힌 기준일(`issue_window.base_date`), 없으면 현재 버전의 확정 공고일이다. 정정 공고면 정정 공고일이 된다.

### 오류

| HTTP | code | 언제 |
| --- | --- | --- |
| `401` | `UNAUTHORIZED` | 로그인 필요 |
| `404` | `APPLICATION_NOT_FOUND` | 없는 기록이거나 본인 기록이 아님 |
| `404` | `DOCUMENT_REQUIREMENT_NOT_FOUND` | 공고의 현재 판본·규칙 차수에 그 요건이 없음. 직접 입력 기록도 같다 |

### B20·B21 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| 출처 코드로 화면 문장 만들기, 미리 보기 요청 | `FE`(-334) |
| 필수 서류와 「해당하면 내는 서류」를 나눠 보이기 | `FE`(-638) |
| 서류 사전(일반 안내 발급처·출처·확인일)과 기관 대표 링크 | 미정(데이터 없음) |
| 「MyMy 대체 시 세대원 전원 동의 필요」 안내의 근거 칸 | 미정(추출 계약에 없음) |
| 판정 엔진에 신청 상태·제출 단계를 보내 엔진 단계와 맞출지 | 판정 담당 |

---

## B22 서류 준비 진행률

### Endpoint

`GET /api/me/housing-applications/{applicationId}/document-progress`

### 역할

신청 관리 목록(07)·신청 상세(07-6) 서류 카드의 「서류 준비 n/m」, 서류 단계 근거, 제출 마감 재료(PRE-05, BE -382). 지금 서류 단계의 사람별 체크 대상 중 준비한 수를 전체와 출처별로 센다. 저장하지 않고 조회할 때마다 계산하므로 B16 저장 뒤 다시 부르면 바뀐 값이 나온다. 로그인 필요. 종료 목록의 기록도 조회한다.

- 대상은 B20(지금 단계)의 `groups[].documents[].targets[]` 중 필수(`REQUIRED`) 서류의 대상 전부와, 해당자(`CONDITIONAL`) 서류의 대상 중 `state`가 `UNPREPARED`가 아닌 것이다(-638). 해당하는지 모르는 서류까지 세면 끝낼 수 없는 숫자가 되기 때문이다. 10 화면도 같은 규칙으로 센다
- 분자는 `state`가 `PREPARED`·`REPLACED_BY_MYMY`인 대상, 분모는 위 대상 전체다. 재확인이 필요한 대상(`needsReconfirmation`)은 미준비라 분자에서 빠진다
- 다른 단계·정정 전 판본·선별에서 빠진 요건의 체크 값은 B20에 나오지 않으므로 세지 않는다. 신청 상태가 바뀌어 단계가 바뀌면 새 단계 대상만 센다
- **`total`은 체크 대상 수다.** B20 `totalCount`는 해당자 서류까지 센 서류 수라 단위가 다르다
- 지금 단계 서류가 모두 해당자 서류면 체크 전에는 `total`이 `0`이다. 이때도 `progress`는 `READY`이고 화면은 `conditionalCount`로 입구를 보인다(-649)

### 응답

```json
{
  "applicationId": "1024",
  "progress": "READY",
  "stage": "REVIEW",
  "basis": { "status": "DOCUMENT_TARGET", "statusFlow": "STANDARD" },
  "trackNeeded": false,
  "prepared": 3,
  "total": 8,
  "conditionalCount": 2,
  "groups": [
    { "acquireType": "POST_FORM", "prepared": 1, "total": 1 },
    { "acquireType": "EXTERNAL_ISSUE", "prepared": 1, "total": 6 },
    { "acquireType": "MYMY", "prepared": 1, "total": 1 }
  ],
  "deadline": { "event": "DOC_SUBMIT", "point": "END", "sourceLabel": "대상자 서류제출 10.27(화) ~ 10.28(수) 10:00~16:00", "dateStatus": "FIXED", "date": "2026-10-28", "time": "16:00" }
}
```

| 필드 | 설명 |
| --- | --- |
| `progress` | `READY` 지금 단계 서류 1건 이상(필수·해당자, B20 `totalCount` > 0) / `NO_TARGETS` 서류 정보는 있지만 지금 단계 서류 0건 / `DOCUMENT_INFO_MISSING` B20 `documentInfo: MISSING`(직접 입력·분석 없음·요건 없음). `READY`여도 해당자 서류만 있으면 `total`이 `0`일 수 있다(-649) |
| `stage` | 신청 상태로 정한 지금 서류 단계. B20 `currentStage`와 같다 |
| `basis.status` | 기록한 진행 상태 |
| `basis.statusFlow` | 공고 절차(B3과 같음). 직접 입력이거나 공급 틀을 모르면 `null`. 단계 근거 한 줄(「서류제출 대상이라 심사 서류를 준비해요」 등)은 FE가 `stage`·`status`·`statusFlow`로 만든다 |
| `trackNeeded` | B20과 같다 |
| `prepared`·`total` | 준비한 대상 수 / 대상 수. 비율은 내리지 않는다. `progress`가 `READY`가 아니면 둘 다 `0` |
| `conditionalCount` | 지금 단계의 해당자(`CONDITIONAL`) 서류 수. 사람 수가 아니라 서류 수다. `progress`가 `READY`가 아니면 `0`(-649) |
| `groups[]` | 출처별 수. 순서와 `acquireType`은 B20 `groups[]`와 같다. `total` 합 = 전체 `total`. 대상이 없으면 `[]` |
| `deadline` | 지금 단계의 제출 마감 일정. 모양은 B17 `due`와 같다. 지난 일정도 내린다. 그 단계의 일정이 없거나 공고 미연결·취소면 `null` |

### `deadline` 규칙

| 단계 | 공고 일정 |
| --- | --- |
| `APPLY` | `APPLY` |
| `REVIEW` | `DOC_SUBMIT` |
| `CONTRACT` | `CONTRACT` |
| `AFTER_HOUSING` | 없음(`null`) |

- 기록한 신청 구분의 일정을 먼저, 없으면 공통 일정을 고른다. 같은 범위면 공고 기재 순서의 첫 일정이다
- 기간 일정은 `point: END`와 끝 날짜다. 확정 날짜(`FIXED`)가 아니면 `date`·`time`이 `null`이다. 날짜를 만들지 않는다
- D-day는 FE가 `dateStatus: FIXED`일 때만 계산한다

### 오류

| HTTP | code | 언제 |
| --- | --- | --- |
| `401` | `UNAUTHORIZED` | 로그인 필요 |
| `404` | `APPLICATION_NOT_FOUND` | 없는 기록이거나 본인 기록이 아님. 숫자가 아닌 `applicationId`도 같다 |

### B22 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| `stage`·`basis`로 단계 근거 문장 만들기, 출처 코드 표시 이름, D-day | `FE`(-334) |
| 목록 카드마다 B22를 부르는 부담이 크면 B2 항목에 n/m을 더할지 | `BE`·`FE` |

---

## F1~F3 공고별 찜

S4-A 「찜 → 이상형 월드컵 → 저장됨」의 찜 부분이다(FUT-13, BE -534, FE -560). 화면은 와이어프레임 01·01-1·02·02-1·03·04·04-1(Figma 「09 고도화」 FUT-02·06·07·13~15 섹션, Jira -538 「11/09 화면 결정」). 저장한 주택(저장됨)·「다시 고르기」·신청 관리 저장됨 카드는 아래 「F4~F6 저장한 주택」(-535)이다.

### Endpoint

```javascript
GET    /me/notices/{noticeId}/house-likes?trackId={trackId}                            // F1 찜 목록
PUT    /me/notices/{noticeId}/house-likes/{recruitUnitId}/{houseType}?trackId={trackId}  // F2 찜하기
DELETE /me/notices/{noticeId}/house-likes/{recruitUnitId}/{houseType}?trackId={trackId}  // F3 찜 풀기
```

- 로그인 필요. 회원은 JWT로 정하므로 다른 회원의 찜은 주소로도 닿지 않는다. 요청 본문은 없다
- `recruitUnitId`는 A15 `units[].recruitUnitId`, `houseType`은 A17 `rows[].houseType`(예: `29`, `29S`) 그대로다. 주소에 넣을 때 URL 인코딩한다
- `trackId`(선택)는 A15·A17에 보내는 것과 같은 신청 구분 id다. 공고 상세에서 고른 신청 구분을 세 API에 모두 같이 보낸다
- F2는 이미 찜한 주택이면 그대로 두고, F3은 찜하지 않은 주택이어도 200이다(여러 번 보내도 결과가 같다). 하트를 빨리 여러 번 눌러도 오류가 나지 않는다

### 찜 단위

- 찜 하나 = 단지(모집단위) × 주택형. 1세대 1주택만 신청할 수 있고 같은 단지·같은 공급유형의 금액이 같아서다. 평면은 추첨이라 고르지 않는다
- 공고의 지금 버전·규칙 차수에서 그 모집단위에 그 주택형 공급 배정이 있어야 찜할 수 있다. `trackId`를 주면 그 신청 구분 배정이 있어야 한다. 공급 배정이 하나도 없는 공고는 임대조건 행의 (모집단위, 주택형)이 주택이고, `trackId`는 신청 구분이 적힌 임대조건 행만 거른다(-685)
- 재추출로 단지가 없어지면 그 찜은 F1에서 빠지고 개수에서도 빠진다(지워지지는 않아 단지가 돌아오면 다시 보인다)

### F1 Response

```json
{
  "noticeId": "N-SH428",
  "trackId": "AT-SH428-1-youth-general",
  "likeCount": 2,
  "likes": [
    {
      "recruitUnitId": "RU-c8036b71-B08-2-12",
      "houseType": "29",
      "name": "방화스카이포레",
      "regionLabel": "서울특별시 강서구",
      "exclusiveAreaM2": 29.09,
      "rent": { "deposit": 72720000, "monthlyRent": 266000 },
      "rentRange": null,
      "rentConditional": false,
      "saved": false,
      "likedAt": "2026-11-10T10:00:00+09:00",
      "complex": null
    },
    {
      "recruitUnitId": "RU-c8036b71-B08-5-09",
      "houseType": "39",
      "name": "은뜨락 (서울리츠1호)",
      "regionLabel": "서울특별시 은평구",
      "exclusiveAreaM2": 39.49,
      "rent": null,
      "rentRange": { "deposit": { "min": 91800000, "max": 97200000 }, "monthlyRent": { "min": 367000, "max": 389000 } },
      "rentConditional": true,
      "saved": false,
      "likedAt": "2026-11-10T10:01:00+09:00",
      "complex": null
    }
  ]
}
```

| 필드 | 출처 | 설명 |
| --- | --- | --- |
| `likeCount` | `BE` | `likes`의 수. 찜 직후 팝업 「찜한 주택이 N개예요」·월드컵 입구 문구에 쓴다 |
| `likes[]` | `DB/BE` | 지금 공고에 있는 찜, 찜한 순서(오래된 것부터). 없으면 빈 배열 |
| `recruitUnitId` | `DB` | **지금 차수의** 모집단위 id. 재추출하면 값이 바뀔 수 있으므로 FE는 저장해 두지 말고 F1·A15에서 받은 값을 쓴다 |
| `houseType` | `DB` | 주택형 원문 |
| `name`·`regionLabel` | `DB` | A15와 같은 값. `regionLabel`은 「시·도 시·군·구」(예: 「서울특별시 강서구」). 대결 카드 제목 오른쪽 자치구는 FE가 이 값에서 줄여 쓴다. 모르면 `null` |
| `exclusiveAreaM2` | `DB` | 그 주택형 임대조건 행의 전용면적(㎡). 없으면 `null` |
| `rent` | `BE` | 하나로 정한 보증금·월세(원). 아래 「금액 고르기」 |
| `rentRange` | `BE` | `rent`를 정하지 못했을 때 남은 행들의 최소~최대. `deposit`·`monthlyRent` 각각 `{min, max}`, 그 칸 값이 하나도 없으면 `null` |
| `rentConditional` | `BE` | 행이 여럿이라 하나로 정하지 못했으면 `true`. A15와 같이 「주택형·신청 조건에 따라 달라요」 |
| `saved` | `DB` | 이 공고의 저장한 주택이면 `true`(06 「저장됨 · 이 공고에 신청할 주택」 띠). 공고마다 하나 이하. 저장은 F4 |
| `likedAt` | `DB` | 찜한 시각(KST) |
| `complex` | `DB/AI/BE` | 이 주택이 있는 기관 단지(A28)와 그 생활환경·사진(-608). 아래 「단지 칸」. 이을 수 없으면 `null` |

내 순위·가점, 비교 뱃지(「월세가 더 저렴해요」 등), 평면도는 싣지 않는다. 평면도는 A30(-628)을 FE가 고른다: `listUnitFloorPlans`(주택 상세와 같은 규칙) → 평면도에 단지 이름이 있으면 F1 `complex.name`과 같은 것만 → `getHouseTypeKey`로 주택형이 같은 첫 장. LH 평면도의 단지 이름은 기관 단지명(`notice_complex.name`)이라 `complex.name`과 같다.

### 단지 칸 `complex` (-608)

위 예시는 SH 공고라 `complex`가 `null`이다. LH 공고(개발 DB 과천지식정보타운 S12블록 행복주택, N-LH-2015122300020960)의 찜 한 장은 이렇게 온다.

```json
"complex": {
  "name": "과천지식정보타운 S12블록 행복주택",
  "address": "경기도 과천시 과천대로12가길 33",
  "latitude": 37.4171,
  "longitude": 126.9875,
  "nearby": [
    { "code": "SW8", "label": "지하철역", "radiusM": 1000, "count": 0, "nearestName": null, "nearestDistanceM": null },
    { "code": "BUS", "label": "버스 정류장", "radiusM": 500, "count": 6, "nearestName": "과천푸르지오오르투스", "nearestDistanceM": 210 },
    { "code": "MT1", "label": "대형마트", "radiusM": 1000, "count": 1, "nearestName": "GS더프레시 과천3점", "nearestDistanceM": 574 },
    { "code": "CS2", "label": "편의점", "radiusM": 1000, "count": 21, "nearestName": "GS25 과천오르투스점", "nearestDistanceM": 50 }
  ],
  "photo": {
    "fileId": "DOC-9376bc767a60d13c",
    "label": "단지조감도",
    "url": "https://oinkoink-dev-notice-files.s3.ap-northeast-2.amazonaws.com/raw/...?X-Amz-Expires=300&...",
    "expiresAt": "2026-11-10T10:05:00+09:00"
  }
}
```

| 필드 | 출처 | 설명 |
| --- | --- | --- |
| `complex` | `BE` | 모집단위를 기관 단지(A28)에 이은 결과. A15 `complexIndex`가 있으면 그 단지(-785)이고, 없으면 모집단위 이름(A15 `name`)으로 잇는다. LH·SH·GH 공고에서 채워진다(SH·GH -636). 공고에 기관 단지 목록이 없거나(매입·전세임대, SH 매입임대) 이을 수 없으면 `null` |
| `complex.name`·`address` | `DB` | A28 `name`·`address`와 같다. 기관 단지명은 A15 `name`과 다를 수 있다. 없으면 `null` |
| `complex.latitude`·`longitude` | `AI` | A28과 같은 WGS84 좌표. 위치를 못 찾았으면 둘 다 `null`. 출퇴근 경로(A29) `origins[]`에 그대로 쓸 수 있다 |
| `complex.nearby[]` | `AI/BE` | A28 `nearby.categories[]`를 종류마다 한 줄로 줄인 것. 순서·종류 코드는 A28과 같다(`SW8` 지하철역 · `BUS` 버스 정류장 · `MT1` 대형마트 · `CS2` 편의점 · `CE7` 카페 · `HP8` 병원 · `PM9` 약국 · `BK9` 은행 · `PO3` 공공기관 · `SC4` 학교 · `PS3` 어린이집·유치원). 주변 시설을 구하지 않았으면 빈 배열. 버스 정류장은 0곳이거나 정보가 없는 지역이면 빠진다 |
| `nearby[].radiusM` | `AI` | 그 종류를 찾은 반경(m). 버스 정류장 `500`, 그 밖은 A28 `nearby.radiusM`(지금 `1000`) |
| `nearby[].count` | `AI` | 반경 안 전체 개수 |
| `nearby[].nearestName`·`nearestDistanceM` | `AI` | 가장 가까운 곳 이름과 직선거리(m). 0곳이면 둘 다 `null` |
| `complex.photo` | `DB/BE` | 단지 사진 한 장. 아래 「사진 고르기」. 없으면 `null` |
| `photo.fileId` | `DB` | 문서 id. `url`이 없거나 만료되면 A9(`GET /files/{fileId}/access`)로 다시 받는다 |
| `photo.label` | `DB` | 기관 분류 이름(「전경사진」·「단지조감도」) |
| `photo.url`·`expiresAt` | `BE` | A9와 같은 S3 서명 주소(5분)와 만료 시각(KST). 서명 설정이 없으면 둘 다 `null` |

#### 모집단위와 단지 잇기

추출 모집단위 이름(A15)과 기관 단지명(A28)은 출처가 달라 표기가 다르다(「아양 B-4」 ↔ 「안성아양B-4(공임리츠) B-4」). BE `ComplexMatchRule`이 아래 순서로 하나를 고르고, 못 고르면 `null`이다(잘못된 단지보다 없는 편이 낫다).

1. 공백·괄호·기호와 「서울리츠N호」, 위 2번의 상품 표기·「경기행복주택」만 뺀 **전체 이름**(영문·숫자·괄호 안 글자 포함)이 같은 단지가 딱 하나면 그 단지. 숫자·영문만 다른 단지(「강동리엔파크 11단지」·「14단지」, 「평택BIX」·「연천BIX」, 「화성 진안1」·「진안2」)를 가른다(-636). FE 주택 상세에는 이 단계가 없다
2. 괄호 안·한글 아닌 글자와 「통합공공임대·공공임대·국민임대·영구임대·행복주택·아파트·역세권·블록·단지」를 뺀 지명이 서로 포함되는 단지가 딱 하나면 그 단지. FE 주택 상세 `findComplexForUnit`과 같다
3. 지명이 하나도 맞지 않는데 공고의 단지가 하나뿐이면 그 단지
4. 지명이 여럿 맞거나(같은 지명의 블록이 여럿) 지명으로 못 고르면, 그중 블록 코드(「B-4」·「A-1」을 하이픈 없이 대문자로)가 같은 단지가 딱 하나면 그 단지. FE 주택 상세에는 이 단계가 없다

개발 DB 찜할 수 있는 공고에서 이어지는 모집단위: LH 14곳 중 13곳(11/10, 「고덕 A-10」은 기관 단지명이 「AB-10」), SH 2026년 2차 행복주택(N-SH428) 28곳 중 22곳(11/11, 나머지 6곳은 SH주택정보에 단지가 없어 기관 단지 목록에 없다), GH 경기행복주택(N-GH-839) 22곳 모두, GH 안성공도(N-GH-843) 1곳.

SH·GH 단지는 -507이 넣는다(GH는 공고 상세 지구 소재지, SH는 SH주택정보 단지 주소, 위 A28 「11/10 SH·GH 단지 위치」). SH 매입임대(수요자맞춤형)는 단지가 없어 `null`이다.

#### 사진 고르기

- 공고의 기관 단지가 **하나**일 때만 그 공고의 단지 이미지 중 「전경사진」 → 「단지조감도」 순으로 첫 장을 쓴다(LH 상세 API 단지 이미지, 받은 파일만). 단지배치도·위치도 등은 사진이 아니라 쓰지 않는다
- 단지가 여럿인 공고는 이미지가 어느 단지 것인지 저장돼 있지 않아(파일명에만 있다) 사진이 없다
- SH·GH 공고는 단지 이미지를 받지 않아 사진이 없다(-636). SH주택정보 단지 사진은 공개 API가 아니고 이용 조건을 확인하지 못해 쓰지 않는다

### 금액 고르기

그 주택형 임대조건 행(A17 `rows[]` 중 `houseType`이 같은 행, 없으면 A15 `houseTypeKeys`의 키와 `houseTypeKey`가 같은 행(-799), 그것도 없으면 주택형이 없는 행)에서 고른다. 금액 값이 있는 행(`valueStatus: PRESENT`)만 본다.

| 경우 | `rent` | `rentRange` | `rentConditional` |
| --- | --- | --- | --- |
| 행이 하나 | 그 행 | `null` | `false` |
| 여러 행 중 회원에게 해당하는 행(A17 `condition.appliesToMe: TRUE`, 조건 없는 행 포함)이 하나 | 그 행 | `null` | `false` |
| 그 밖(판정 기록 없음, 해당 행 0개·2개 이상) | `null` | 해당하지 않는 행(`FALSE`)을 뺀 행들의 최소~최대 | `true` |
| 금액 값이 있는 행이 없음 | `null` | `null` | `false` |

- 신청 구분에 붙은 행(A17 `trackId`가 있는 행)의 조건은 그 신청 구분 안에서의 조건이다(예: 주거급여수급자 「전체」). F1을 그 `trackId`로 불렀을 때만 조건대로 보고, `trackId` 없이 불렀거나 다른 신청 구분이면 해당 여부를 「모름」으로 본다. 그래서 다른 신청 구분의 금액이 회원 카드에 하나로 정해져 보이지 않는다(-536, 개발 DB 과천 S12 26A). 조건으로 해당하지 않는(`FALSE`) 행은 그대로 뺀다

### F2·F3 Response

```json
{ "noticeId": "N-SH428", "trackId": "AT-SH428-1-youth-general", "likeCount": 3 }
```

`likeCount`는 같은 `trackId`로 F1을 부를 때의 개수다.

### 오류

| HTTP | 코드 | 경우 |
| --- | --- | --- |
| 401 | `UNAUTHORIZED` | 로그인 안 함 |
| 404 | `NOTICE_NOT_FOUND` | 없는 공고(F1~F3) |
| 404 | `HOUSE_NOT_FOUND` | F2만. 지금 공고에 없는 모집단위·주택형, 또는 `trackId` 배정이 없는 주택 |

### FE 연동 메모 (-560, 화면별)

이 절은 FE 구현용 요약이다. 화면 문구는 Jira -538 「11/09 화면 결정」이 기준이다.

| 화면(와이어프레임) | 부를 API | 할 일 |
| --- | --- | --- |
| 01 공고 상세 주택 섹션 | A15·F1(같은 `trackId`) | 카드 우상단 하트: F1 `likes`에 `recruitUnitId`가 같은 찜이 하나라도 있으면 채움. 카드의 오른쪽 `›`는 지운다. 하트 누르는 영역(44pt 이상)은 카드 이동과 따로 둔다 |
| 01 하트 누름 | A15 `houseTypes`·A17(그 모집단위) → F2 또는 F3 | 그 단지의 내 신청 구분 주택형이 1개면 바로 F2/F3. 2개 이상이면 02-1 주택형 고르기 시트(주택형마다 하트). 주택형 목록은 A15 `houseTypes`(같은 `trackId`)다. A17은 시트에 주택형별 면적·금액을 보일 때만 쓴다(`houseType`이 같은 행, 없으면 비움). A17 행에 주택형이 없는 금액 미기재 공고도 찜할 수 있다(-560). `houseTypes`가 비면(물색형 등) 하트를 그리지 않는다(-736) |
| 01-1 월드컵 입구 한 줄 | F1 `likeCount`(F2·F3 응답의 `likeCount`로 바로 갱신) | 0개 「마음에 드는 주택을 찜해 봐요!」(누르지 않음) / 1개 「찜한 주택 1개 저장하기 ›」 / 2개 이상 「찜한 주택 N개로 이상형 월드컵 하기 ›」. 주택은 「곳」이 아니라 「개」로 센다 |
| 02 주택 상세 | F1 | 우상단 하트 채움은 01과 같은 규칙(주택형 단위면 그 주택형) |
| 03 찜 직후 팝업 | F2 응답 `likeCount` | 2개 이상 「찜했어요! 이 공고에서 찜한 주택이 N개예요.」 → 「찜한 주택 N개로 이상형 월드컵 하기」 / 1개 「지금 찜한 주택은 1개예요. 1개 더 찜하면 이상형 월드컵을 할 수 있어요.」 → 「찜한 주택 1개 저장하기」. 둘 다 「더 둘러볼게요」로 닫는다 |
| 04 월드컵 시작·04-1 대결 | F1(참가 목록) | 카드: 사진 자리(`complex.photo.url`, 없으면 비움. 위 방법으로 고른 A30 평면도를 대신 쓸 수 있다. 쓰면 `sourceName` 출처 표기), 제목 「`name` · 전용 `exclusiveAreaM2`㎡」와 오른쪽 자치구(`regionLabel`), **보증금·월세 두 값만 크게**(`rent`, 없으면 `rentRange`를 「9,180만~9,720만 원」처럼 + 「조건에 따라 달라요」), **출퇴근 시간**(11/10, F1에는 없다. 월드컵 시작 때 참가 카드의 `complex` 좌표를 출발점으로 A29를 한 번 부른다. 장소·좌표가 없으면 숨김). 대진·진행·우승은 FE 상태로만 한다(BE 호출 없음) |
| 04-1 어필 한 마디 | F1 `complex.nearby[]`(-608) | 문장은 FE가 템플릿으로 만든다. 두 카드의 같은 종류(`code`) `nearestDistanceM`을 비교해 이긴 항목 하나로 「제가 지하철역이 [000]m 더 가까워요!」처럼 쓰고, 이긴 항목이 없거나 한쪽이라도 값이 없으면 말풍선을 띄우지 않는다. **생활환경만** 비교하고 보증금·월세·면적·출퇴근 시간은 말풍선에 넣지 않는다. LH·SH·GH 단지형 공고에 값이 있다(SH·GH -636) |
| 06 저장한 뒤 | F1 `saved` | 저장한 단지 카드 표시. 저장·다시 고르기는 F4(아래 「F4~F6 저장한 주택」) |

- A17 행에는 주택형이 있어도 그 주택형 공급 배정이 없을 수 있다(예: 샘플 강동리엔파크 11단지 29형, 배정은 29S). 주택형 목록을 A15 `houseTypes`로 만들면 이런 404는 생기지 않는다. 그래도 F2가 404 `HOUSE_NOT_FOUND`면(그 사이 재추출 등) 주택형 고르기 시트에서 그 주택형을 「찜할 수 없는 주택형」으로 보고 하트를 빈 채로 둔다
- F3로 저장한 주택(`saved: true`)의 찜을 풀면 저장도 함께 풀린다. 확인 문구를 띄울지는 FE가 정한다(-560)
- 찜 직후 화면을 다시 그릴 때는 F2·F3 응답 `likeCount`로 입구 문구를 바로 바꾸고, 하트 채움은 F1을 다시 불러 맞춘다

---

## F4~F6 저장한 주택

S4-A 「찜 → 이상형 월드컵 → 저장됨」의 저장 부분이다(FUT-14·15, BE -535, FE -561). 화면은 와이어프레임 04-2·04-3·05·06(Jira -538 「11/09 화면 결정」). 저장한 주택 = 「이 공고에 신청할 주택」이고 화면 상태 이름은 「저장됨」이다.

### Endpoint

```javascript
PUT    /me/notices/{noticeId}/saved-house/{recruitUnitId}/{houseType}  // F4 저장하기·다시 고르기
DELETE /me/notices/{noticeId}/saved-house                              // F5 저장 취소
GET    /me/saved-houses                                                // F6 저장한 주택 목록
```

- 로그인 필요. 요청 본문·`trackId`는 없다(저장은 신청 구분과 무관하다)
- `recruitUnitId`·`houseType`은 F1 `likes[]` 값 그대로다(A15·A17과 같음). 주소에 넣을 때 URL 인코딩한다
- 공고마다 저장한 주택은 **하나 이하**다. F4로 다른 주택을 저장하면 이전 저장이 풀리고 그 주택으로 옮긴다(06 「다시 고르기」 → 월드컵 → 04-2 「저장하기」가 그대로 F4다). 같은 주택을 다시 보내도 그대로다(저장 시각도 그대로)
- **찜한 주택만** 저장할 수 있다(409 `HOUSE_NOT_LIKED`). 화면 흐름(찜 → 월드컵·찜 1개 → 저장)에서는 늘 찜한 주택이다
- F5는 저장만 비우고 찜은 남긴다. 저장한 주택이 없어도 200이다. F3로 저장한 주택의 찜을 풀어도 저장이 풀린다
- 공고별로 지금 저장한 주택은 따로 묻지 않는다. F1 `likes[]`에서 `saved: true`인 찜을 쓴다(06 「이 공고에 저장한 주택」 상자의 주택명·보증금·월세도 그 찜의 값)

### 신청 기록과의 관계

- 신청 기록을 등록하면(B10) 그때 그 공고에 저장한 주택이 기록에 옮겨 적힌다. FE가 보낼 칸은 없다
- 기록이 생긴 공고는 F6에서 빠지고, 신청 관리에서는 그 기록의 B2 카드(`house`)로 보인다. 종료 기록도 같다
- 옮겨 적는 것은 **등록할 때 한 번**이다. 등록 뒤 「다시 고르기」·찜 풀기를 해도 기록의 `house`는 그대로다. 기록을 먼저 만들고 나중에 저장하면 그 기록의 `house`는 `null`이고, 그 공고는 기록이 있어 F6에도 나오지 않는다

### F4 Response

```json
{ "noticeId": "N-SH428", "recruitUnitId": "RU-c8036b71-B08-2-12", "houseType": "29" }
```

### F5 Response

```json
{ "success": true }
```

`data`가 없다(B7과 같다).

### F6 Response

```json
{
  "asOf": "2026-09-01T09:00:00+09:00",
  "items": [
    {
      "noticeId": "N-SH428",
      "agency": "SH",
      "noticeTitle": "2026년 2차 행복주택 입주자 모집공고 (2026. 8. 28. 공고)",
      "corrected": false,
      "recruitUnitId": "RU-c8036b71-B08-2-12",
      "houseType": "29",
      "savedAt": "2026-08-31T21:10:00+09:00",
      "nextSchedule": {
        "event": "APPLY",
        "point": "END",
        "sourceLabel": "신청 접수 인터넷",
        "dateStatus": "FIXED",
        "date": "2026-09-11",
        "time": null
      }
    }
  ]
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `asOf` | `BE` | D-day 기준 시각(KST). B2와 같다 |
| `items[]` | `DB/BE` | 신청 기록(공고 연결)이 아직 없는 공고의 저장한 주택, 저장한 순서(오래된 것부터). 「다시 고르기」를 하면 `savedAt`이 새로 찍혀 그 공고가 맨 뒤로 간다(-536). 공고마다 하나. 없으면 빈 배열 |
| `noticeId` · `agency` · `noticeTitle` · `corrected` | `DB` | B2와 같은 규칙(현재 공고 버전 제목, 정정 공고 여부) |
| `recruitUnitId` · `houseType` | `DB` | 「주택 바로보기 ›」로 여는 주택. **지금 차수의** 모집단위 id라 FE는 저장해 두지 않는다. 재추출로 단지가 없어지면 그 항목이 빠진다(F1과 같은 기준) |
| `savedAt` | `DB` | 저장한 시각(KST). 다시 고르면 새 시각 |
| `nextSchedule` | `DB/BE` | 접수 일정(`event: APPLY`). B2 `nextSchedule`과 같은 모양·같은 「지나지 않음」 규칙. 공고 공통 접수 일정을 먼저 보고, 없으면 신청 구분별 접수 일정 중 가장 이른 것. 접수가 끝났으면 `null` → 「접수 마감」 |

### 오류

| HTTP | 코드 | 경우 |
| --- | --- | --- |
| 401 | `UNAUTHORIZED` | 로그인 안 함 |
| 404 | `NOTICE_NOT_FOUND` | 없는 공고(F4·F5) |
| 404 | `HOUSE_NOT_FOUND` | F4만. 지금 공고에 없는 모집단위·주택형 |
| 409 | `HOUSE_NOT_LIKED` | F4만. 찜하지 않은 주택. F2로 먼저 찜한다 |

### FE 연동 메모 (-561, 화면별)

| 화면(와이어프레임) | 부를 API | 할 일 |
| --- | --- | --- |
| 04-2 우승·저장 확인 「저장하기」 | F4(우승한 찜의 `recruitUnitId`·`houseType`) | 찜 1개에서 바로 온 경우도 같다. 성공하면 04-3. 「다시 하기」는 BE 호출 없음 |
| 04-3 저장 완료 | F6(그 공고 항목의 `nextSchedule`) | 「저장됨」·접수 마감 D-[n]은 `nextSchedule.date`와 `asOf`로 FE가 만든다. `null`이면 「접수 마감」 |
| 05 신청 관리 「진행 중」 탭 | F6 + B2(`scope=ACTIVE`) | F6 항목을 탭 맨 위에 「저장됨」 카드로 붙인다(진행 단계 「아직 신청 전」, 다음 할 일 「신청하기 · 접수 마감」). 두 목록에 같은 공고가 겹치지 않는다(BE가 거름) |
| 05 「주택 바로보기 ›」 | F6 `recruitUnitId`·`houseType`, B2·B3 `house` | 02 주택 상세(A15·A17)로 연다. B2·B3 `house`가 `null`이면 버튼을 숨긴다. 고른 주택 이름 줄은 없다(Jira 「고른 주택 이름은 카드에 내리지 않는다」) |
| 06 공고 상세 저장한 뒤 | F1(`saved: true`인 찜) | 「이 공고에 저장한 주택」 상자와 「저장됨 · 이 공고에 신청할 주택」 띠. 저장한 찜이 없으면 01처럼 입구 한 줄 |
| 06 「다시 고르기」 | (월드컵) → F4 | 04로 가서 다시 월드컵. 04-2 「저장하기」에서 F4를 부르면 저장이 옮겨진다. 저장을 먼저 비울 필요는 없다 |
| 저장 취소(화면에 있으면) | F5 | 찜은 남는다 |

---

## U1 온보딩 단계 저장

### Endpoint

```javascript
PUT /members/me/onboarding/steps/{step}
```

### 역할

온보딩 1/8~8/8 중 한 단계의 답을 저장한다(USR-01). 단계마다 저장하므로 중간에 나가도 저장한 단계까지 남는다. 저장 후 U3과 같은 프로필을 돌려준다. 로그인 필요.

- 키는 컬럼 카탈로그 컬럼명이다. 단계별 키는 온보딩 UX 최종안·카탈로그 1절을 따른다. 다른 단계의 키를 보내면 400이다.
- 상태는 `ANSWERED`(값 필요) 또는 `UNKNOWN`(「잘 모르겠어요, 넘어갈게요」)만 보낸다. 넘어가기 링크가 없는 질문(1-1·1-2·2-1·2-2·3-1·4-1·5-1·6-3·8-1)의 `UNKNOWN`은 400이다.
- 앞 질문의 답 때문에 묻지 않는 후속 질문은 서버가 `NOT_APPLICABLE`로 정한다. 앞 질문을 넘어가면 후속은 `UNKNOWN`이다. 숨겨졌던 후속이 다시 보이게 되면 `NOT_ANSWERED`로 되돌린다(다시 물음).
- 값 형식
  - 날짜: `"2020-03-12"`
  - 금액·횟수: 정수(「소득 없음」은 0)
  - 목록: 코드 배열(7-1 「해당 없음」·7-2 「없음」은 `[]`)
  - 1-4-2 인원: `{"PARENT": 2}` 객체. 고르지 않은 관계는 서버가 0으로 채운다. 고른 관계는 1명 이상이어야 한다.
- 3-1-1은 `is_engaged`를 함께 보낸다. 예비부부면 `true`, 혼인신고일을 넣으면 `false` + `marriage_date`다.
- 4단계는 `children`에 자녀 목록 전체를 보낸다. 출생한 자녀는 `residentTogether`가 필수다. 오늘 이후 날짜면 태아로 저장하고 같은 세대 여부는 `NOT_APPLICABLE`이다.
- 값이 실제로 바뀌면 회원 입력 버전이 한 번 오른다. 같은 답을 다시 보내면 그대로다. 판정은 돌리지 않는다.

### Request

```json
{
  "answers": [
    { "key": "applicant_monthly_income", "state": "ANSWERED", "value": 2800000 },
    { "key": "applicant_total_assets", "state": "UNKNOWN" },
    { "key": "owns_car", "state": "ANSWERED", "value": false }
  ],
  "children": null
}
```

### 오류

| HTTP | code | 언제 |
| --- | --- | --- |
| 400 | `PROFILE_ANSWER_INVALID` | 카탈로그에 없는 키, 다른 단계의 키, 형식·허용 코드·범위가 맞지 않는 값, 같은 키 두 번 |
| 400 | `PROFILE_ANSWER_NOT_SKIPPABLE` | 넘어갈 수 없는 질문에 `UNKNOWN` |
| 404 | `ONBOARDING_STEP_NOT_FOUND` | 단계가 1~8이 아님 |

## U2 온보딩 완료

### Endpoint

```javascript
POST /members/me/onboarding/complete
```

### 역할

최종 확인 「확인했어요」. 모든 질문에 답했거나 넘어갔으면(`NOT_ANSWERED` 없음, 자녀가 있다고 했으면 한 명 이상) 온보딩 완료 시각을 기록하고 U3 프로필을 돌려준다. 이미 완료했으면 그대로 성공한다. 입력 버전은 올리지 않는다. 로그인 필요.

판정(A1·A2·A11 등)은 이 완료 시각이 있어야 판정 API를 부른다. 없으면 `NOT_EVALUATED`다. 판정 요청의 사용자 값은 저장한 프로필(값·응답 상태)에서 만든다(-402, BE 구현 기록은 `backend/.../judgment/README.md` 「회원 프로필 → 판정 요청」). 응답 JSON은 바뀌지 않는다.

| HTTP | code | 언제 |
| --- | --- | --- |
| 409 | `ONBOARDING_INCOMPLETE` | 답하지 않은 질문이 남음. 메시지에 이어서 답할 단계가 있다(U3 `resumeStep`과 같다) |

## U3 내 프로필

### Endpoint

```javascript
GET /members/me/profile
```

### 역할

11 내 정보와 온보딩 이어하기(USR-02). 로그인 필요.

### Response

```json
{
  "onboardingCompleted": false,
  "resumeStep": 2,
  "profileUpdatedAt": "2026-11-04T17:10:00+09:00",
  "categories": [
    {
      "step": 1,
      "category": "BASIC",
      "items": [
        { "key": "birth_date", "state": "ANSWERED", "value": "1999-03-02", "asOf": null, "source": "ONBOARDING" },
        { "key": "residence_move_in_date", "state": "UNKNOWN", "value": null, "asOf": null, "source": "ONBOARDING" },
        { "key": "co_registered_counts", "state": "ANSWERED",
          "value": { "PARENT": 1, "GRANDPARENT": 0, "SPOUSE_PARENT_OR_GRANDPARENT": 0, "GRANDCHILD": 0 },
          "asOf": null, "source": "ONBOARDING" }
      ]
    }
  ],
  "children": [
    { "personId": 12, "birthDate": "2027-02-20", "fetus": true, "residentTogether": null,
      "residentTogetherState": "NOT_APPLICABLE" }
  ],
  "noticeAnswers": [],
  "additionalAnswers": [
    { "key": "is_artist", "state": "ANSWERED", "value": true, "asOf": null, "source": "ONBOARDING" }
  ]
}
```

| 필드 | 출처 | 설명 |
| --- | --- | --- |
| `onboardingCompleted` | `DB` | U2를 마쳤는지(`member.profile_completed_at`) |
| `resumeStep` | `BE` | 이어서 물을 첫 단계. 모두 답했으면 `null` |
| `profileUpdatedAt` | `DB` | 프로필 마지막 수정(`member.profile_updated_at`). 프로필 표·자녀가 바뀌거나 완료하면 갱신된다 |
| `categories[]` | `DB` | 온보딩 단계별 항목(화면 순서). `category`는 `BASIC`·`STUDY_JOB`·`MARRIAGE`·`CHILDREN`·`HOUSING`·`INCOME_ASSETS`·`WELFARE`·`SUBSCRIPTION` |
| `items[].state` | `DB` | `ANSWERED`·`NOT_APPLICABLE`·`UNKNOWN`·`NOT_ANSWERED`. 화면 「모름」은 `UNKNOWN`, 「미입력」은 `NOT_ANSWERED` |
| `items[].value` | `DB` | `ANSWERED`일 때만 있다. 목록의 「해당 없음」은 `[]` |
| `items[].asOf` | `DB` | 소득·자산·자동차가액·배우자 소득을 입력한 날. 값이 바뀔 때만 바뀐다 |
| `items[].source` | `DB` | `ONBOARDING`(온보딩·내 정보) / `NOTICE`(공고에서 답함) |
| `children[]` | `DB` | 자녀 목록(태아 포함). `fetus`는 오늘 기준 |
| `noticeAnswers[]` | `DB` | 공고 추가 질문으로 저장한 항목(「공고에서 답한 정보」). 추가 질문 저장(-309) 전에는 빈 배열이다 |
| `additionalAnswers[]` | `DB` | 본인 추가 질문 칸(프로필에 저장하는 칸) 중 미입력이 아닌 항목 전부. 공고(A23)·내 정보(U4)에서 답한 것을 함께 담고 `source`로 구분한다. 11 내 정보가 추가 질문 칸을 보이고 고칠 때 쓴다(-517) |

## U4 내 정보 영역 수정

### Endpoint

```javascript
PUT /members/me/profile/steps/{step}
```

### 역할

11 내 정보에서 한 영역(1~8 단계)의 답을 고쳐 저장한다(USR-02·CHG). 저장 후 U3과 같은 프로필을 돌려준다. 로그인 필요.

- `answers`·`children`은 U1과 같다(키·상태·값 형식·후속 질문 처리·오류).
- `additionalAnswers`(선택)는 그 영역에서 고친 본인 추가 질문 칸이다. 키는 카탈로그 컬럼명이다. 온보딩 칸·공고 전용 칸·자녀와 따로 사는 가족 행 칸은 400이다.
  - 상태는 `ANSWERED`(값 필요), `UNKNOWN`(그 질문이 모름을 받을 때만), `NOT_APPLICABLE`(앞 질문을 「아니요」로 바꿔 뒤 칸을 비울 때. 앞 질문이 있는 칸이나 「해당 없음」 선택지가 있는 칸만)이다.
  - 값 형식·검사는 A23과 같다. 지역은 5자리 코드, 날짜는 오늘 이전이다.
  - 저장한 뒤 뒤 칸 상태를 A23과 같이 다시 계산한다. 앞 칸을 「아니요」로 바꾸면 뒤 칸이 `NOT_APPLICABLE`이 된다.
  - 고친 칸은 「공고에서 답함」 출처에서 빠진다(U3 `noticeAnswers`에서 빠지고 `source`가 `ONBOARDING`).
- 잘못된 칸이 하나라도 있으면 아무것도 저장하지 않는다.
- 금액은 값이 실제로 바뀔 때만 입력일을 오늘로 바꾼다. 값이 실제로 바뀌면 회원 입력 버전이 요청 하나에 한 번 오른다. 판정은 돌리지 않는다.
- 소득·자산·자동차·무주택·거주지·세대주·수급 자격 칸은 고친 값을 저장한 날부터 적용한다. 이전 값은 그 전 기준일 공고의 판정에 계속 쓴다(-578). 수정은 모두 「현실이 바뀜」으로 보고, 잘못 입력 정정은 따로 받지 않는다. 요청·응답 모양은 그대로다.

### Request

```json
{
  "answers": [
    { "key": "is_university_student", "state": "ANSWERED", "value": false }
  ],
  "children": null,
  "additionalAnswers": [
    { "key": "is_artist", "state": "ANSWERED", "value": true },
    { "key": "is_sme_worker", "state": "ANSWERED", "value": false },
    { "key": "last_house_disposal_date", "state": "NOT_APPLICABLE" }
  ]
}
```

### 오류

| HTTP | code | 언제 |
| --- | --- | --- |
| 400 | `PROFILE_ANSWER_INVALID` | U1과 같은 경우, 고칠 수 없는 추가 질문 칸, 받을 수 없는 값·`NOT_APPLICABLE`, 같은 칸 두 번 |
| 400 | `PROFILE_ANSWER_NOT_SKIPPABLE` | 넘어갈 수 없는 온보딩 질문이나 모름을 받지 않는 추가 질문에 `UNKNOWN` |
| 404 | `ONBOARDING_STEP_NOT_FOUND` | 단계가 1~8이 아님 |

## U5 내 정보 저장 전 확인

### Endpoint

```javascript
POST /members/me/profile/steps/{step}/change-preview
```

### 역할

저장하지 않고 이 영역 수정이 미칠 영향만 돌려준다(CHG). 요청은 U1과 같다(`additionalAnswers`는 아직 보지 않는다). 검증·오류는 U1과 같다. 안내 문장은 FE가 만든다. FE 연결은 S3 뒤다.

### Response

```json
{
  "affectedNoticeCount": 1,
  "changes": [
    { "key": "is_married_or_engaged", "previousState": "ANSWERED", "previousValue": false,
      "newState": "ANSWERED", "newValue": true }
  ]
}
```

| 필드 | 설명 |
| --- | --- |
| `affectedNoticeCount` | 결과가 달라질 수 있는 공고 수. 진행 중인 공고 연결(`LINKED`) 신청 기록의 공고를 하나씩 센다 |
| `changes[]` | 저장하면 바뀌는 항목의 이전·새 상태와 값. 앞 답을 바꿔 후속 질문이 함께 바뀌는 항목도 들어간다. 입력일만 다른 것은 넣지 않는다 |

## U6~U9 내 장소

### Endpoint

```javascript
GET    /me/places
POST   /me/places
PUT    /me/places/{placeId}
DELETE /me/places/{placeId}
```

### 역할

출퇴근 경로(A29)의 도착 장소. 「직장」·「학교」·직접 이름 붙인 장소를 칩으로 고른다(-508). 로그인 필요. 회원당 5개까지. 회원을 지우면 함께 지운다.

### 장소

```json
{
  "placeId": "12",
  "label": "직장",
  "name": "역삼역 2호선",
  "address": "서울 강남구 강남대로 지하 396",
  "latitude": 37.500622,
  "longitude": 127.036456
}
```

| 필드 | 설명 |
| --- | --- |
| `placeId` | 장소 ID 문자열 |
| `label` | 칩 이름 1~10자. 「직장」·「학교」 또는 회원이 쓴 이름. 회원 안에서 겹치지 않는다 |
| `name` | 장소 이름 1~50자(장소 검색 결과의 이름) |
| `address` | 도로명주소(없으면 지번, 둘 다 없으면 `null`). 표시용 |
| `latitude` · `longitude` | WGS84 좌표. FE가 장소 검색(카카오 지도 JS 장소 검색)으로 얻는다. 국내 범위(위도 33~39, 경도 124~132)만 |

- U6 응답은 `{ "places": [장소…] }`이고 만든 순서다. 장소가 없으면 `[]`.
- U7(추가)·U8(수정) 요청 본문은 `placeId`를 뺀 장소다. U8은 보낸 내용으로 통째 바꾼다(`address`를 빼면 지운다). 응답은 저장한 장소 하나다. U9는 `data: null`로 200이다.

### 오류

| 상황 | 응답 |
| --- | --- |
| 칸 누락·길이·좌표 범위 위반 | 400 `VALIDATION_FAILED` |
| 같은 `label`이 이미 있음 | 409 `PLACE_LABEL_DUPLICATED` |
| 5개를 넘게 추가 | 409 `PLACE_LIMIT_EXCEEDED` |
| 없거나 본인 장소가 아님(U8·U9) | 404 `PLACE_NOT_FOUND` |

### U10 장소 찾기

```javascript
GET /me/places/search?query=역삼역
```

장소 추가(U7) 전에 회사·학교 이름으로 좌표를 찾는다(-627). BE가 카카오 로컬 키워드 검색을 대신 부른다(앱에 카카오 REST 키를 두지 않는다). 로그인 필요. 검색어와 결과는 저장하지 않는다.

```json
{
  "places": [
    { "name": "역삼역 2호선", "address": "서울 강남구 테헤란로 지하 156",
      "latitude": 37.5006744185994, "longitude": 127.03646946847, "category": "지하철역" }
  ]
}
```

| 필드 | 설명 |
| --- | --- |
| `query` | 검색어 1~50자. 비었거나 길면 400 `VALIDATION_FAILED` |
| `places[]` | 카카오가 준 순서, 최대 10개. 결과가 없으면 `[]` |
| `name` | 장소 이름. U7 `name`으로 쓴다 |
| `address` | 도로명주소(없으면 지번, 둘 다 없으면 `null`). U7 `address`로 쓴다 |
| `latitude` · `longitude` | WGS84. 국내 범위(U7과 같음) 밖의 결과는 뺀다 |
| `category` | 분류 이름(예: 지하철역). 없으면 `null`. 목록 표시용 |

- 검색할 수 없으면(키 없음·카카오 오류) 503 `PLACE_SEARCH_UNAVAILABLE`. FE는 「지금은 검색할 수 없어요」.
- 키는 서버 env `KAKAO_LOCAL_REST_API_KEY`, 없으면 로그인용 REST 키(`KAKAO_CLIENT_ID`)를 쓴다.

### 개인정보 고지

- 장소는 개인정보 수집·이용 동의(2026-11-10 판)의 선택 항목 「출퇴근 장소」다. 장소 검색어는 카카오로 가고(처리 위탁), 경로를 찾을 때 좌표만 TMAP으로 간다.
- FE는 회원이 **처음 장소를 저장할 때** 저장 전에 고지 시트를 보인다. 문구 초안: 「입력한 장소는 출퇴근 시간 계산에만 쓰고, 경로를 찾을 때 좌표만 TMAP에 보내요. 편집에서 언제든 고치거나 지울 수 있어요.」(-637에서 편집 메뉴를 더하며 바꿈)
- 서버는 따로 동의 기록을 남기지 않는다(선택 항목이고 저장 자체가 입력 행위다).

## Reference · 신청 기록 등록 코드

신청 상태·종료 사유는 「Reference · 신청 관리 코드」와 같다.

### 07-3 ③ 선택지 — FE 고정 표

B9 `statusFlow`로 고른다. 모든 흐름 끝에 종료 사유 3개와 「잘 모르겠어요」 `UNKNOWN`을 붙인다.

| `statusFlow` | ③ 선택지 |
| --- | --- |
| `STANDARD` | `SUBMITTED` · `DOCUMENT_TARGET` · `SELECTED` · `RESERVE` · `CONTRACTED` |
| `STANDARD_NO_DOC_TARGET` | `SUBMITTED` · `SELECTED` · `RESERVE` · `CONTRACTED` |
| `HOUSING_SEARCH` | `SUBMITTED` · `HOUSING_SELECTED` · `CONTRACTED` |
| `null` / 직접 입력 | 위 상태 전부 |

### `answerState` (입력 상태)

용어사전의 「없음·모름·미입력·건너뛰기」 구분을 따른다.

| 값 | 용어사전 | 뜻 | 화면 |
| --- | --- | --- | --- |
| `ANSWERED` | — | 값을 골랐다 | 고른 값 |
| `UNKNOWN` | 모름 (Unknown) | 「기억나지 않아요」를 명시적으로 골랐다. `null`·미입력과 다르며 다시 묻지 않는다 | 「모름」 |
| `NOT_PROVIDED` | 미입력 (Not Provided) | 답하지 않았다(건너뛰기 포함). 필요한 화면에서 다시 물을 수 있다 | 「미입력」 |

### 그 밖의 값

| 필드 | 값 |
| --- | --- |
| `source` | `LINKED`(B10으로 저장) · `MANUAL`(B11로 저장, `noticeId: null`). 응답에서 두 기록을 구분 |
| `inputMode` | `HIDDEN` · `PREFILLED` · `SELECT` |
| `suggestedBasis` | `MY_TRACK` · `ASSESSMENT` · `null` |
| `answers.*.basis` | `MY_TRACK` · `ASSESSMENT` · `AUTO` · `USER` |

### B8~B13 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| B8을 따로 둘지, A11에 「마감 기간 제한 없음」·「공고일순」 파라미터를 더할지 | `BE` — 따로 둔다(-406) |
| ①~③ 중간 저장(이어쓰기)이 필요한지 | `BE` |
| B10으로 기록한 신청 구분을 A6 내 신청 구분에도 반영할지. 반영하면 다음 A1에서 재판정된다 | `BE` — 반영하지 않는다(-310) |
| `answers.*`의 입력 상태를 칸마다 저장하는 구조가 DB `housing_application_record`에 맞는지 | `BE` — 칸별로 `answers_json`에 저장한다(-310) |
| `priorityCategoryOptions`를 A5 `rankLevels`에서 만들 수 있는지. 한 순위에 규칙이 여럿일 때 규칙별 `conditionId`·`itemCode`가 오는지 | `BE` — A5와 같은 순위 규칙으로 만들고, 규칙별 `conditionId`·`itemCode`가 온다(-241) |
| 어느 공고가 선정순위를 신청자가 고르는 공고인지 추출 데이터로 알 수 있는지 | `AI(추출)` · `BE` — 지금은 추출 칸을 쓰지 않고 신청 구분별 선택지 수로 정한다(-241, B9 `HIDDEN` 조건) |
| `suggested` 신청자 유형을 A1 판정 기록(`idStatus: MATCH`)에서 읽을 수 있는지 | `BE` — 읽는다. A1이 `JUDGED`이고 `CURRENT`일 때만(-241) |
| 예비입주자만 뽑는 공고(제주)에서 `STANDARD`의 「당첨」을 숨길지 | `BE` |
| 신청 기록이 판정 입력 정보가 아니라는 문장. 판정 요청의 `applicationStatus`와 공통 정책의 상태 조건 규칙과 맞는지 | `BE` — 진행 중 기록은 판정 입력이 아니고, 종료 목록 기록만 `history.records`로 싣는다(-242) |
| B12로 신청 구분을 고칠 때 기록의 공고 버전·`rule_revision`도 현재 버전으로 바꿀지 | `BE` — 바꾼다(-242). 검사도 현재 버전 선택지로 한다 |

---

---

## Reference · 결정 기록

S15P31A303-352(11/02)에서 정한 BE 결정이다. 근거는 [계획서](../plan/backend/S15P31A303-352-assessment-api-decisions.md)에 있다. AI와 정한 것은 11/02 추출 담당 답변을 따랐고, 아직 정하지 않은 항목은 "답변에서 새로 나온 것"에 담당과 함께 남긴다. 그 항목은 정해지기 전에는 추측으로 구현하지 않고 담당자에게 묻는다. 결정되면 본문과 이 목록을 함께 고친다.

### API 계약

| 항목 | 결정 | 본문 |
| --- | --- | --- |
| A2 동기/비동기 | 동기. `UPDATING`은 공고 쪽 분석·정정 반영 중(판정 API `NOT_READY`)일 때만, `retryAfterSeconds` 30 | A1·A2 역할 |
| A1 재사용 기준 | -236 재사용 키(회원·입력 버전·공고 버전·규칙 차수·스키마·엔진 버전·판정 요청 본문). 신청일 기준 판정은 같은 KST 날짜만. 다르면 `404 ASSESSMENT_NOT_FOUND`. `NOT_EVALUATED`·`NOT_SUPPORTED`는 A1이 200으로 바로 답함 | A1·A2 재사용 기준 |
| 동시 POST | v1은 중복 기록 허용. A1은 최신 1건 | A1·A2 동시 POST |
| A3/A4 조회 단위 | A안. `assessmentId` = `"{판정 기록 ID}:{trackId}"` | A3/A4 조회 단위, A1·A2 `assessmentId` |
| `NO_MATCH` 신청 구분의 `assessmentId` | 판정 기록이 있으면 모든 신청 구분에 줌. `null`은 기록이 없을 때만 | A1·A2 `assessmentId` |
| A6 `If-Match` | 쓰지 않음. 마지막 저장을 따름 | A6 |

### 구현·데이터 연결

| 항목 | 결정 | 본문 |
| --- | --- | --- |
| `autoTransferTrackId` | v1은 항상 `null`. 추출 값이 원문 문자열이라 `trackId`로 잇지 못함 | A1·A2 |
| `shortfallTransferTrackId` | v1은 항상 `null`. 이유 같음 | A5 |
| `checkGuide` 원문 | v1은 항상 `null`. 출처는 -309에서 정함 | A3 |
| `member_id` → `relation` | 가능. 요청 세대원 표로 되돌림, 없으면 `HOUSEHOLD_MEMBER` | A3 `causeMembers` |
| `missing_fields` → `{field, relation}` | 가능. 앞부분이 요청 세대원 id일 때만 나눔 | A3 `missingFields` |
| A7 조회 구조 | 유지. 판정 기록의 `evidence_clause_ids`를 기록의 공고 버전에서 찾음. 기록에 근거 id가 남는지는 -301 첫 단계에서 확인 | A7 |
| `PREVIOUS` 판정의 A8 근거 | A8은 항상 현재 공고 버전. 판정 당시 근거는 A7 | A8 |
| `pageLabel` | `printed_page`, 없으면 `pageIndex + 1`. 쪽이 없는 근거는 `null` | A7 / A8 공통 Response |

### AI와 정한 부분

11/02 추출 담당(재현) 답변. 네 항목 모두 **DB 마이그레이션이 필요 없다.** 규칙의 새 값은 `assessment_rule.payload_json`에, 선정 방식·기준표는 `notice_revision.supporting_objects_json`에 들어간다.

| 항목 | 결정 | 할 일·담당 | 그전 규칙 |
| --- | --- | --- | --- |
| 대상 항목 코드 별도 칸(`topic_code`) | **둔다.** LLM이 이미 내는 값이다. `natural_key`는 버전 비교용 키라 화면 표시에 쓰면 구성이 바뀔 때 깨지고, `UNSUPPORTED` 규칙은 마지막 조각이 조항 id가 된다 | AI: `Rule`·판정 응답 `Condition`에 `topic_code` 추가, `UNSUPPORTED` 규칙은 `OTHER_…`. BE: `itemCode`를 `Condition.topic_code`로 채움 | `natural_key` 마지막 조각 |
| 기준표 기준 종류·% 칸 | **1차에는 두지 않는다.** 표 하나에 %가 하나가 아닌 경우가 있다(SH "100퍼센트 (1인 +20%p, 2인 +10%p 반영)", 자산표는 % 없음) | AI: 기준표 원문 이름에 LLM 메모("(이 묶음에 기준표 없음)", "(단위: 만원, 원 환산)" 등)가 섞이지 않게 추출 지시 수정(304-v3) | 기준표 원문 이름 |
| 선정 단계 코드 고정 목록 | **고정한다.** 지금 목록 8개: `ELIGIBILITY`·`PRIORITY`·`RANK`·`POINTS`·`LOTTERY`·`APPLY_ORDER`·`UNTIL_QUOTA`·`OTHER`. 목록 밖 값은 `OTHER` | AI: `schema/codes.py` 코드 목록으로 올림 | 같음 |
| 전환 대상 신청 구분 ID | **둔다.** LLM이 아니라 코드가 연결한다 | AI(304): 선정 묶음이 유의사항(GUIDE) 조항도 읽게 하고, P6b에서 같은 공급대상의 `GENERAL` 신청 구분을 찾아 `selection_method.shortfall_transfer_track_id`·`rejected_transfer_track_id`에 `AT-…` ID를 채움(못 찾으면 `null`). 데이터는 337 재적재 뒤에 들어옴. BE: 그 ID를 `source_apply_track_id` 기준으로 `trackId`로 바꿈 | `autoTransferTrackId`·`shortfallTransferTrackId`는 `null` |

### 답변에서 새로 나온 것

| 항목 | 내용 | 담당 | 상태 |
| --- | --- | --- | --- |
| `INCOME_ASSET` 코드 | 명세 A3에는 있지만 AI 코드·추출 결과에는 없다. 소득·자산·자동차를 묶은 규칙은 지금 지시대로 `INCOME`으로 나와 "소득"으로만 표시된다. 명세를 고칠지 추출 지시를 고칠지 정해야 한다 | FE + AI | 결정 필요 |
| 선정 단계 순서 | 묶음을 합칠 때 묶음 순서를 따라서 `stepCodes`가 원문 순서라는 보장이 없다(전북 `RANK, PRIORITY, OTHER, LOTTERY`, 원문 대조 전). FE는 이 순서대로 보여 준다 | AI(추출) | 확인 필요 |
| SH 선정 방식 누락 | 추출 코드 문제가 아니었다. 11/02 답변의 "10개 중 4개"는 선정 묶음 상한을 늘리기 전 옛 처리 기록을 재생한 표본 결과다. 최신 기록과 304 실호출에서는 10개 모두 나오고, 230 v2 적재 파일에도 10개 있다 | AI(추출) | 해결(304) |

---

## 직접 추가 할 일 API (-379, 삭제)

-635에서 지웠다. `/api/me/custom-tasks` 경로와 `CUSTOM_TASK_NOT_FOUND`는 더 없다.

## 내 신청 일정 달력 API (-254)

`GET /api/me/preparation/schedules?month=2026-11` 또는 `?date=2026-11-05`.
인증 필수. month/date는 정확히 하나를 지정한다. 형식·존재하지 않는 날짜·동시 지정·누락은 400 `VALIDATION_FAILED`다.
월 조회는 첫날부터 마지막 날까지, 날짜 조회는 해당 날짜만 양 끝 포함한다.

성공 응답의 `data`는 `{asOf,from,to,events}`다. `asOf`는 서버 기준 시각(KST)이며 FE는 이 날짜를 오늘로 쓴다(-324). 빈 결과는 `events:[]`다.
일정은 `{eventId,date,time,source,event,title,noticeId,noticeTitle,applicationId,point,completed}`이며 선택 값은 null이다.
`event`(A16과 같은 일정 코드)·`noticeTitle`(「[정정공고]」를 뗀 신청 기록의 공고 제목)·`applicationId`(일정을 낸 진행 중 신청 기록 id)는 NOTICE의 값이다(-324).
NOTICE의 `eventId`는 `NOTICE:{noticeId}:{일정 항목 id}:{START·END·DAY}`이며 마지막 `:` 앞부분이 같은 두 점이 한 기간이다.
예: `{"eventId":"NOTICE:N-1:SI-1:START","date":"2026-02-24","time":"10:00","source":"NOTICE","event":"APPLY","title":"신청기간","noticeId":"N-1","noticeTitle":"청년 전세임대","applicationId":"12","point":"START","completed":false}`.

- NOTICE: 본인의 진행 중(`is_completed=false`) 신청 공고의 현재 버전·공개 규칙 차수만 읽는다. CANCELLED 공고와 미확정(TBD/INDIVIDUAL_NOTICE) 일정은 제외한다. 신청 구분별 일정은 본인의 구분과 일치할 때만 포함한다. 같은 공고·일정·지점은 한 번 표시한다.
- 기간은 시작 START·종료 END만 표시한다. 같은 날짜·시각이면 단일 일정(point=null)이다. 중간 날짜에 임의 일정을 만들지 않고 원문에 없는 시각은 null로 둔다. title은 일정 원문 라벨이다.
- 기간이 조회 범위와 겹치면 START·END를 범위 밖 날짜여도 둘 다 낸다(-324). 예: 2/24~12/31 신청기간은 `month=2026-11`에도 2/24 START·12/31 END로 온다. 범위와 겹치지 않는 기간과 범위 밖 단일 일정은 내지 않는다.
- 직접 추가 할 일(CUSTOM)은 -635에서 지웠다. `source`는 `NOTICE`뿐이다.
- 날짜 → 시각(null은 뒤) → eventId 순서다. NOTICE의 completed=false는 달력 표시값이며 공고 일정 완료 처리 기능은 제공하지 않는다.
