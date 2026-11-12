# ADR 0030: 애그리거트 핵심을 함께 두고 계층 안의 주변 기능을 묶는다

- 상태: Accepted
- 날짜: 2026-11-12
- 관련 티켓: [S15P31A303-734](https://ssafy.atlassian.net/browse/S15P31A303-734)
- 대체 관계: [ADR 0027](0027-area-packages-in-modules.md)의 영역·계층 배치를 보완한다. [ADR 0025](0025-application-record-aggregate.md)·[0028](0028-profile-root-single-save.md)의 애그리거트·저장 경계는 유지한다. 조회 계약·HTTP 요청·사용 사례 응답의 계층은 ADR 0014·0015·0016을 따르며 계층 내부 위치만 확장한다.

## 배경

신청 기록의 domain에는 핵심 상태와 주변 계산 43개가, application에는 여러 사용 사례 33개가 함께 있었다. 프로필의 항목·질문 정의와 온보딩 계산, 엔진 계약 DTO도 루트 패키지에 모여 있었다. 파일 수만 맞춰 분리하면 루트와 함께 읽어야 하는 상태·구성원까지 흩어진다.

## 결정

- 영역 안의 계층은 그대로 둔다. application·presentation은 필요한 경우 업무 묶음 한 단계를 추가한다. 업무 묶음 아래에서도 기존 `api`, `dto/request`, `dto/response`, `exception` 위치를 따른다. 조회·쓰기 계약은 application 루트 또는 업무 묶음 바로 아래에 둔다.
- 신청 기록 domain 루트는 `HousingApplicationRecord`·직접 입력 공고·상태·제출 단계·변경 결과·변경 예외 13개를 함께 둔다. 답의 상태·값·출처는 `answer`, 선정순위 선택지 문구 계산은 `choice`, 실제 신청 대상과 현재 주택 대응은 `house`에 둔다. 서류 준비 상태·대상자 키와 서류 계산은 `document`, 일정 계산은 `schedule`, 상태 확인은 `confirmation`, 여러 기록 대조는 `multipleapplication`에 둔다. `ApplicationFlow`는 루트 옆에, 일정을 해석하는 `ApplicationFlowRule`은 `ScheduleEntry`와 함께 schedule에 둔다. `DocumentStage`는 루트의 제출 여부 검증에 직접 쓰이므로 루트 옆에 둔다.
- 신청 기록 application·presentation은 `document`, `status`, `confirmation`, `multipleapplication`, `schedule` 사용 사례로 나눈다. 기본 기록 등록·조회는 루트에 둔다. infrastructure의 저장·조회 구현은 함께 둔다.
- 프로필은 `Profile`·`ProfilePerson`·사람 표현·답·변경 예외를 루트에 둔다. `onboarding`, `field`, `history`와 기존 `question`을 주변 계산·정의의 묶음으로 사용한다. 이력은 루트가 보유하지 않고 저장소가 변경 시 읽어 함께 저장한다.
- 엔진 계약 DTO는 request·response 및 응답의 track·condition·display·document로 나눈다. 타입 이름·JSON·null 계약은 유지한다. DTO는 외부 계약과 저장 JSON의 해석 타입이며 별도 애그리거트가 아니다.
- 같은 모듈의 영역·하위 묶음 간 참조는 기존 금지 규칙 밖에서 허용한다. Spring Modulith 등의 의존성은 추가하지 않는다.
- 패키지 전용으로 협력하는 타입은 함께 둔다. 여러 사용 사례가 호출하는 `LinkedNoticeService`의 클래스·조회 메서드·결과 타입은 필요한 범위만 public으로 바꾼다.
- 여러 API가 공유하는 `HousingApplicationFormExamples`의 오류 예제 두 개도 하위 패키지에서 참조할 수 있게 공개한다. JSON 내용은 같다.

## 검토한 대안과 이유

- 모든 계층에 같은 업무 폴더 만들기: 상태·제출·체크를 각각 독립 모델처럼 보이게 하고, 같은 애그리거트 저장 구현도 흩어진다.
- 프로필 사람 타입을 household로 분리하기: 루트와 사람이 공유하는 패키지 전용 변경 메서드를 공개해야 한다. 루트와 구성원 관계도 덜 선명해진다.
- 하위 묶음을 새 애그리거트로 승격하기: 새 일관성 경계나 독립 저장 책임의 근거가 없다.
- 판정 application도 결과별로 나누기: 현재 18개이며 조립 클래스의 패키지 전용 협력이 강해 이득보다 공개 범위 조정 비용이 크다.

## 결과

- 루트의 핵심은 한곳에서 읽고 주변 계산·사용 사례는 업무 이름으로 찾는다. Controller·HTTP 계약·요청, 서비스·결과 DTO가 각각 같은 묶음 아래에 있다.
- import가 길어지고 일부 내부 협력을 public으로 노출하는 비용이 있다. 하위 패키지는 Java의 접근 제한을 공유하지 않으므로 새 경계를 추가할 때 호출자를 확인해야 한다.
- 배치 검사는 application·presentation 루트와 업무 묶음 한 단계를 허용한다. domain의 개념적 응집도와 저장 책임은 코드·문서 검토로 확인한다.
- 애그리거트 구조도는 객체 보유, DB 자식의 부분 로딩, 조회 계산과 외부 JSON 해석을 구별한다.

## 재검토 조건

- 한 묶음이 독립 불변 조건·저장 책임을 갖게 될 때.
- 루트 변경에 필요한 타입이 하위 묶음에 흩어져 내부 메서드 공개가 늘어날 때.
- 새 업무가 기존 묶음에 자연스럽게 속하지 않거나 한 단계보다 깊은 사용 사례 분리가 필요할 때.
