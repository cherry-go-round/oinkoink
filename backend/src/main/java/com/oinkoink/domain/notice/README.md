# notice

공고·현재 버전·활성 차수의 읽기 전용 목록과 공통 지역 필터를 제공한다(-353).
상세·임대조건 전체 API(-299)와 홈 전체 API(-247)는 별도 작업이다.

| 위치 | 책임 |
| --- | --- |
| `presentation` | A11 목록·A12 선택지·A13 건수의 HTTP 계약, JWT 회원 식별, 입력 검증과 공통 응답 |
| `application` | 목록 조립, -280 다건 판정 연결, 필터·페이지 순서, 홈에서 재사용할 지역 필터 계약 |
| `domain` | 지역 선택·모집 상태·순위별 접수 기간 계산 |
| `infrastructure` | 다중 관계별 집계 SQL과 목록 전용 조회 DTO. 원본·파생 데이터 모두 조회만 수행 |

- API·지역 계약: [notice-list-api.md](../../../../../../../../docs/api/notice-list-api.md)
- 지역 저장·적재 결정: [ADR 0006](../../../../../../../docs/adr/0006-region-reference-and-link-storage.md)
- 지역 초기 데이터·권한: [migration README](../../../../../resources/db/migration/README.md)

`NoticeListService.findNoticeVersionIdsByRegions`는 관심 지역 저장소를 직접 읽지 않는다.
351이 저장한 선택값을 전달하고 247이 응답을 조립하도록 경계를 유지한다.
지역 쓰기는 Flyway와 AI 적재 트랜잭션이 담당한다.

결과 필터는 후보 전체에 판정을 적용한 다음 페이지를 만든다. 그 외 요청은 표시할 페이지의 공고만 다건 판정한다.
공개 `NoticePageResponse`와 내부 `NoticeListResponse`의 구조 변환은 `NoticePageAssembler`가 담당한다.
`applicantTypes` 배열과 추가 `applicantTypeChips`를 구별하며 원문에 없는 접수 시각을 만들지 않는다.
현재 후보 집계·정렬은 메모리를 사용하므로 N+1 방지가 대량 데이터 성능 보장을 뜻하지는 않는다.
