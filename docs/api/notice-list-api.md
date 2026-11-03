# 공고 목록·검색·필터와 공통 지역 계약

- 담당: [S15P31A303-353](https://ssafy.atlassian.net/browse/S15P31A303-353).
- 공개 계약 원본: [A11~A13 명세](notice-analysis-api.md#a11-공고-목록). 최신 FE -327과 같은 이름·타입을 사용한다.
- 후속: FE 기기 지역 목록·관심 지역 저장, 247(A20 홈 건수 및 후속 A21·A22), 실제 FE 화면의 실데이터 검증.

## 공개 API

세 경로 모두 로그인한 회원의 Access JWT가 필요하다. 회원 ID는 토큰에서 읽는다.
`X-User-Id`는 사용하지 않으며 이 헤더로 다른 회원의 판정 프로필을 선택할 수 없다.

| 경로 | 역할 |
| --- | --- |
| `GET /api/notices` | A11 목록·검색·필터·페이지 |
| `GET /api/notices/filter-options` | A12 노출 범위 안에 공고가 있는 선택지 |
| `GET /api/notices/count` | A13 같은 필터의 전체 건수. 결과 필터가 없으면 판정 API를 호출하지 않음 |

목록과 건수의 필터 축 안은 OR, 축 사이는 AND다. 복수 값은 같은 파라미터를 반복한다.

| 파라미터 | 의미·기본값 |
| --- | --- |
| `receiptStatus` | UPCOMING·OPEN·CLOSED. 기본 UPCOMING+OPEN |
| `region` | 5자리 지역 코드 지원(예: `11110`). 기존 지역 이름 호환. 예: `서울 강남구`, `경기 구리시`, `경기`. 생략하면 전국 |
| `regionUnknown` | true면 지역이 전혀 확인되지 않은 공고만 |
| `applicantType` | YOUTH·STUDENT·JOB_SEEKER·NEWLYWED·SINGLE_PARENT·ELDERLY |
| `displayType` | NATIONAL·PERMANENT·HAPPY·INTEGRATED·PURCHASE·JEONSE_LEASE·PUBLIC·LONG_JEONSE |
| `agency` | LH·SH·GH |
| `result` | ELIGIBLE·INELIGIBLE·NEEDS_INPUT·NEEDS_REVIEW·NO_RESULT |
| `q` | 모든 버전 제목·지역명/별칭·단지명·주소/건물명 부분 일치. 최대 200자. `%`·`_`는 문자로 검색 |
| `page`, `size` | 목록 페이지. 기본 0·20, size는 1~20. 건수 응답은 페이지와 무관 |

응답은 공통 `ApiResponse`의 `data` 안에 있다. 목록의 공개 DTO는 `NoticePageResponse`이며,
기존 `NoticeListResponse`는 내부 카드 조립 자료로만 사용한다.

```json
{
  "success": true,
  "data": {
    "asOf": "2026-11-02T12:00:00+09:00",
    "page": 0,
    "size": 20,
    "hasNext": false,
    "totalCount": 0,
    "regionUnknownCount": 0,
    "resultFilter": {"available": false, "unavailableReason": "NOT_EVALUATED"},
    "items": []
  }
}
```

- `asOf`는 모집 상태 계산에 사용한 동일한 KST 시각이다. FE가 이 날짜와 `receipt`로 D-day·배지를 만든다.
- `regionUnknownCount`는 지역 선택 때문에 제외된 전체 지역 미확인 공고 수다. 지역 필터가 없으면 0이다.
- 카드의 `region`은 전국 여부·대표 지역·나머지 지역 수이며 지역 미확인이면 null이다.
- 카드의 `receipt`는 UPCOMING·OPEN·CLOSED, 원문 dateStatus·시작/종료·수시 여부·여러 접수 행을 제공한다.
  날짜만 있는 일정의 time은 null이다. 계산용 날짜 종료 경계는 다음 날 00:00이지만 응답 날짜는 원문 종료일이다.
- 취소 공고는 CLOSED다. 취소일을 따로 받지 못하면 현재 버전 공고일로 30일 노출 범위를 확인한다.
  그 날짜도 없으면 기간을 새로 만들지 않는다. 일정 미확인 공고는 UPCOMING의 맨 뒤로 정렬한다.
- 카드의 `totalUnits`는 모집 그룹 공급 호수 합을 우선한다. 없으면 같은 `allocation_group_id`를 한 번만 센
  배정 호수 합이며, 셀 수 없으면 null이다. 예비자 수는 더하지 않는다.
- `assessment`는 상태·실패 사유·대표 결과·대표 경로 순위·지원 가능/전체 호수다. JUDGED 이외에는 결과를 비운다.
  활성 차수 없이 최신 분석이 실패한 공고도 `FAILED`·`ANALYSIS_FAILED`로 구별한다.
- `applicantTypes`는 GENERAL·OTHER를 제외한 문자열 배열이다. 추가 승인한 **`applicantTypeChips`**에는
  `code`·`label`·`selected`·`matchesUser`를 따로 제공한다. 기존 FE 배열 계약과 사용자 해당 유형을 구별한다.
  같은 유형 중 하나라도 MATCH면 true, 모든 경로가 NO_MATCH면 false, 정보 부족·구버전·판정 없음이면 null이다.

결과 필터가 있으면 후보 전체 판정 → 결과 필터 → 페이지 순서를 적용한다. 그 외에는 현재 페이지만 판정한다.
목록에서 이전 판정 기록을 보이지 않는다. 일부 요청 실패는 해당 공고를 NO_RESULT로 두고 정상 결과를 유지한다.
묶음 요청 전체 실패 때만 결과 필터를 끄고 `LOAD_FAILED`를 반환한다. 프로필 없음은 `NOT_EVALUATED`다.
실패해도 목록 HTTP 200·success=true를 유지하며 실패를 지원 불가로 바꾸지 않는다.

A12는 `agencies`·`displayTypes`·`applicantTypes`만 반환한다. 접수 예정·접수 중·마감 30일 안에 공고가 있는 값만
제공하고 표시 유형·신청자 유형은 명세 순서를 따른다. A13은 `{"totalCount":24}` 형태다.

## 공통 지역 계약 — 351·247 재사용

- 내부 키는 현존 법정동 앞 5자리 문자열이다. `code`·`provinceCode`·`parentCode`·`province`·`district`를 제공한다.
  시·도 행의 district는 null이다. 세종처럼 000으로 끝나지 않는 시·도도 있다.
- 시 전체와 일반구는 함께 두고 parentCode로 포함 관계를 해석한다. 예: 41110 수원시, 41111 장안구.
- 내부 `RegionSelection(provinceCode, districtCode)`의 districtCode가 null이면 시·도 전체다.
  `NoticeListService.findNoticeVersionIdsByRegions`는 저장소를 직접 읽지 않고 후속 홈에서 재사용한다.
- 공개 지역 이름은 공통 사전의 정식명·별칭으로 코드에 대응한다. 정식 시·도 전체 선택을 우선한다.
- 전남·광주 통합 상위 지역은 `12000` 전남광주통합특별시다. 목포의 새·옛 이름은 `12110`,
  광주 동구의 새·옛 이름은 `12210`으로 연결한다. 목록 필터 `광주`는 옛 광주 5개 구만 선택하며
  `전남`도 옛 전남 시·군·구만 선택한다. 통합 시·도 전체로 범위를 확대하지 않는다.
- 적재 원문에 옛 광역명만 있으면 여전히 UNKNOWN으로 남긴다. 필터 선택의 명시적인 범위 변환과 원문 추정을 섞지 않는다.
- 명시적 전국 공고는 모든 지역에 포함한다. 미확인은 전국이 아니며 지역 필터에서 제외한다.
  지역 쓰기는 마이그레이션과 AI 적재 트랜잭션이 담당하고 목록 조회는 읽기만 한다.

## 다건 판정 계약과 검증 한계

Python `tracks_summary[].id_status` / Java `tracksSummary[].idStatus`는 상세의
MATCH·NO_MATCH·NEED_USER_INFO·NEED_NOTICE_CHECK를 전달한다. 선택 필드라 이전 응답도 수용한다.
회원·프로필 조회는 상세 판정과 같은 임시 DevProfileStore를 재사용하며 실제 프로필 저장소 교체는 별도다.

- 모르는 코드·지역·범위는 HTTP 400 공통 오류다. 업무 필터 오류 코드는 `INVALID_NOTICE_FILTER`다.
- 목록 집계 SQL은 카드 수에 비례해 늘지 않는다. 현재 구조 조건 후보를 메모리에 읽으므로 대량 후보의
  응답 시간·메모리·결과 필터 판정량은 별도 부하 검증이 필요하다.
- 운영 DB 수정·배포와 실제 FE 화면 확인은 backend HTTP 검증에 포함되지 않는다.
