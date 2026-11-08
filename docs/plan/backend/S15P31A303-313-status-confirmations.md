# S15P31A303-313 — 지난 일정의 상태 확인 건·숨김 설정 API

## 티켓·완료 기준

- 티켓: [S15P31A303-313](https://ssafy.atlassian.net/browse/S15P31A303-313), 11/08 `진행 중`으로 바꿈.
- 브랜치: `feat/S15P31A303-313-status-confirmations` (11/08 `origin/develop` 476773d에서 분리, -243 머지 포함).
- 크기: 큼. 새 공개 API 2개, DB 쓰기(`confirmation_preference`), 상태 규칙, 명세 추가.
- 완료 기준(Jira 본문):
  - [ ] KST 기준 확정 일정이 지났고 후속 결과·제출이 미확인인 기록을 찾는다. TBD·개별 안내에는 날짜를 만들지 않는다
  - [ ] `statusFlow`별 다음 결과 선택지(서류 먼저 / 당첨 먼저 / 물색형, 결정 76)
  - [ ] 당첨 먼저 공고: 당첨 + 당첨자 서류 마감 지남 + B5 제출 기록 없음 → 「서류 제출 마감일이 지났어요. 제출했나요?」(결정 67)
  - [ ] 여러 건이면 한 번에 목록으로. 정정 건(-246)과 합치는 위치를 계획서에서 정함
  - [ ] 확인 건별 오늘 숨김 / 다시 보지 않기 저장. 오늘 숨김은 KST 다음 날 해제, 영구 숨김은 그 확인 건에만
  - [ ] 결과 저장은 B4·B5 재사용, 저장 후 확인 건 해소. 「아직 확인 못함」은 상태 유지
  - [ ] 정정으로 같은 확인 건의 일정만 바뀌면 숨김 유지, 연기된 옛 날짜로 독촉하지 않음. 후속 단계 확인 건은 별도
  - [ ] 날짜 경과만으로 선정·탈락·계약·지위 소멸을 처리하지 않는 테스트
  - [ ] 새 API를 명세에 더하고, B5에도 「07-5 확인 건 해소」 규칙을 적음

## 명세·자료 점검 (11/08)

- 저장소 명세의 B 번호는 B17(-243)까지 쓰였다. 새 API는 **B18·B19**다. Jira 본문의 「B14부터」는 「B18부터」로 고친다(확인 후).
- Drive 「FE-BE API 명세서(11/02)」 사본은 11/05 이후 바뀌지 않았고 07-5 API가 없다.
- 확인 건 규칙의 원본은 통합 기획안 PRE-04 명세 표(Notion 10/28)다. 아래 「확인 건 표」가 그것을 옮긴 것이다.
- DB `housing.confirmation_preference`(기록 × `confirmation_key` 유일, `hidden_until_kst_date`·`hidden_permanently`·`resolved_at`)가 이미 있고 backend 계정에 읽기·쓰기 권한이 있다. 기록을 지우면 `ON DELETE CASCADE`로 함께 지워진다(B7). 마이그레이션은 필요 없다.
- 관련 티켓: -186·-242·-243·-252 `완료`, -382(서류 카드) `해야 할 일`, -324(FE 연동) `해야 할 일`. **-246(정정 요약 API)은 Jira에서 찾을 수 없다**(없는 키이거나 권한 없음).

## 왜 필요한가

07-5 팝업과 홈 알림(종)의 「확인할 것」 목록에서, 공고상 발표·마감일이 지났는데 사용자가 결과를 기록하지 않은 신청을 물어봐야 한다(PRE-04, 결정 1). 날짜가 지났다고 앱이 자동으로 당첨·탈락 처리하지 않고, 사용자가 답하면 B4·B5로 저장한다. 지금은 이 확인 건을 찾는 API도, 숨김 설정을 저장하는 API도 없다.

## 설계 선택 — 추천안으로 진행하려면 확인만 해 주세요

| # | 정할 것 | 선택지 | 추천 | 이유 |
| --- | --- | --- | --- | --- |
| 1 | 확인 건 해소 방법 | ① 조회할 때 상태·제출 기록으로 다시 계산한다. 저장해 두지 않고 `resolved_at`은 쓰지 않는다 ② B4·B5 저장 때 `resolved_at`을 기록한다 | ① | B4로 상태를 바꾸거나 B5로 제출하면 조건이 더 이상 맞지 않아 그 확인 건이 저절로 빠진다. -186 코드(이가은)를 고치지 않는다. B6으로 제출을 취소하면 다시 생기는 것도 저절로 된다. -243과 같은 「읽을 때 계산」 원칙(결정 2)이다 |
| 2 | 코드 위치 | ① `housingapplication` 모듈 ② `preparation` 모듈(-243 자리) | ① | 확인 건은 신청 상태·제출 기록의 일이다(APP-02). 진행 중 카드 조회, 공고 현재 버전·일정·절차를 한 번에 주는 `ApplicationCardParts`, 일정이 지났는지 판단하는 `ScheduleEntry`가 모두 이 모듈에 있다. `preparation`에 두면 -243처럼 공고 읽기 코드를 또 만들어야 한다 |
| 3 | 정정 건과 합치기 | ① FE가 B18과 정정 API를 따로 불러 한 목록으로 합친다 ② BE가 합친다 | ① | 정정 API(-246)가 아직 없다. 홈처럼 컴포넌트별로 부르면 한쪽 실패가 다른 쪽을 막지 않는다. B18은 상태 확인 건만 내린다 |
| 4 | 확인 건 키 | ① `상태:일정 종류`(예: `SUBMITTED:DOC_TARGET_ANNOUNCE`), 날짜 없음 ② 날짜 포함 | ① | DB 칸 설명이 「일정 날짜만 쓰지 않는다」이고, 완료 기준이 「정정으로 일정만 바뀌면 숨김 유지」다. 상태가 바뀌면 키가 달라져 후속 단계 확인 건은 별개가 된다 |
| 5 | 「지났다」 판단 | ① 그 기록에 적용되는 같은 종류 일정이 모두 확정(`FIXED`)이고 모두 지났을 때. 표시는 가장 늦은 날 ② 하나라도 지나면 | ① | 일찍 독촉하지 않는다. 미정·개별 안내가 섞인 일정으로는 만들지 않는다. 날짜는 끝 날짜 기준이고 KST 오늘보다 앞이면 지난 것(-252 `ScheduleEntry`와 같은 기준) |
| 6 | 신청 구분 미선택 | ① 공고 공통 일정만 본다 ② 아무 신청 구분 일정이나 본다 | ① | -243과 같다. 다른 신청 구분의 날짜로 독촉하지 않는다 |
| 7 | 당첨자 서류 마감 재료 | ① 공고 일정 `DOC_SUBMIT`(A16·B17과 같은 값) ② -382 완료까지 기다림 | ① | -382는 아직 `해야 할 일`이다. -382도 같은 공고 일정을 원천으로 쓴다 |
| 8 | 결과 선택지 내리는 방식 | ① BE가 답 코드와 저장 방법(B4 본문 / B5 단계 / 07-1 열기 / 저장 안 함)을 함께 내린다 ② FE가 키별로 버튼을 정한다 | ① | 절차별 버튼이 BE 규칙과 어긋나지 않는다. 문장은 FE가 만든다(화면 문장 원칙). FE는 받은 대로 B4·B5를 부르면 된다 |
| 9 | 한 기록에 해당하는 건이 여럿일 때 | ① 가장 앞 단계 하나만 ② 모두 | ① | 앞 단계를 답하면 상태가 바뀌어 다음 건이 다음 진입에 나온다. 팝업이 짧아진다 |
| 10 | 절차를 모르는 기록(공급 틀 미매핑)의 신청 완료 | ① 확인 건을 만들지 않는다 ② 서류 먼저로 본다 | ① | 다음 결과가 「서류제출 대상」인지 「당첨」인지 모르는데 묻지 않는다(미확인 절차를 만들지 않음). 직접 입력 기록은 일정이 없어 원래 대상이 아니다 |
| 11 | 숨긴 건을 목록에서 | ① 뺀다(팝업·종 목록 모두) ② 종 목록에는 숨긴 건도 보인다 | ① | 기획 「숨김 설정을 따른다」. 숨겨도 07-6에서 상태는 직접 바꿀 수 있다 |

## 확인 건 표 — PRE-04를 옮긴 것

공고 현재 버전의 일정만 본다. 종료 기록, 계약 완료, 직접 입력, 취소된 공고는 확인 건이 없다.

| 상태·제출 기록 | 절차 | 지난 일정 | 키 | 선택지(답 → 저장) |
| --- | --- | --- | --- | --- |
| 신청 완료 | `STANDARD` | `DOC_TARGET_ANNOUNCE` | `SUBMITTED:DOC_TARGET_ANNOUNCE` | 대상이 됐어요 → B4 `DOCUMENT_TARGET` / 안 됐어요 → B4 `CLOSED`+`NOT_SELECTED` / 아직 확인 못함 → 저장 안 함 |
| 서류제출 대상, `REVIEW` 없음 | 모두 | `DOC_SUBMIT` | `DOCUMENT_TARGET:DOC_SUBMIT` | 제출했어요 → B5 `REVIEW` / 안 냈어요 → 07-1 / 아직 확인 못함 |
| 서류제출 대상, `REVIEW` 있음 | 모두 | `WINNER_ANNOUNCE` | `DOCUMENT_TARGET:WINNER_ANNOUNCE` | 당첨 → B4 `SELECTED` / 예비입주자 → B4 `RESERVE` / 미선정 → B4 `CLOSED`+`NOT_SELECTED` / 아직 확인 못함 |
| 신청 완료 | `STANDARD_NO_DOC_TARGET` | `WINNER_ANNOUNCE` | `SUBMITTED:WINNER_ANNOUNCE` | 당첨 / 예비입주자 / 미선정 / 아직 확인 못함 |
| 신청 완료 | `HOUSING_SEARCH` | `WINNER_ANNOUNCE` | `SUBMITTED:WINNER_ANNOUNCE` | 입주대상자로 선정됐어요 → B4 `HOUSING_SELECTED` / 미선정 / 아직 확인 못함 |
| 당첨, `REVIEW` 없음 | `STANDARD_NO_DOC_TARGET` | `DOC_SUBMIT` | `SELECTED:DOC_SUBMIT` | 제출했어요 → B5 `REVIEW` / 안 냈어요 → 07-1 / 아직 확인 못함 (결정 67) |
| 당첨 · 예비입주자(위 행이 아닐 때) | 모두 | `CONTRACT` | `SELECTED:CONTRACT`·`RESERVE:CONTRACT` | 계약했어요 → B4 `CONTRACTED` / 아직 → 저장 안 함 / 상태 변경 → 07-1 |

- 날짜가 지났다는 이유로 상태를 바꾸지 않는다. API는 묻기만 하고, 저장은 사용자가 고른 답으로 FE가 B4·B5를 부른다.
- 정정되면 현재 버전 일정으로 다시 계산하므로 연기된 옛 날짜로는 확인 건이 생기지 않는다. 키에 날짜가 없어 숨김은 그대로 남는다.
- `MOVE_IN`(입주 대기)·예비 소멸일은 다루지 않는다(기획: 자동 처리하지 않음, 대기자 모집 미지원).

## API 초안

### B18 상태 확인 건 목록

```text
GET /me/housing-applications/status-confirmations
```

```json
{
  "asOf": "2026-11-08T10:00:00+09:00",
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

- `save`: `STATUS`(B4 본문 `{status, terminationReason}`), `SUBMISSION`(B5 `stage`), `STATUS_SHEET`(07-1 열기), `NONE`(저장 안 함). 「그냥 닫기」도 저장하지 않는다.
- 정렬: 지난 일정 날짜가 이른 순, 같으면 기록 id 순. 숨긴 건(오늘 숨김·다시 보지 않기)은 뺀다. 확인 건이 없으면 `items: []`.
- 오류: 미인증 401. 회원 단위라 404는 없다.

### B19 확인 건 숨김 저장

```text
PUT /me/housing-applications/{applicationId}/status-confirmations/hidden
{ "confirmationKey": "SUBMITTED:DOC_TARGET_ANNOUNCE", "hide": "TODAY" }
```

- `hide`: `TODAY`(오늘 KST 날짜를 저장, 다음 날 다시 보임) · `PERMANENT`(이 기록의 이 키만 계속 숨김). 응답 200 `{ "success": true }`.
- 키는 위 표의 7가지 모양만 받는다. 지금 목록에 없는 키도 저장은 된다(다음 단계에서 쓸 수 있음).
- 오류: 400 `VALIDATION_FAILED`(키·`hide` 형식), 401, 404 `APPLICATION_NOT_FOUND`(없는 기록·남의 기록·숫자 아닌 id, B3과 같음).
- 필드 이름은 구현 중 바뀔 수 있다. 바뀌면 이 계획서와 명세를 같이 고친다.

## 할 일 — 파일 단위

`housingapplication` 모듈. 아직 -436 이전 전이지만 새 코드는 패키지 배치 규칙(ADR 0014~0016)을 따른다.

- `backend/src/main/java/com/oinkoink/domain/housingapplication/domain/StatusConfirmationRule.java`(새): 위 「확인 건 표」를 순수 함수로. 입력은 상태·종료 여부·절차·신청 구분·`REVIEW` 제출 여부·현재 버전 일정·오늘, 출력은 확인 건 하나(키·지난 일정·선택지) 또는 없음.
- `backend/src/main/java/com/oinkoink/domain/housingapplication/domain/StatusConfirmationKey.java`(새): `상태:일정` 키 만들기·읽기. 표에 없는 키는 거절한다.
- `backend/src/main/java/com/oinkoink/domain/housingapplication/domain/ConfirmationAnswer.java`(새): 답 코드와 저장 방법(B4 상태·종료 사유, B5 단계, 07-1, 저장 안 함).
- `backend/src/main/java/com/oinkoink/domain/housingapplication/domain/ConfirmationHide.java`(새): `TODAY`·`PERMANENT`.
- `backend/src/main/java/com/oinkoink/domain/housingapplication/application/StatusConfirmationService.java`(새): 진행 중 카드 → 공고 현재 버전·일정·절차(`ApplicationCardParts`) → 제출 기록 → 숨김 설정 → 규칙 → 정렬. 숨김 저장은 소유 확인 뒤 저장. 시각은 주입한 `Clock`.
- `backend/src/main/java/com/oinkoink/domain/housingapplication/application/ConfirmationPreferenceQueryRepository.java`(새): 회원의 숨김 중인 (기록, 키) 읽기 계약(ADR 0015).
- `backend/src/main/java/com/oinkoink/domain/housingapplication/infrastructure/JdbcConfirmationPreferenceQueryRepository.java`(새): 위 계약의 SQL.
- `backend/src/main/java/com/oinkoink/domain/housingapplication/infrastructure/ConfirmationPreferenceRepository.java`(새): 숨김 저장(기록 × 키 유일 제약으로 있으면 고치고 없으면 만듦).
- `backend/src/main/java/com/oinkoink/domain/housingapplication/application/dto/response/StatusConfirmationResponse.java`(새): B18 응답.
- `backend/src/main/java/com/oinkoink/domain/housingapplication/presentation/dto/ConfirmationHideRequest.java`(새): B19 요청. Controller가 값을 꺼내 서비스에 넘긴다(ADR 0014).
- `backend/src/main/java/com/oinkoink/domain/housingapplication/presentation/api/StatusConfirmationApi.java`·`StatusConfirmationExamples.java`(새): HTTP 계약·OpenAPI 문서.
- `backend/src/main/java/com/oinkoink/domain/housingapplication/presentation/StatusConfirmationController.java`·`StatusConfirmationExceptionHandler.java`(새): 실행과 400·404 변환.
- 새 하위 패키지마다 `package-info.java`(`@NullMarked`).
- 테스트: `StatusConfirmationRuleTest`(표의 모든 행, 미정·개별 안내, 일부만 지남, 신청 구분, 종료·계약 완료), `StatusConfirmationControllerTest`(401·400·404, 응답 모양), `StatusConfirmationIntegrationTest`(DB: 숨김 오늘·다음 날·영구, B4·B5·B6 뒤 다시 조회, 정정으로 날짜가 미뤄지면 확인 건 없음·숨김 유지, 취소 공고, 직접 입력, 남의 기록), `OpenApiDocumentationTest`(경로 수 55→57).
- 문서: `docs/api/notice-analysis-api.md`(엔드포인트 표, B18·B19 절, B4·B5 「07-5 확인 건 해소」 규칙, 홈·신청 관리 호출 구성, 변경 이력), `backend/src/main/java/com/oinkoink/domain/README.md`, 결과 문서.

## 검증 — 단계 → 확인 방법

- 규칙 단위 테스트 → 표의 각 행, 날짜만으로 상태를 바꾸지 않음, 미정·개별 안내에 날짜를 만들지 않음, 일부 일정만 지났을 때 확인 건 없음.
- DB 통합 테스트 → 오늘 숨김이 그날만, 영구 숨김이 그 키만, B4·B5 뒤 확인 건이 빠지고 후속 단계 건이 생김, B6 뒤 다시 생김, 정정으로 날짜가 미뤄지면 옛 날짜로 안 생기고 숨김 유지.
- HTTP 테스트 → 401·400·404와 응답 모양.
- 전체 검사 → `backend`에서 `.\gradlew.bat build` 1회(Docker Desktop 필요).
- 로컬 서버 → `bootTestRun` + curl로 B18·B19와 B4·B5 연동(07-5 화면 연동은 FE 몫).
- 문서 → 명세 예시·경로·링크, `git diff --check`, 가독성 검토(`readability.md`, `function-naming.md` 7절).
- 커밋·MR 직전 → `git fetch origin`, `git rebase origin/develop`. -436이 `housingapplication`을 옮기면 import·위치를 따라 고친다.

## 하지 않을 것

- B4·B5·B6 저장 흐름 변경(-186), `resolved_at` 기록.
- 정정 건 목록(-246), 확인 건과 정정 건 합치기(FE).
- 대기자 모집 「입주 대기가 됐어요」, 예비 소멸일 확인, 푸시 알림.
- 서류 카드 값(-382), 07-5·홈 화면 연동(FE).
- DB 스키마 변경, -436 모듈 이전.
- 기존 미추적 파일 5개 변경·stage.
- 승인 없는 커밋·push·MR, AI 머지, 실제 머지 전 Jira 완료 처리.

## 열린 질문

없음. 11/08 사용자 확인으로 아래처럼 정했다.

1. 「설계 선택」 11개는 추천안대로 간다.
2. 당첨 먼저 공고(`STANDARD_NO_DOC_TARGET`)의 「당첨 발표 예정일 지남」 선택지에 **예비입주자를 넣는다**. PRE-04 표는 「당첨 / 미선정 / 아직 확인 못함」이지만, 결정 76은 단지형·호별형 버튼에 예비입주자를 두고, 일정 이름도 「당첨·예비입주자 발표」이며, B4도 이 절차에서 예비입주자를 받는다.
3. Jira -313 본문의 「B14부터」를 「B18부터」로 고쳤다(11/08).
