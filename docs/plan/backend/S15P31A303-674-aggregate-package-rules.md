# S15P31A303-674 — 업무 영역별 패키지와 애그리거트 경계

## 티켓·완료 기준

- 티켓 `S15P31A303-674`, 브랜치 `refactor/S15P31A303-674-aggregate-package-rules`, 기준 develop `34634386`.
- 사용자가 최종 설계와 문서·구현을 승인했다. 이 계획은 종전 제안을 대체한다.
- 다섯 모듈과 의존 순서를 유지하며 `com.oinkoink.domain.<module>.<area>.<layer>`를 적용한다.
- member 영역은 member/profile/session/savedplace다. 회원·약관·입력 버전은 member, 프로필·세대원·이력·카탈로그는 profile, 토큰 발급·회전·폐기는 session에 둔다.
- SavedPlaces 루트와 SavedPlace 자식, SavedPlacesRepository로 최대 5개·라벨 유일성·소유 항목 규칙을 표현하고 673의 회원 잠금을 보존한다.
- housingapplication은 applicationrecord/wishlist, 루트는 HousingApplicationRecord/NoticeHouseLikes다. CurrentHouses와 서비스, LinkedNoticeService, 일정 응답 보조 타입은 두 영역에 복제하고 빈 이름 충돌을 해결한다. 자동 저장 주택 복사, house API·FE·natural_key와 685 임대조건 fallback을 보존한다. 정당한 영역 간 저장 주택·개수 조회 계약은 유지한다.
- judgment는 assessment/noticeanswer/additionalquestion/directcheck다. AssessmentRecord만 애그리거트이며 엔진·결과·재사용은 assessment에 둔다. 665 직접 확인 동작을 보존한다.
- notification은 device/settings/delivery/deadline 기능 영역이다. PushDevice/NotificationPreferences/PushDelivery/DeadlineSnapshot 저장 구현의 Repository 접미사를 Dao로 바꾼다.
- notice는 search/detail/schedule/document/batch 기능 영역이며 공개 조회 계약을 해당 영역에서 소유한다.

## 왜 필요한가

업무 영역을 각 계층에 일관되게 표현하고 실제 일관성 경계와 기능 영역을 문서에서 구별한다.

## 할 일 — 파일 단위

- backend main·test Java와 설정의 패키지·import·FQCN·package-private 접근을 함께 갱신한다.
- 각 영역의 presentation/api,dto, application/dto/request,response,exception 및 domain, infrastructure/client(+dto),file,config 배치를 유지한다. DB 구현은 infrastructure 루트에 둔다. entity/persistence/catalog 버킷을 제거한다.
- 내부 NullMarked 패키지와 미표시 JPA·외부 DTO의 계약을 보존한다.
- Repository는 애그리거트 저장, QueryRepository는 읽기 전용, Dao는 기타 직접 SQL, Writer는 명시적 쓰기 역할로 정리한다.
- 아키텍처 테스트가 영역 다음 계층을 해석하도록 바꾸고 기존 제약을 유지한다.
- backend/AGENTS.md, 새 Accepted ADR과 목록, 애그리거트 mmd, domain 개요와 모듈 README(notice·judgment), 관련 네이밍 문서, 674 결과를 동기화한다. member·housingapplication·notification은 모듈 README가 없어 domain 개요에 적는다. 과거 기록은 보존한다.
- 저장 장소 루트가 던지는 예외 셋은 `savedplace/domain`에 두고 `SavedPlace*Exception`으로 부른다. 루트는 회원 행을 잠근 뒤 읽은 목록으로 상한을 판단한다.
- 저장 장소의 서비스·서비스 입력·응답 타입도 `SavedPlace*`로 부른다. OpenAPI 스키마 이름 넷이 바뀌는 것은 의도한 변경이며 `/v3/api-docs` 전후 비교로 확인한다.
- S15P31A303-625에서 스키마 이름을 지키려고 남긴 `MultipleApplicationNotice*`(응답·서비스·Assembler·Controller·Api)를 `MultipleApplicationGuidance*`로 바꾼다. 이 이름의 Notice는 「안내」이고 저장소의 Notice는 「공고」라서 용어사전의 Guidance를 쓴다. URL(`/multiple-application-notices`)과 JSON 필드(`multipleApplicationNotice`)는 그대로 둔다.
- 모든 업무 타입이 영역의 네 계층 중 하나에 있는지 검사하는 규칙을 `PackagePlacementRulesTest`에 더한다.
- AGENTS의 모듈 추가 기준에서 "모듈은 자기 애그리거트를 하나 이상 가진다"를 뺀다(ADR 0027).

## 검증 — 단계 → 확인 방법

- 전체 소스 배치와 참조 검사, API·Python DTO·SQL·잠금·트랜잭션 변경 비교.
- backend에서 `.\gradlew.bat build` 실행으로 Checkstyle·NullAway·전체 테스트·API·동시성 회귀 확인. 실행 환경 장애는 실제 오류로 기록한다.
- `git diff --check`와 문서 링크·애그리거트 관계 검사.

## 범위 제한

동작·URL·상태·JSON·OpenAPI·Python·DB 계약을 보존한다. 의존성·저장 기술 변경과 빈 클래스·공유 조율 계층은 범위 밖이다. staging·커밋·push·MR·merge·stash·외부 메시지는 수행 범위 밖이다.

## 열린 질문

없음. 승인된 설계에 따라 구현과 검증을 진행한다.
