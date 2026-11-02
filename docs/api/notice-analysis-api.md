# S0 공고 상세 · 판정·근거 API 요약 명세

- 버전: v0.3
- 기준일: 2026-10-30 (11/02 이름 변경 반영)
- 대상: 공고 상세 「내 분석」 화면(기획 4.3·4.5·4.6·4.8 부분)의 FE-BE API, 공고 첨부(NTC-07, A10), 공고 목록(NTC-01~03, A11~A13), 공고 상세 공고 정보(NTC-04, A14~A16)

## 사용 원칙

- 이 문서는 공고 상세 「내 분석」 구현에 사용하는 FE-BE API 계약의 기준이다.
- 엔드포인트·필드·코드 이름은 FE와 BE가 합의했다. 바뀌는 내용이 생기면 그때그때 공유하고, 공유된 변경은 이 파일에 반영한다.
- 화면 문구나 화면 구조를 이 문서와 똑같이 맞추라는 뜻은 아니다. 해당 화면을 실제 데이터로 구현할 수 있는지 확인하는 기준으로 쓴다.
- BE 구현·저장 구조와 맞지 않거나 더 적절한 방식이 있으면 이 문서를 고치고 변경 사항을 공유한다.
- [결정 기록](#16-결정-기록)의 "답변에서 새로 나온 것"과 본문의 `검토 필요`·`미정` 항목은 확정 전에 추측으로 구현하지 않고 담당자에게 묻는다.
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

### 11/02 용어사전·추출 코드에 맞춘 것

BE 구현 전 이름 변경이다. 용어는 [0.1](#01-용어) 참고.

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

Notion 명세서의 A11~A13 공고 목록(NTC-01~03)과 A14~A16 공고 상세(NTC-04: 요약·모집단위·일정)를 17~22장으로 옮겼다. Notion은 결정 기록 장이 없어 같은 내용이 16~21장이다. 모든 API는 로그인 필요다. 접수 상태 코드 `UPCOMING`·`OPEN`·`CLOSED`와 기준 시각 `asOf`(D-day는 FE 계산)는 A11·A14가 같이 쓴다. NTC-05·06(임대조건·보증금 전환)은 Notion에서 완성된 뒤 옮긴다.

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

## 0.1 용어

API 이름은 용어사전의 뜻을 따른다.

| API 이름 | 용어사전 | 비고 |
| --- | --- | --- |
| `assessment` | 자격 판정(Eligibility Assessment)·판정 기록(Assessment Record) | 공고 추출 결과인 「공고 분석 결과」와 다르다 |
| `track` | 신청 구분(Housing Application Category) | API에서는 짧게 `track`으로 쓴다 |
| `noticeDate` | 공고일(Notice Date) | 날짜다. 판본인 공고 버전과 다르다 |
| `linkAction` | 없음(화면 연결 동작) | 추가 질문·근거 보기로 잇는 값. 용어사전의 「다음 행동」(신청 상태별 할 일 안내)과 다르다 |

## 1. 전체 API 구조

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
| A12 | `GET` | `/notices/filter-options` | 공고 목록 필터 선택지 (NTC-02) |
| A13 | `GET` | `/notices/count` | 필터 시트의 「공고 n건 보기」 건수 (NTC-02) |
| A14 | `GET` | `/notices/{noticeId}` | 공고 상세 요약·접수 정보·취소 상태 (NTC-04) |
| A15 | `GET` | `/notices/{noticeId}/recruit-units` | 주택 탭 모집단위 목록 (NTC-04) |
| A16 | `GET` | `/notices/{noticeId}/schedule` | 일정·서류 탭 공고 일정 (NTC-04) |

### 1.1 기본 호출 흐름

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

### 1.2 핵심 원칙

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

---

## 2. A3/A4 조회 단위

**A안으로 정했다(-352).** 판정 기록은 공고당 한 행이고 모든 신청 구분의 결과가 그 안에 있다. 그래서 `assessmentId`는 기록 ID와 신청 구분 ID를 이은 문자열이다(4장 `assessmentId`). FE -325·-326이 이 경로로 연동했다.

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
- 판정 요청 본문(세대원, 신청 이력, 지정 신청 구분, 공고별 답변, 선택값, 자가 확인 답)

신청일 기준 판정(`uses_apply_date`)이면 같은 KST 날짜에만 재사용한다. 하나라도 다르면 GET은 `404 ASSESSMENT_NOT_FOUND`다. 내 신청 구분(A6)을 바꿔도 요청 본문이 바뀌므로 재판정한다.

GET이 바로 200으로 답하는 상태:

| 상태 | 조건 |
| --- | --- |
| `JUDGED` | 재사용할 수 있는 기록이 있음 |
| `NOT_EVALUATED` | 프로필이 없음 |
| `NOT_SUPPORTED` | 판정을 열지 않은 상품 |

`UPDATING`·`FAILED`는 POST가 판정 API를 불렀을 때 나온다. `UPDATING`은 판정이 오래 걸려서가 아니라 **공고 쪽이 분석·정정 반영 중**(판정 API `NOT_READY`)일 때다. 같은 공고의 이전 기록이 있으면 `freshness: PREVIOUS`로 그 결과를 함께 내린다.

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
| `freshness` | `BE` | `CURRENT` / `PREVIOUS` |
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

판정 기록이 있으면 `NO_MATCH`를 포함한 모든 신청 구분에 `assessmentId`가 있다. 기록 안에 모든 신청 구분의 결과가 들어 있기 때문이다. 엔진이 `NO_MATCH` 신청 구분의 조건을 비워 보내면 A3는 빈 `conditions[]`를 낸다. `null`은 판정 기록이 없을 때(`NOT_EVALUATED`·`NOT_SUPPORTED`, 또는 이전 기록이 없는 `UPDATING`·`FAILED`)뿐이다.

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
> 지금 추출 값 `selection_method.rejected_transfer`는 원문 문자열이라 `trackId`로 확실히 잇지 못한다. 추출 코드가 같은 공급대상의 일반공급 신청 구분 ID를 `selection_method.rejected_transfer_track_id`(`AT-…`)에 채우고(AI 304, 데이터는 337 재적재 뒤), BE가 그 ID를 `trackId`로 바꾼다(16장). 못 찾으면 `null`이고, FE는 `null`이면 전환 안내를 보이지 않는다.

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
| `404 ASSESSMENT_NOT_FOUND`를 주는 정확한 재사용 기준 | `BE` | 재사용 키 (-352, 4장 역할) |
| 동시 POST 중복 생성 방지 | `BE` | v1은 중복 기록 허용 (-352) |
| `NO_MATCH` 신청 구분을 지정했을 때 세부 판정 | `BE` | 기록이 있으면 `assessmentId`를 줌 (-352) |
| 유형 구분 조건(`type_condition`) 추출. 지금 샘플 4개는 모두 비어 있어, 채워지기 전까지는 실제 응답에서 `NO_MATCH`가 거의 나오지 않는다 | `AI(추출)` | 추출 진행 중 |
| `rejected_transfer_track_id`를 `autoTransferTrackId`로 변환 | `BE + AI` | 추출 코드가 ID를 채우고(AI 304, 데이터는 337 재적재 뒤) BE가 `trackId`로 바꿈. 그전 `null` (16장) |

---

## 5. A3 조건별 판정

### Endpoint

```text
GET /me/assessments/{assessmentId}/conditions
```

> **A안 (-352)**
>
> 선택한 신청 구분의 `assessmentId`를 사용한다(2장, 4장 `assessmentId`).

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
  "evidenceCount": 1
}
```

#### 필드 담당

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `conditionId` | `AI/DB` | 조건 식별자 |
| `scope` | `AI` | 공통 조건 / 순위 조건. 판정 응답의 순위 외 범위(`TIER`·`OTHER`)는 아직 칸이 없어 `COMMON`으로 준다(-251) |
| `itemCode` | `AI` | 조건 대상 항목 코드. 아래 목록. 판정 응답에 `topic_code`가 생기기 전(-284 이전)에 저장된 판정 기록이면 `null` |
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
| `linkAction` | `BE` | INPUT / VIEW_EVIDENCE / NONE. `NEEDS_INPUT`이면 `INPUT`(질문 id는 -309 전까지 빈 목록), 그 밖은 `VIEW_EVIDENCE`(-251) |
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

별도 칸(`topic_code`)을 두기로 했다(-352, 16장). 판정 응답 `Condition.topic_code`가 들어오기 전까지는 규칙 `natural_key`의 마지막 조각이 이 코드다.

> **`INCOME_ASSET` 결정 필요**: 지금 추출은 소득·자산·자동차를 묶은 규칙을 `INCOME`으로 낸다. `INCOME_ASSET`을 쓰려면 추출 지시를 고치거나, 명세에서 뺀다(16장).

### `causeMembers[]`

```json
[
  {
    "memberId": "member-1",
    "relation": "SPOUSE"
  }
]
```

Python 판정 응답에는 `member_id`만 온다. Java가 판정 요청 때 세대원마다 `member_id`와 `relation`을 보내므로, BE가 그 값으로 되돌려 `relation`을 붙인다(-352 확인: 지금 BE `TrackJudgmentAssembler`가 같은 표를 만든다). 요청 표에 없는 id면 `relation: "HOUSEHOLD_MEMBER"`다.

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
| `itemCode`를 rule의 별도 칸(`topic_code`)으로 둘지 (목록은 229에서 확정) | `BE + AI` | 둔다. 판정 응답 `Condition.topic_code`로 받음 (16장) |
| `comparison.field` 사실 칸 이름 | `AI·BE` | U1 확인 후 반영 |
| 기준표에 기준 종류·% 칸 추가 | `BE + AI` | 1차에 두지 않음, 원문 이름 정리만 (16장) |
| `topic_code` 칸이 생기면 판정 응답 Condition에도 실음 (판정 담당 확인) | `AI(판정)` | 칸이 생긴 뒤 |
| 세대원 `member_id` → `relation` 변환 | `BE` | 가능 (-352) |
| `checkGuide` 원문 출처 | `BE` | v1 `null`, -309에서 정함 (-352) |

---

## 6. A4 순위 · 가점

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

FE:

```text
납입 횟수를 입력하면 점수를 알 수 있어요.
```

### A4 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| 판정 엔진의 가점 계산(S15P31A303-275). 이때 항목 단위로 바뀌며 `max_points`·`missing_fields`·`reasons`·`main_reason`이 들어온다. 그전까지 A4 `points`는 늘 `null`이고, BE 옮기기도 -275에서 한다(-356) | `AI(판정)·BE` -275 |
| 가점 데이터 개발 서버 적재 (`points_item`은 229부터 채워짐) | `AI(추출)` 230 |
| `pendingHigherRanks` 생성 | `BE` — -356에서 구현 |
| 사실 칸 이름/표기 | `AI·BE / U1 확인 후 반영` |

---

## 7. A5 선정 방식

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
| `shortfallTransferTrackId` | `DB + BE` | 미달 물량 전환 대상의 `trackId`. 추출이 ID를 채우기 전까지 `null`. 방식은 4장 `autoTransferTrackId`와 같다(-352) |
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

| 확인 사항 | 담당 | 상태 |
| --- | --- | --- |
| 선정 단계 코드 목록을 고정 관리할지 (`selection_method` 추출은 230 범위) | `BE + AI` | 고정, 8개 (16장) |
| `shortfall_transfer_track_id`를 `shortfallTransferTrackId`로 연결 | `BE + AI` | 추출 코드가 ID를 채우고(AI 304, 데이터는 337 재적재 뒤) BE가 `trackId`로 바꿈. 그전 `null` (16장) |
| `stepCodes`가 원문 순서인지 | `AI(추출)` | 확인 필요 (16장) |

---

## 8. A6 내 신청 구분 지정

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

### 동시 수정 (-352)

`If-Match`/ETag를 쓰지 않는다. 본인 한 사람이 값 하나를 덮어쓰는 것이라 마지막 저장을 따른다. 저장 위치는 공고별 응답(`notice_specific_response`, 회원·공고당 한 행)의 신청 구분 칸이다. 내 신청 구분을 바꾸면 판정 요청 본문이 바뀌므로 다음 A1은 `404 ASSESSMENT_NOT_FOUND`가 되고 A2로 다시 판정한다.

---

## 9. A7 내 판정 근거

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
= assessmentId 기준

A8
= 공고 자체의 신청 구분/선정 방식 근거
= noticeId + trackId 기준
```

따라서 판정 기록이 없어 `assessmentId = null`인 신청 구분도 A8 근거는 열 수 있다.

A8은 **항상 현재 공고 버전**으로 찾는다(-352). 공고 데이터라서 사용자 판정 시점과 묶지 않는다. 이전 판정 시점의 근거는 A7이 준다. 그래서 A8의 `isPreviousNotice`는 항상 `false`다.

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
| `openAction` | `BE` | 파일 형식에 따른 열기 방식. 값은 13장 A10 참고 |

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

A10에서 `openAction`이 `PDF_VIEWER`·`DOWNLOAD`인 파일만 A9를 부른다. `EXTERNAL_LINK`는 A10의 `sourceUrl`을 바로 연다.

응답 JSON은 「기존 NTC-API-07」 정의를 확인한 뒤 정리한다(`검토 필요`, 13장 추가 확인).

Python 판정과 관계 없음.

---

## 13. A10 공고 첨부 목록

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
| `files[].kind` · `format` · `categoryLabel` · `fileName` | `DB` | A7·A8 `document`와 같다(11장 참고). 화면 이름은 FE가 `kind`로 만든다 |
| `files[].openAction` | `BE` | 열기 방식. 아래 표 |
| `files[].sourceUrl` | `DB` | 기관 원문 주소(`notice_document.source_url`, 항상 있음). `EXTERNAL_LINK`일 때 연다 |
| `files[].originalFile` | `BE` | 화면에는 한 줄로 보이는 원본 파일. `{fileId, format, openAction, sourceUrl}`. 없으면 `null` |

순서는 기관 게시글의 첨부 순서다. FE가 `kind`로 묶어 보여 준다.

### `openAction`

기획 NTC-07 결정 30(PDF 계열은 앱 내장 뷰어, 비PDF는 내려받기, 못 받은 파일은 기관 원문)을 따른다. A7·A8의 `openAction`도 같은 값을 쓴다.

| 값 | 조건 | 예 |
| --- | --- | --- |
| `PDF_VIEWER` | 파일을 받았고(`s3_key` 있음) PDF | 공고문·별표·Q&A PDF |
| `DOWNLOAD` | 파일을 받았고 PDF가 아님 | 주택목록 XLSX, 양식 HWP·HWPX·ZIP, PDF가 없는 공고문 HWP |
| `EXTERNAL_LINK` | 파일을 받지 않음(`s3_key` 없음) | 카탈로그, 받다 실패한 단지 이미지 |

열람 암호 PDF처럼 뷰어에서 열 수 없는 파일은 A9가 열 수 없음을 알리고, FE는 “앱에서 열 수 없는 파일이에요” + `sourceUrl`을 보여 준다.

### `originalFile`

한 문서가 뷰어용 파일과 원본 파일로 나뉘면 한 줄로 주고 원본을 여기에 둔다. 근거 좌표는 뷰어용 PDF 기준이므로 A7·A8의 `fileId`는 항상 뷰어용 파일을 가리킨다.

- HWP·HWPX 공고문을 PDF로 바꾼 경우: `fileId` = 바꾼 PDF, `originalFile` = 원본 HWP(`DOWNLOAD`). **변환은 다음에 구현한다.** 그전에는 `originalFile: null`이고, PDF가 없는 공고문 HWP는 그 줄 자체가 `DOWNLOAD`다
- 공고문 PDF가 있어 받지 않은 공고문 HWP(LH는 두 파일을 함께 올리는 경우가 많다): 따로 줄을 만들지 않고 PDF 줄의 `originalFile`(`EXTERNAL_LINK`)로 붙이는 방향. 어느 PDF에 붙일지는 `검토 필요`

### A10 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| 단지 이미지·카탈로그는 문서 행에 첨부 쓰임이 남지 않아 `kind: OTHER`로 다른 기타 첨부와 함께 나온다. 1차는 그대로 목록에 둔다. 구분이 필요해지면 문서 행에 첨부 쓰임을 남긴다 | `AI(수집) + BE` |
| HWP·HWPX 공고문 PDF 변환(변환 도구·바꾼 PDF 저장 위치). 다음 구현 | `AI(추출)` |
| 받지 않은 공고문 HWP를 어느 공고문 PDF의 `originalFile`로 붙일지 | `BE` (-301에서 정함) |
| A9 응답 JSON. 「기존 NTC-API-07」 정의 위치(-125 결과 문서)와 서명 URL 만료 시간 | `BE` (-301에서 정함) |
| 이전 버전 파일 목록은 정정 이력(CHG-03, -246)에서 다룬다. 이번 범위 밖 | — |

---

## 14. 주요 상태 코드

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
- 자가 확인 질문의 답 "예"는 **질문 문장이 사실이다**라는 뜻이다. 질문은 그대로 보여 주고 답도 그대로 저장한다. "외국인입니까?"에 "아니오"면 위 조건이 `MET`이 된다.
- `parts[].result`는 비교 하나의 참·거짓이라 효과를 반영하지 않는다.

### `reasonCode` (사유 코드)

`NEEDS_INPUT`·`NEEDS_REVIEW`일 때 붙는다. 대표 사유는 사용자 쪽 > 공고 원문 쪽 > 시스템 쪽 순서이고, 같은 쪽이면 먼저 붙은 것이다(Python `judgment/contract.py` `ReasonCode`·`REASON_SIDE`). 신청 구분 결과 한 줄 문구는 BE `JudgmentPhrases`가 정하고, 모르는 코드는 "공고문 또는 기관 확인이 필요해요"로 보인다.

| 코드 | 쪽 | 뜻 | BE 문구 |
| --- | --- | --- | --- |
| `FIELD_MISSING` | 사용자 | 판정에 필요한 정보 칸이 비었다 | 정보를 입력하면 확인할 수 있어요 |
| `ANSWER_MISSING` | 사용자 | 자가 확인 질문에 답하지 않았다 | 질문에 답하면 확인할 수 있어요 |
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

## 15. 주요 오류

| HTTP | code | 의미 |
| --- | --- | --- |
| `400` | `INVALID_SUBJECT` | 잘못된 근거 대상 |
| `401` | — | 인증 필요 |
| `404` | `ASSESSMENT_NOT_FOUND` | 판정할 수 있지만 현재 기준 판정 없음 |
| `404` | `NOTICE_NOT_FOUND` | 공고 없음 |
| `404` | `ASSESSMENT_RECORD_NOT_FOUND` | 없는 판정 ID / 본인 판정 아님 |
| `404` | `SUBJECT_NOT_FOUND` | 근거 대상 없음 |
| `409` | `TRACK_NOT_AVAILABLE` | 정정으로 신청 구분이 사라짐 |
| `502/504` | — | 쓰지 않는다. A2의 판정 엔진 오류·시간 초과는 200 `FAILED` + `failureReason: REQUEST_FAILED`다(-355) |
| `503` | — | 점검 |

다음은 HTTP 오류가 아니라 정상적인 판정 상태다.

```text
종합 결과: INELIGIBLE · NEEDS_INPUT
판정 처리: NOT_SUPPORTED · UPDATING · FAILED
```

---

## 16. 결정 기록

S15P31A303-352(11/02)에서 정한 BE 결정이다. 근거는 [계획서](../plan/backend/S15P31A303-352-assessment-api-decisions.md)에 있다. AI와 정한 것은 11/02 추출 담당 답변을 따랐고, 아직 정하지 않은 항목은 "답변에서 새로 나온 것"에 담당과 함께 남긴다. 그 항목은 정해지기 전에는 추측으로 구현하지 않고 담당자에게 묻는다. 결정되면 본문과 이 목록을 함께 고친다.

### API 계약

| 항목 | 결정 | 본문 |
| --- | --- | --- |
| A2 동기/비동기 | 동기. `UPDATING`은 공고 쪽 분석·정정 반영 중(판정 API `NOT_READY`)일 때만, `retryAfterSeconds` 30 | 4장 역할 |
| A1 재사용 기준 | -236 재사용 키(회원·입력 버전·공고 버전·규칙 차수·스키마·엔진 버전·판정 요청 본문). 신청일 기준 판정은 같은 KST 날짜만. 다르면 `404 ASSESSMENT_NOT_FOUND`. `NOT_EVALUATED`·`NOT_SUPPORTED`는 A1이 200으로 바로 답함 | 4장 재사용 기준 |
| 동시 POST | v1은 중복 기록 허용. A1은 최신 1건 | 4장 동시 POST |
| A3/A4 조회 단위 | A안. `assessmentId` = `"{판정 기록 ID}:{trackId}"` | 2장, 4장 `assessmentId` |
| `NO_MATCH` 신청 구분의 `assessmentId` | 판정 기록이 있으면 모든 신청 구분에 줌. `null`은 기록이 없을 때만 | 4장 `assessmentId` |
| A6 `If-Match` | 쓰지 않음. 마지막 저장을 따름 | 8장 |

### 구현·데이터 연결

| 항목 | 결정 | 본문 |
| --- | --- | --- |
| `autoTransferTrackId` | v1은 항상 `null`. 추출 값이 원문 문자열이라 `trackId`로 잇지 못함 | 4장 |
| `shortfallTransferTrackId` | v1은 항상 `null`. 이유 같음 | 7장 |
| `checkGuide` 원문 | v1은 항상 `null`. 출처는 -309에서 정함 | 5장 |
| `member_id` → `relation` | 가능. 요청 세대원 표로 되돌림, 없으면 `HOUSEHOLD_MEMBER` | 5장 `causeMembers` |
| `missing_fields` → `{field, relation}` | 가능. 앞부분이 요청 세대원 id일 때만 나눔 | 5장 `missingFields` |
| A7 조회 구조 | 유지. 판정 기록의 `evidence_clause_ids`를 기록의 공고 버전에서 찾음. 기록에 근거 id가 남는지는 -301 첫 단계에서 확인 | 9장 |
| `PREVIOUS` 판정의 A8 근거 | A8은 항상 현재 공고 버전. 판정 당시 근거는 A7 | 10장 |
| `pageLabel` | `printed_page`, 없으면 `pageIndex + 1`. 쪽이 없는 근거는 `null` | 11장 |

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
| `INCOME_ASSET` 코드 | 명세 5장에는 있지만 AI 코드·추출 결과에는 없다. 소득·자산·자동차를 묶은 규칙은 지금 지시대로 `INCOME`으로 나와 "소득"으로만 표시된다. 명세를 고칠지 추출 지시를 고칠지 정해야 한다 | FE + AI | 결정 필요 |
| 선정 단계 순서 | 묶음을 합칠 때 묶음 순서를 따라서 `stepCodes`가 원문 순서라는 보장이 없다(전북 `RANK, PRIORITY, OTHER, LOTTERY`, 원문 대조 전). FE는 이 순서대로 보여 준다 | AI(추출) | 확인 필요 |
| SH 선정 방식 누락 | 추출 코드 문제가 아니었다. 11/02 답변의 "10개 중 4개"는 선정 묶음 상한을 늘리기 전 옛 처리 기록을 재생한 표본 결과다. 최신 기록과 304 실호출에서는 10개 모두 나오고, 230 v2 적재 파일에도 10개 있다 | AI(추출) | 해결(304) |

---

## 17. A11 공고 목록

### Endpoint

```javascript
GET /notices
```

### 역할

01 공고 목록의 카드 목록·검색·필터·판정 결과 필터(NTC-01·02·03). 공고당 카드 1장(현재 버전)을 20건씩 내린다.

로그인 필요(앱 진입 자체가 로그인을 요구한다). 카드의 판정 배지는 토큰의 회원으로 판정한다.

판정 배지는 -280 다건 조회(`NoticeJudgmentService.findNoticeJudgmentSummaries`)를 쓴다. 목록은 이전 판정 결과를 보이지 않는다(-249). BE 티켓은 S15P31A303-353.

### Request — Query

필터 안의 값끼리는 OR, 필터끼리는 AND. 여러 값은 같은 이름을 반복한다(`?agency=LH&agency=SH`).

| 파라미터 | 타입 | 설명 |
| --- | --- | --- |
| `receiptStatus` | enum, 여러 개 | 접수 상태 `UPCOMING`(접수 예정) · `OPEN`(접수 중) · `CLOSED`(마감). 없으면 `UPCOMING`+`OPEN`. FE 탭은 값 하나씩 보낸다 |
| `region` | string, 여러 개 | 지역 이름. 시·도 전체는 `경기`, 시·군·구는 `경기 구리시`(공백 하나로 잇는다). -351 지역 목록 API와 같은 이름. 없으면 전국 |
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
| `corrected` | `DB` | 정정 버전이 있음(`version_no` > 1) → 「정정」. 정정 묶기(CHG·SYS-03)가 미뤄져 당분간 `false` |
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
| 스크랩·조회수·단지 이미지 | 카드에 있음 | 없음(찜은 2차) | 넣지 않음 |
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

## 18. A12 필터 선택지

### Endpoint

```javascript
GET /notices/filter-options
```

### 역할

01 전체 필터 시트의 선택지(NTC-02). 로그인 필요.

### Response

```json
{
  "agencies": ["LH", "SH", "GH"],
  "displayTypes": ["NATIONAL", "HAPPY", "PURCHASE", "JEONSE_LEASE"],
  "applicantTypes": ["YOUTH", "STUDENT", "NEWLYWED", "SINGLE_PARENT", "ELDERLY"]
}
```

- 노출 범위(접수 예정·접수 중·마감 30일) 안에 공고가 1건 이상인 값만 준다
- 순서 고정: 표시 유형은 기획 3.2 표 순서, 신청자 유형은 A11 파라미터 표 순서
- 표시 이름은 FE가 코드로 만든다
- 지역 선택지는 -351 지역 목록 API, 접수 상태·종합 결과는 고정 값이라 넣지 않는다

---

## 19. A13 건수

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

## 20. A14 공고 요약

### Endpoint

```javascript
GET /notices/{noticeId}
```

### 역할

공고 상세 상단 헤더, 하단 버튼(신청하러 가기·공식 공고 보기·공고 원문 보기), 공고 정보 탭 「공식 신청 페이지」, 공고 취소 상태·팝업(NTC-04, BE -299 6번).

상세 진입 시 한 번 부르고 모든 탭이 같이 쓴다. 로그인 필요. 항상 현재 공고 버전 기준. 판정 실패·미지원이어도 그대로 내린다(-299 13번). 접수 정보(`receipt`)·`asOf`·`canceled`·`corrected`·`totalUnits`는 A11 목록 카드와 같은 이름·모양이다.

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
| `applyUrl` | `DB` | `notice.source_url`(기관 게시글 주소). 「신청하러 가기」·「공식 신청 페이지」 |
| `noticeFileId` | `BE` | 「공고 원문 보기」로 여는 현재 버전 공고문(A10에서 `kind: NOTICE`이고 파일이 있는 첫 PDF). 없으면 `null` → `applyUrl`로 연다 |

하단 버튼 문구는 FE가 `receipt.status`·`canceled`·신청 기록 여부로 고른다.

### A14 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| `applyUrl`을 `notice.source_url`로 충분한지, 신청 전용 주소가 따로 있는지 | `BE` |

---

## 21. A15 모집단위

### Endpoint

```javascript
GET /notices/{noticeId}/recruit-units?trackId={trackId}
```

### 역할

주택 탭 단지 카드 목록, 「신청 가능한 주택 0곳」(NTC-04, BE -299 7번). `trackId`를 주면 그 신청 구분에 배정(`supply_allocation`)이 있는 모집단위만, 안 주면 전체. 로그인 필요.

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
      "areaRange": { "min": 46.0, "max": 55.0 },
      "depositRange": { "min": 21600000, "max": 32000000 },
      "monthlyRentRange": { "min": 240000, "max": 310000 },
      "rentStatus": "PRESENT",
      "rentConditional": false,
      "houseListPublic": null,
      "supportLimitMax": null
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
| `areaRange` | `DB` | 단지형·호별형. 그 모집단위 임대조건 행(NTC-05)의 전용면적 최소·최대. 없으면 `null` |
| `depositRange`·`monthlyRentRange` | `DB/BE` | 단지형·호별형. 값 상태가 `PRESENT`인 임대조건 행의 보증금·월임대료 최소·최대(원). `trackId`를 주면 그 신청 구분 행만 |
| `rentStatus` | `DB/BE` | 값 상태. 추출 코드 `PRESENT`·`NOT_APPLICABLE`·`NOT_STATED`·`INDIVIDUAL_NOTICE`·`UNVERIFIED`(NTC-05와 같음). `PRESENT` 행이 하나라도 있으면 `PRESENT`, 없으면 행들 값이 모두 같을 때 그 값, 섞이면 `UNVERIFIED` |
| `rentConditional` | `BE` | 같은 주택형에 적용 조건이 다른 행이 둘 이상이면 `true` → 「주택형·신청 조건에 따라 달라요 · 주택 상세에서 확인」 |
| `houseListPublic` | `DB` | 호별형. 주택목록 공개 여부. `false`면 「계약 시 안내」. 다른 형은 `null` |
| `supportLimitMax` | `DB` | 물색형. 전세금 지원 한도 최대(원). 다른 형은 `null` |

### A15 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| 호별형·물색형 카드 디자인(칸은 위에 열어 둠) | 디자인 |
| `unit_kind` 값 목록 | `AI(추출)` |

지도 좌표는 넣지 않는다(지도는 2차).

---

## 22. A16 공고 일정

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
      "condition": null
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
      "condition": null
    }
  ]
}
```

| 필드 | 담당 | 설명 |
| --- | --- | --- |
| `event` | `DB` | `notice_schedule.event` 코드(접수는 `APPLY`). FE가 코드로 이름을 붙이고, 모르는 코드면 `sourceLabel`. `APPLY` 외 코드는 예시 |
| `sourceLabel` | `DB` | 원문 일정 표기 |
| `trackId` | `DB` | `notice_schedule.apply_track_id`. `null`이면 공고 공통 |
| `recruitGroup` | `DB` | 모집 구분(A15와 같은 모양) |
| `dateStatus` | `DB` | `FIXED`·`TBD`·`INDIVIDUAL_NOTICE` |
| `start`·`end` | `DB` | `{date, time}`(`date_value`·`time_value`, `end_date_value`·`end_time_value`). `time`은 원문에 있을 때만, 하나짜리 날짜면 `end: null`. 확정이 아니면 `null` |
| `timeQualifier` | `DB` | 「17:00 이후」 같은 단서. `AFTER`·`BEFORE`·`null` |
| `sourceText` | `DB` | 원문 문구(「추후 공지」 등) |
| `condition` | `DB` | `payload_json`의 적용 조건(예: 「서류제출 대상자로 선정된 경우에만 제출」) |

접수 줄의 「오늘 17:00 마감」은 FE가 `asOf`로 만든다. 다른 이벤트에는 D-day를 붙이지 않는다.

### A16 추가 확인

| 확인 사항 | 담당 |
| --- | --- |
| `APPLY` 외 이벤트 코드 목록 | `AI(추출)` |
| `timeQualifier`를 구조로 줄 수 있는지, 원문 문구로만 줄지 | `AI·BE` |
| 일정 패턴 채우는 시점(-183 R3) | `AI` |
