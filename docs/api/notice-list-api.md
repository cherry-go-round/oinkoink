# 공고 목록·검색·필터와 공통 지역 계약

- 담당 티켓: [353](https://ssafy.atlassian.net/browse/S15P31A303-353)
- 후속: 351(관심 지역 저장·홈 연결), 247(홈 전체 API), FE 목록 API 연결.
- 근거: [통합 기획안 NTC-01·02·03](https://docs.google.com/document/d/1hzZ8Mlm0jgNQXGZhIRVatsbetDxXIsFbx7oJAW6mmfQ/edit).
  이 문서는 최신 353/-249의 다건 판정 실패 정책을 적용하며, 목록에서 이전 판정 기록을 재사용하지 않는다.

## 목록 조회

`GET /api/notices`

| 파라미터 | 의미·기본값 |
| --- | --- |
| `keyword` | 모든 버전 제목·지역명/별칭·단지명·주택 주소/건물명 부분 일치. 최대 200자. `%`·`_`는 문자로 검색 |
| `agencies` | LH·SH·GH·iH. 복수 값 |
| `displayTypes` | NATIONAL·PERMANENT·HAPPY·INTEGRATED·PURCHASE·JEONSE_LEASE·PUBLIC·LONG_JEONSE |
| `productKeys` | 공급유형 하위 선택지의 상품 키. 기관과 법정 유형을 포함한 -297 키 그대로 사용 |
| `regions` | 지역 코드 목록 또는 ALL. 아래 지역 계약 참고 |
| `statuses` | RECEIVING·BEFORE_RECEIPT·CLOSED·UNKNOWN |
| `applicantTypes` | YOUTH·STUDENT·JOB_SEEKER·NEWLYWED·SINGLE_PARENT·ELDERLY·GENERAL·OTHER |
| `results` | ELIGIBLE·INELIGIBLE·NEEDS_INPUT·NEEDS_REVIEW·NONE(판정 없음) |
| `includeClosed` | 기본 false. true여도 마감 후 30일이 지난 공고는 제외 |
| `page` | 기본 0. 한 페이지는 20건 고정 |

같은 축 안은 OR, 다른 축 사이는 AND다. 빈 선택은 해당 축의 조건 없음이다. 배열은 같은 파라미터를 반복하거나
쉼표로 전달할 수 있다. `X-User-Id`는 기존 개발용 판정 사용자 키를 받는 선택 헤더다.
경로 문자 없이 영문·숫자·밑줄·하이픈 1~64자만 허용한다. 없으면 개인화 판정 API를 호출하지 않는다.
기존 JWT·상세 판정 API의 인증 방식은 바꾸지 않는다.

응답은 `ApiResponse<NoticeListResponse>`다.

| data 필드 | 의미 |
| --- | --- |
| `items` | 현재 버전당 카드 한 장 |
| `page`, `size`, `totalElements`, `hasNext` | 실제 적용한 필터의 페이지 정보 |
| `unknownRegionCount` | 키워드·기관·공급유형·신청자 유형·모집 상태를 충족하되 지역이 전혀 확인되지 않은 공고 수. 지역·결과 조건 적용 전이며 전국·일부 지역 확인 공고는 제외 |
| `judgmentAvailability` | AVAILABLE·NOT_EVALUATED·FAILED·PARTIAL |
| `resultFilterEnabled` | 결과 조건을 적용할 수 있는지 |
| `judgmentMessage` | 판정 장애·프로필 미등록 안내 |
| `filterContext` | 상세에 넘길 `regions`, `applicantTypes` |

카드의 식별자는 외부 `noticeId`/`noticeVersionId`다. 아직 현재 판본이 연결되지 않은 수집 공고는
noticeVersionId가 없을 수 있다. 데이터가 없다는 이유로 공고를 삭제하거나 금액·날짜를 0으로 만들지 않는다.

- `title`: 현재 버전 제목. 맨 앞 `[정정공고]`만 제거.
- `displayType`, `productKey`, `supplyTypeName`, `supplyFrame`: 실제 공급유형 매핑과 구조.
- `regions`, `regionSummary`: 현재 차수 모집단위 지역의 합집합과 요약.
- `receipt`: 모집 상태·전체 시작/종료·현재 순위 문구. KST 기준이며 종료 시각부터 마감.
  순위 간 공백도 첫 시작~마지막 종료 안이면 접수 중이다. 수시는 `접수 중(수시)`, 일시가 없으면 `일정 미확인`.
- `dDay`: 시작 예정이면 접수 시작일까지, 그 외 종료일까지의 KST 날짜 차이. 기준일이 없으면 미제공.
- `badges`: CLOSED(맨 앞)·CANCELED·CORRECTED·FIRST_COME·NATIONWIDE·UNMAPPED·NOT_SUPPORTED·ANALYZING·UPDATING·ANALYSIS_FAILED.
- `applicantTypes`: 신청 경로 유형의 합집합. `selected`는 요청 필터 선택 여부, `matchesUser`는 사용자 유형 해당 여부다.
  같은 유형 중 하나라도 MATCH면 true, 모든 경로가 NO_MATCH면 false, 정보 부족·구버전 응답·판정 없음이면 null이다.
  INELIGIBLE이어도 식별 MATCH라면 해당 유형은 강조할 수 있다.
- `recruitmentGroups`: 현재 차수에서 공고가 명시한 모집 구분 이름.
- `amounts`: 보증금·월 임대료 최저/최고, 원문 금액 상태·시세 비율 문구·기준일 메모.
  물색형 `maximumSupport`는 KRW 지원 한도 표의 최대값이며 개인별 한도를 판정한 값이 아니다.
- `amountBasisLabel`, `noticeDate`: 공고일 기준 표시. `processingStatus`는 현재 활성 차수의 처리 상태.
- `judgment`: -280의 공고 대표 결과·n/m·경로 요약. 취소 공고는 판정을 요청하지 않는다.

정렬은 접수 중(마감 임박) → 접수 예정(시작 임박) → 마감(최신 마감) → 일정 미확인이다.
동률이면 최초 버전 공고일 최신순과 외부 공고 ID를 사용한다. 정정 공고일 때문에 위로 올라가지 않는다.

결과 필터가 있으면 전체 후보의 대표 판정을 받은 뒤 필터와 페이지를 적용한다.
판정 요청 장애는 목록 자체를 실패시키지 않는다. 결과 필터를 끄고 구조 조건만 적용한 페이지/총건수를 반환하며
`판정 결과를 불러오지 못했어요 · 다시 시도` 안내를 제공한다. 정상 공고의 배지는 유지하고 실패한 공고만 비운다.
엔진의 공고별 계산 실패는 NONE으로 취급한다. NOT_READY는 UPDATING, 미지원은 NOT_SUPPORTED다.
모두 NOT_EVALUATED면 결과 필터를 적용하지 않고 프로필 등록 안내를 반환한다.

## 필터 선택지

`GET /api/notices/filter-options`

수집된 공고가 있는 공급유형만 고정된 표시 유형 순서로 반환한다. 하위 상품은 `key`·`label`이다.
지역은 전체 사전이며 공고 0건 때문에 지역을 지우지 않는다. 기관·신청자 유형은 실제 공고에서 읽는다.
미매핑 공고는 공급유형 선택지에 추가하지 않으며 공급유형 필터가 있으면 제외한다.

## 공통 지역 계약 — 351·247 재사용

- 지역 키는 현존 법정동 코드의 앞 5자리 문자열이다. 명칭·배열 순번·DB identity를 키로 쓰지 않는다.
- 선택지 `code`, `provinceCode`, `parentCode`, `province`, `district`로 상위 지역과 이름을 제공한다.
  시·도 행은 district가 null이며, 세종처럼 코드가 000으로 끝나지 않는 시·도도 있다.
- 시 전체와 일반구는 함께 사전에 두고 일반구의 parentCode로 시 전체 선택을 해석한다.
  예: 41110 수원시 전체, 41111 수원시 장안구. 시·도 11000은 서울의 모든 시·군·구를 포함한다.
- 전국은 `regions=ALL`, 선택 없음은 빈 배열이다. ALL과 다른 지역을 함께 요청하면 400이다.
- 351의 내부 선택값은 `RegionSelection(provinceCode, districtCode)`로 표현한다.
  districtCode가 null이면 해당 시·도 전체다. 이름 기반 FE 값은 조회한 선택지 코드에 대응시킨다.
- `NoticeListService.findNoticeVersionIdsByRegions(selections)`는 홈에서 같은 지역 규칙으로 공고 버전 ID를 받는
  application 계약이다. 관심 지역 저장소 없이 직접 호출해 검증할 수 있다. 저장값을 조회하는 것은 351의 책임이다.
- 명시적 전국 공고는 모든 지역에 포함한다. 주소 없음·지역 불명은 전국이 아니며 지역 필터에서는 제외한다.
  물색형의 명시적 시·도 열거도 연결하고, 추정이 필요한 포괄 문구는 미확인으로 남긴다.
- 전남·광주 통합 지역은 현행 사전의 `12000` 전남광주통합특별시를 상위 지역으로 사용한다.
  `전라남도 목포시`·`전남 목포시`는 `12110`, `광주광역시 동구`·`광주 동구`는 `12210`으로 연결한다.
  같은 시·군·구의 새 이름과 옛 이름은 같은 코드로 검색·필터링되며 원본 주소는 변경하지 않는다.
  옛 광역명만 있는 `전남`·`광주`는 통합 지역 전체로 확대하지 않고 미확인으로 남긴다.

## 다건 판정 계약 확장

`tracks_summary[].id_status`(Python) / `tracksSummary[].idStatus`(Java)에 상세의 기존 네 식별 상태
MATCH·NO_MATCH·NEED_USER_INFO·NEED_NOTICE_CHECK를 전달한다. 이전 필드는 유지하며 이 칸이 없는 구버전도 수용한다.
지원 가능 여부와 유형 식별을 섞지 않고, 구버전 응답을 NO_MATCH로 바꾸지 않는다.

## 오류·검증 한계

- 잘못된 값/범위는 HTTP 400 공통 실패 응답이다. 업무 필터 오류 코드는 `INVALID_NOTICE_FILTER`다.
- 조회는 한 SQL에서 다중 관계를 각각 집계하므로 카드 수에 비례한 DB 요청이 없다.
  현재는 구조 조건을 만족하는 후보를 메모리에 읽고 상태 정렬을 수행한다. 대량 후보의 응답 시간·메모리는
  부하 검증되지 않았으며, 결과 필터는 판정 호출량도 늘린다.
- backend에서 현재 버전·활성 차수의 원본은 읽기만 한다. 운영 DB 갱신·FE 기기 저장·화면 연동은 이 API 호출에 포함되지 않는다.
