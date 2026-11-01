# S0 공고 상세 · 판정·근거 API 요약 명세

- 버전: v0.3
- 기준일: 2026-10-30
- 대상: 공고 상세 「내 분석」 화면(기획 4.3·4.5·4.6·4.8 부분)의 FE-BE API

## 사용 원칙

- 이 문서는 공고 상세 「내 분석」 구현에 사용하는 FE-BE API 계약의 기준이다.
- 엔드포인트·필드·코드 이름은 FE와 BE가 합의했다. 바뀌는 내용이 생기면 그때그때 공유하고, 공유된 변경은 이 파일에 반영한다.
- 화면 문구나 화면 구조를 이 문서와 똑같이 맞추라는 뜻은 아니다. 해당 화면을 실제 데이터로 구현할 수 있는지 확인하는 기준으로 쓴다.
- BE 구현·저장 구조와 맞지 않거나 더 적절한 방식이 있으면 이 문서를 고치고 변경 사항을 공유한다.
- [열린 결정](#15-열린-결정)에 있는 항목과 본문의 `검토 필요`·`미정` 항목은 확정 전에 추측으로 구현하지 않고 담당자에게 묻는다.
- 이 문서는 목표 계약이다. 현재 백엔드 구현(예: `GET /api/notices/{noticeVersionId}/judgment`)과 경로·응답 모양이 다를 수 있다.

이 버전은 **화면 문장은 FE가 생성한다**는 결정과 추출·판정 담당 답변(10/30)을 반영했다.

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

---

## 0. 담당 표기

| 표기 | 의미 |
| --- | --- |
| `DB` | 이미 저장된 공고·사용자·판정·근거 데이터를 BE가 조회 |
| `AI` | Python 판정/추출 결과가 원천 |
| `BE` | 조회, 판정 호출, 저장, 권한 확인, ID 변환, 여러 데이터 조합 |
| `AI·BE` | Python이 재료를 주고 Java가 화면 API 모양으로 옮기거나 보강 |
| `FE` | 코드·값을 화면 표기로 바꾸고 문장을 생성 |
| `검토 필요` | 담당자 검토 또는 관련 데이터 확인이 필요한 항목 |

## 1. 전체 API 구조

| ID | Method | Endpoint | 역할 |
| --- | --- | --- | --- |
| A1 | `GET` | `/me/notices/{noticeId}/analysis` | 기존 판정 조회 |
| A2 | `POST` | `/me/notices/{noticeId}/analysis` | 판정 실행 및 저장 |
| A3 | `GET` | `/me/evaluations/{evaluationId}/conditions` | 선택 경로의 조건별 판정 조회 |
| A4 | `GET` | `/me/evaluations/{evaluationId}/ranking` | 선택 경로의 순위·가점 조회 |
| A5 | `GET` | `/notices/{noticeId}/selection-methods` | 공고의 선정 방식 조회 |
| A6 | `PUT` | `/me/notices/{noticeId}/my-track` | 내 신청 경로 지정 |
| A7 | `GET` | `/me/evaluations/{evaluationId}/evidences` | 내 판정에 사용된 근거 조회 |
| A8 | `GET` | `/notices/{noticeId}/evidences` | 공고 자체의 경로·선정 방식 근거 조회 |
| A9 | `GET` | `/files/{fileId}/access` | 원문 파일 접근 정보 조회 |

### 1.1 기본 호출 흐름

```text
공고 상세 진입
   │
   ├─ A1 GET analysis
   │      │
   │      ├─ 200 → 기존 판정 사용
   │      │
   │      └─ 404 JUDGMENT_NOT_FOUND
   │                  ↓
   │             A2 POST analysis
   │                  ↓
   │        tracks[].evaluationId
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
A7 evaluation evidences

신청 경로 / 선정 방식 근거
        ↓
A8 notice evidences

원문 열기
        ↓
A9 files/access
```

### 1.2 핵심 원칙

```text
판정 계산 = 공고당 한 번
```

A2에서 공고의 모든 신청 경로를 한 번에 판정한다.

```text
컴포넌트 조회 = evaluationId 기준
```

A3/A4/A7은 판정을 다시 실행하지 않고 **저장된 판정 기록을 읽는다.**

```text
A5/A8 = 공고 데이터
```

선정 방식과 신청 경로/선정 방식 근거는 사용자 판정과 무관하다.

---

## 2. BE 검토: A3/A4 조회 단위

현재 문서는 아래 **A안**으로 작성되어 있다.

### A안 — 현재 문서

```text
A1
 ↓
경로별 evaluationId

사용자가 청년 경로 선택
 ↓
GET /me/evaluations/{청년 evaluationId}/conditions
GET /me/evaluations/{청년 evaluationId}/ranking
```

즉 **유형 하나를 선택할 때 그 유형의 판정을 읽는다.**

### B안 — 논의 가능

```text
공고 하나
 ↓
모든 유형의 conditions / ranking을 한 번에 조회
```

현재 A안으로 작성했으며, BE 검토 과정에서 더 적절한 구조가 있으면 문서에 반영한다.

> **BE 검토 필요**
>
> - 현재처럼 `evaluationId`별 컴포넌트 조회가 저장 구조/티켓 분담에 적합한지
> - 공고 단위로 모든 유형을 한 번에 읽는 편이 더 적합한지
>
> 이 문서의 나머지 API 설명은 **현재 초안인 A안 기준**이다.

---

## 3. 공통: 화면 문장을 만들기 위한 비교 재료

A1 `blockingConditions[]`와 A3 `conditions[]`에서 사용하는 공통 구조다.

### 3.1 `comparison`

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

### 3.2 `threshold.op`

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
<=      → 이하
>=      → 이상
between → min~max
in      → 값 중 하나
```

`in` 조건은 `{op: "in", value: [...]}`로 온다(판정 담당 확인 10/30).

### 3.3 `threshold.unit`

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

### 3.4 `threshold.ref`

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

### 3.5 여러 비교를 묶은 규칙 — `parts[]`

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

## 4. A1 · A2 판정 조회 / 실행

### Endpoint

```text
GET  /me/notices/{noticeId}/analysis
POST /me/notices/{noticeId}/analysis
```

### 역할

- **GET**: 현재 사용자 입력·공고 버전·규칙 기준으로 **재사용 가능한 기존 판정**을 찾는다.
- **POST**: 판정이 없다면 BE가 저장된 입력을 모아 Python 판정을 실행하고 결과를 저장한다.

### Request

Path:

| 필드 | 타입 | 담당 | 설명 |
| --- | --- | --- | --- |
| `noticeId` | string | `FE → BE` | 공고 ID |

Body 없음.

> `BE`
>
> 판정에 필요한 사용자 프로필, 공고별 답변, 신청 이력, 지정 경로 등은 서버에서 조회해 판정 입력으로 만든다.

### Response

```json
{
  "judgmentState": "READY",
  "freshness": "CURRENT",
  "retryAfterSeconds": null,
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
| `judgmentState` | `BE` | 판정 기록/처리 상태를 API 상태로 반환 |
| `freshness` | `BE` | `CURRENT` / `PREVIOUS` |
| `retryAfterSeconds` | `BE` | `UPDATING`일 때 재조회 간격 |
| `defaultTrack` | `BE` | 처음 화면에 보여 줄 경로 |
| `tracks[]` | `DB + AI + BE` | 공고 경로 + 판정 요약 조합 |

#### `defaultTrack`

```json
{
  "trackId": "track-youth",
  "source": "MY_TRACK"
}
```

| `source` | 조건 |
| --- | --- |
| `MY_TRACK` | 사용자가 경로를 지정함 |
| `FIRST_MATCH` | 지정 경로 없음 + 해당 가능한 경로 있음 |
| `ALL` | 해당 가능한 경로가 없거나 판정 전 |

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
  "evaluationId": "eval-youth-example",
  "trackResult": {}
}
```

| 필드 | 담당 | 주석 |
| --- | --- | --- |
| `trackId` | `DB` | 공고의 신청 경로 ID |
| `applicantType` | `DB` | 신청자 유형 |
| `supplyClass` | `DB` | 일반/우선 등 공급구분 |
| `idStatus` | `AI` | 경로 해당 여부 |
| `result` | `AI` | 경로 종합 판정 |
| `rank` | `AI` | 순위 요약 |
| `allocation` | `DB + BE` | 공급 배정 데이터 |
| `eligibleUnitCount` | `AI/BE` | 판정 결과와 공급 단위를 이용한 집계 |
| `totalUnitCount` | `DB/BE` | 전체 신청 단위 수 |
| `isMyTrack` | `DB + BE` | 사용자 지정 경로와 비교 |
| `evaluationId` | `DB` | 저장된 경로 판정 기록 ID |
| `trackResult` | 혼합 | 아래 참고 |

### `tracks[].trackResult`

```json
{
  "applyUnit": "HOUSE",
  "autoTransferTrackId": null,
  "blockingConditions": [],
  "nextAction": null
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `applyUnit` | `DB` | 신청 단위 코드 |
| `autoTransferTrackId` | `DB + BE` | `rejected_transfer` 값을 실제 `trackId`로 변환 |
| `blockingConditions` | `AI + BE` | `NO_MATCH`를 만든 조건. 판정 응답 `identification`에 경로 원문 표시와 비교 재료가 실린다 |
| `nextAction` | `BE` | 추가 질문 시트 연결 |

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

FE는 현재 경로와 전환 경로의 `supplyClass` 등을 이용해 문장을 만든다.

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

| 확인 사항 | 담당 |
| --- | --- |
| POST 동기/비동기 | `BE` |
| `404 JUDGMENT_NOT_FOUND`를 주는 정확한 재사용 기준 | `BE` |
| 동시 POST 중복 생성 방지 | `BE` |
| 판정 기록 없는 `NO_MATCH` 경로를 지정했을 때 세부 판정 필요 여부 | `BE` |
| 유형 구분 조건(`type_condition`) 추출. 지금 샘플 4개는 모두 비어 있어, 채워지기 전까지는 실제 응답에서 `NO_MATCH`가 거의 나오지 않는다 | `AI(추출)` |
| `rejected_transfer`를 `autoTransferTrackId`로 변환 가능 여부 | `BE` |

---

## 5. A3 조건별 판정

### Endpoint

```text
GET /me/evaluations/{evaluationId}/conditions
```

> **현재 A안 기준**
>
> 선택한 경로의 `evaluationId`를 사용한다.
>
> 공고의 모든 유형 조건을 한 번에 반환하는 B안은 별도 논의 대상이다.

### 역할

저장된 판정 기록에서 지원 자격 영역을 읽는다. Python 재호출 없음.

### Response

```json
{
  "evaluationId": "eval-youth-example",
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
| `noticeDate` | `DB` | 판정에 사용한 공고 버전 |
| `correctionApplied` | `DB/BE` | 정정 반영 여부 |
| `baseDates` | `AI/판정 기록` | 판정에 실제 사용한 기준일 |
| `todayApplyBasis` | `판정 기록/BE` | 오늘 신청 기준 여부 |
| `profileUpdatedAt` | `DB` | 프로필 마지막 수정 |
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
  "nextAction": {
    "type": "VIEW_EVIDENCE",
    "questionIds": []
  },
  "checkGuide": null,
  "evidenceCount": 1
}
```

#### 필드 담당

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `conditionId` | `AI/DB` | 조건 식별자 |
| `scope` | `AI` | 공통 조건 / 순위 조건 |
| `itemCode` | `AI` | 조건 대상 항목 코드. 아래 목록 |
| `subjectLabel` | `추출 DB` | 규칙의 원문 대상(예: "2순위 신청자"). `itemCode`가 `OTHER_…`면 "기타" + 이 값으로 표시 |
| `sourceLabel` | `추출 DB` | 원문 조건 표기 그대로 |
| `target` | `AI` | 본인/세대/부모 등 |
| `result` | `AI` | 실제 조건 판정. 규칙 효과를 반영한 **요건 통과 여부**다(아래 "조건 `result`") |
| `reasonCode` | `AI` | FE가 사유 문구 틀을 선택하는 코드 |
| `comparison` | `AI·BE` | FE가 기준/내 값/사유를 만드는 비교 재료 |
| `parts` | `AI·BE` | 복합 규칙의 개별 비교 |
| `causeMembers` | `AI·BE` | 판정 결과의 원인이 된 세대원 |
| `missingFields` | `AI·BE` | 빠진 사용자 정보 |
| `tags` | `AI` | 판정 특성 코드 |
| `nextAction` | `BE` | INPUT / VIEW_EVIDENCE / NONE |
| `checkGuide` | `DB + BE` | 저장된 질문 도움말 원문 |
| `evidenceCount` | `DB/BE` | 연결된 근거 수 |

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
| `OTHER_…` | "기타" + `subjectLabel` |

별도 칸(`topic_code`)이 생기기 전까지는 규칙 `natural_key`의 마지막 조각이 이 코드다.

### `causeMembers[]`

```json
[
  {
    "memberId": "member-1",
    "relation": "SPOUSE"
  }
]
```

Python 판정 응답에는 `member_id`만 온다. Java가 판정 요청 때 세대원마다 `member_id`와 `relation`을 보내므로, BE가 그 값으로 되돌려 `relation`을 붙이는 방향이다.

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

> `BE 미정`
>
> 질문 도움말 원문을 어느 데이터에서 읽을지 결정 필요.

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

| 확인 사항 | 담당 |
| --- | --- |
| A안(유형별) / B안(공고 전체) 조회 단위 | `BE + FE` |
| `itemCode`를 rule의 별도 칸(`topic_code`)으로 둘지 (목록은 229에서 확정) | `BE + AI` |
| `comparison.field` 사실 칸 이름 | `AI·BE / U1 확인 후 반영` |
| 기준표에 기준 종류·% 칸 추가 | `BE + AI` |
| `topic_code` 칸이 생기면 판정 응답 Condition에도 실음 (판정 담당 확인) | `AI(판정)` |
| 세대원 `member_id` → `relation` 변환 | `BE` |
| `checkGuide` 원문 출처 | `BE` |

---

## 6. A4 순위 · 가점

### Endpoint

```text
GET /me/evaluations/{evaluationId}/ranking
```

### 역할

저장된 판정에서 예상 순위와 가점 결과를 읽는다. Python 재호출 없음.

### Response

```json
{
  "evaluationId": "eval-youth-example",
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
| `pendingHigherRanks` | `AI·BE` | 정보 부족으로 아직 확인 못 한 더 높은 순위. BE가 판정 응답 `scope_units`와 `fields_to_ask`(purpose `RANK`)로 만든다 |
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
  "nextAction": {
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
| `nextAction` | `BE` | 입력 또는 근거 보기 |
| `evidenceCount` | `DB/BE` | 근거 수 |

FE:

```text
납입 횟수를 입력하면 점수를 알 수 있어요.
```

### A4 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| 판정 엔진의 가점 계산(S15P31A303-275). 이때 항목 단위로 바뀌며 `max_points`·`missing_fields`·`reasons`·`main_reason`이 들어온다 | `AI(판정)` 일정 확인 중 |
| 가점 데이터 개발 서버 적재 (`points_item`은 229부터 채워짐) | `AI(추출)` 230 |
| `pendingHigherRanks` 생성 (`scope_units`와 `fields_to_ask`로 만들 수 있음) | `BE` |
| 사실 칸 이름/표기 | `AI·BE / U1 확인 후 반영` |

---

## 7. A5 선정 방식

### Endpoint

```text
GET /notices/{noticeId}/selection-methods
```

### 역할

사용자와 무관한 공고 자체의 선정 방식. 로그인 불필요.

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
| `trackId` | `DB` | A1의 신청 경로와 동일 |
| `stepCodes` | `추출 DB / AI` | 선정 단계 코드 순서. 목록에 없는 단계는 `OTHER` → FE는 "기타 단계"로 표시 |
| `rankLevels[].rank` | `추출 DB` | 순위 |
| `rankLevels[].labels` | `추출 DB` | 그 순위를 주는 규칙(`ASSIGN_RANK`)의 원문 표기. 한 순위에 규칙이 여럿일 수 있어 순위별로 묶는다(예: 제주 1순위 = 수급자 + 차상위) |
| `tieBreakerSourceText` | `추출 DB` | 동점 처리 원문 그대로 |
| `priorityRatio` | `추출 DB` | 우선공급 비율 |
| `shortfallTransferTrackId` | `DB + BE` | 미달 물량 전환 대상을 실제 `trackId`로 연결 |
| `waitlistValidity.value` | `추출 DB` | 유효기간 값 |
| `waitlistValidity.unit` | `추출 DB` | `DAYS` / `WEEKS` / `MONTHS` / `YEARS` |
| `waitlistValidity.startEvent` | `추출 DB` | 기간 시작 시점. 일정 이벤트 코드와 같다(예: `WINNER_ANNOUNCE` 당첨·예비입주자 발표) |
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

| 확인 사항 | 담당 |
| --- | --- |
| 선정 단계 코드 목록을 고정 관리할지 (추출 담당 검토 중, `selection_method` 추출은 230 범위) | `BE + AI` |
| 미달 물량 전환 대상을 `trackId`로 연결 | `BE` |

---

## 8. A6 내 신청 경로 지정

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
| 요청 경로가 공고에 존재하는지 확인 | `BE/DB` |
| 사용자 선택 저장 | `BE/DB` |
| `isMyTrack` 반환 | `BE` |
| `NO_MATCH` 경로 선택 전 경고 | `FE` |

Python 호출 없음.

### 미정

```text
If-Match / ETag를 사용할지
```

담당: `BE`

---

## 9. A7 내 판정 근거

### Endpoint

```text
GET /me/evaluations/{evaluationId}/evidences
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
evaluationId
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

---

## 10. A8 공고 근거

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

A7과 차이:

```text
A7
= 사용자 판정에서 실제 사용한 근거
= evaluationId 기준

A8
= 공고 자체의 신청 경로/선정 방식 근거
= noticeId + trackId 기준
```

따라서 `NO_MATCH`처럼 `evaluationId = null`인 경로도 A8 근거는 열 수 있다.

---

## 11. A7 / A8 공통 Response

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
    "label": "공고문",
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
| `noticeDate` | `DB` | 근거가 속한 공고 버전 |
| `isPreviousNotice` | `BE` | 최신 버전 여부 비교 |
| `evidenceId` | `DB` | 근거 ID |
| `role` | `DB` | BODY / ANNEX / FOOTNOTE |
| `document` | `DB + BE` | 파일 메타데이터 |
| `pageLabel` | `DB + BE` | 인쇄 쪽 번호(`printed_page`). 없으면 `pageIndex + 1`. 2-up PDF는 "22-23"처럼 문자열일 수 있다 |
| `sectionLabel` | `DB + BE` | 원문 섹션 |
| `quote` | `DB` | 원문 인용 그대로 |
| `location` | `DB/추출` | 뷰어 위치 |
| `openAction` | `BE` | 파일 형식에 따른 열기 방식 |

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

---

## 12. A9 파일 열기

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

Python 판정과 관계 없음.

---

## 13. 주요 상태 코드

### `judgmentState`

| 값 | 의미 |
| --- | --- |
| `READY` | 현재 기준 판정 완료 |
| `UPDATING` | 분석 또는 정정 반영 중 |
| `FAILED` | 판정 실패 |
| `UNSUPPORTED` | 판정 미지원 |
| `NOT_EVALUATED` | 프로필이 없어 판정 전 |

### `idStatus`

| 값 | 의미 |
| --- | --- |
| `MATCH` | 해당 경로 |
| `NO_MATCH` | 해당 경로 아님 |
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
- 자가 확인 질문의 답 "예"는 **질문 문장이 사실이다**라는 뜻이다. 질문은 그대로 보여 주고 답도 그대로 저장한다. "외국인입니까?"에 "아니오"면 위 조건이 `MET`이 된다.
- `parts[].result`는 비교 하나의 참·거짓이라 효과를 반영하지 않는다.

### `reasonCode` (사유 코드)

`NEEDS_INPUT`·`NEEDS_REVIEW`일 때 붙는다. 대표 사유는 사용자 쪽 > 공고 원문 쪽 > 시스템 쪽 순서이고, 같은 쪽이면 먼저 붙은 것이다(Python `judgment/contract.py` `ReasonCode`·`REASON_SIDE`). 경로 결과 한 줄 문구는 BE `JudgmentPhrases`가 정하고, 모르는 코드는 "공고문 또는 기관 확인이 필요해요"로 보인다.

| 코드 | 쪽 | 뜻 | BE 문구 |
| --- | --- | --- | --- |
| `FIELD_MISSING` | 사용자 | 판정에 필요한 정보 칸이 비었다 | 정보를 입력하면 확인할 수 있어요 |
| `ANSWER_MISSING` | 사용자 | 자가 확인 질문에 답하지 않았다 | 질문에 답하면 확인할 수 있어요 |
| `HISTORY_NOT_SET` | 사용자 | 신청 이력을 고르지 않았다 | 신청 이력이 있는지 알려 주세요 |
| `USER_UNKNOWN` | 사용자 | 사용자가 "모름"으로 답했다 | 확인 후 입력해 주세요 |
| `CLAUSE_CONFLICT` | 공고 원문 | 조항끼리 서로 다른 기준을 말한다 | 공고문에 서로 다른 기준이 있어요 |
| `CLAUSE_UNCERTAIN` | 공고 원문 | 기준은 찾았지만 원문 해석이 확실하지 않다(확정도 확인 필요 규칙이 충족돼도 확인 필요로 덮음, 판정 180) | 공고문 해석이 확실하지 않아 원문 확인이 필요해요 |
| `REF_UNRESOLVED` | 공고 원문 | 별표·Q&A 등 참조를 풀지 못했다 | 공고문의 별표·Q&A를 직접 확인해 주세요 |
| `NO_EVIDENCE` | 공고 원문 | 근거가 확인되지 않는다(검증된 규칙이 없는 경로, 숫자·근거가 원문에 없는 검증 실패 규칙) | 공고문에서 이 기준을 찾지 못했어요 |
| `BASE_DATE_UNKNOWN` | 공고 원문 | 기준일이 확실하지 않다 | 공고문에 기준일이 나와 있지 않아요 |
| `SCHEMA_INVALID` | 시스템 | 규칙 형식이 맞지 않는다 | 이 조건은 자동으로 확인하지 못했어요 |
| `UNSUPPORTED` | 시스템 | 엔진이 다루지 못하는 조건이다 | 이 조건은 자동으로 확인하지 못했어요 |
| `EXTERNAL_DEPENDENCY` | 시스템 | 외부 심사로만 확인된다 | LH 심사 단계에서 확인되는 조건이에요 |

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

## 14. 주요 오류

| HTTP | code | 의미 |
| --- | --- | --- |
| `400` | `INVALID_SUBJECT` | 잘못된 근거 대상 |
| `401` | — | 인증 필요 |
| `404` | `JUDGMENT_NOT_FOUND` | 판정할 수 있지만 현재 기준 판정 없음 |
| `404` | `NOTICE_NOT_FOUND` | 공고 없음 |
| `404` | `EVALUATION_NOT_FOUND` | 없는 판정 ID / 본인 판정 아님 |
| `404` | `SUBJECT_NOT_FOUND` | 근거 대상 없음 |
| `409` | `TRACK_NOT_AVAILABLE` | 정정으로 경로가 사라짐 |
| `502/504` | — | 판정 엔진 오류/시간 초과 |
| `503` | — | 점검 |

다음은 HTTP 오류가 아니라 정상적인 판정 상태다.

```text
INELIGIBLE
NEEDS_INPUT
UNSUPPORTED
UPDATING
```

---

## 15. 열린 결정

백엔드 담당자의 확인·결정이 필요한 항목이다. 결정되기 전에는 추측으로 구현하지 않고 담당자에게 묻는다. 결정되면 본문과 이 목록을 함께 고친다.

### API 계약 검토가 필요한 부분

- `POST /analysis`를 동기로 처리할지, 오래 걸릴 경우 `UPDATING` 상태로 비동기 처리할지
- `GET /analysis`에서 기존 판정을 어느 기준까지 재사용할지 → 어떤 변경이 생기면 `JUDGMENT_NOT_FOUND`로 보고 재판정할지
- 동일한 기준으로 POST가 동시에 들어왔을 때 중복 판정을 어떻게 처리할지
- A3/A4를 현재처럼 선택한 경로의 `evaluationId` 기준으로 조회할지, 공고의 모든 경로를 한 번에 조회할지
- 사용자가 `NO_MATCH` 경로를 내 신청 경로로 지정한 경우에도 해당 경로의 `evaluationId`/세부 판정을 둘지
- `PUT /my-track`에 `If-Match` 같은 동시 수정 처리가 필요한지

### 구현·데이터 연결 확인이 필요한 부분

- `rejected_transfer` 정보를 실제 `autoTransferTrackId`로 연결해서 내려줄 수 있는지
- 선정 방식의 미달 물량 전환 대상도 `shortfallTransferTrackId`로 연결해서 내려줄 수 있는지
- `checkGuide` 원문을 현재 BE 구조에서 어떤 데이터로부터 내려줄지
- 판정 요청 때 보낸 세대원 `relation`으로 응답의 `member_id`를 되돌려 `relation`까지 내려줄 수 있는지
- 판정 응답의 `missing_fields`(`M1.monthly_income` 형식)를 `{field, relation}`으로 나눠 내려줄 수 있는지
- A7에서 `evaluationId + subjectType + subjectId` 기준으로 실제 판정에 사용된 근거를 조회하는 구조가 괜찮은지
- `freshness: PREVIOUS`인 판정의 A8 경로/선정 방식 근거를 당시 공고 버전 기준으로 조회해야 할 경우 현재 API 구조로 가능한지
- 일반 PDF 페이지의 `pageLabel`을 어떤 기준으로 내려줄지

### 재현과 함께 정할 부분

10/30 추출 담당 답변. DB 칸이 늘어나는 일이라 BE·AI 논의가 필요하다.

- 대상 항목 코드를 rule의 별도 칸(`topic_code`)으로 둘지. 정해지기 전까지는 `natural_key` 마지막 조각을 쓴다
- 소득·자산 기준표(`lookup_table`)에 기준 종류·% 칸을 추가할지. 정해지기 전까지는 기준표 원문 이름을 쓴다
- 선정 단계 코드(`selection_method.steps`)를 고정 목록으로 관리할지. 목록에 없는 단계는 `OTHER`로 둔다
