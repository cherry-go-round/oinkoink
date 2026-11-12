# ADR 0027: 모듈 안에 영역 패키지를 두고 영역마다 계층을 둔다

- 상태: Accepted
- 날짜: 2026-11-12
- 관련 티켓: S15P31A303-674
- 대체 관계: 없음. [ADR 0025](0025-application-record-aggregate.md)(신청 기록 애그리거트)와 [ADR 0021](0021-house-like-and-saved-house-storage.md)(공고별 찜)의 경계를 패키지에 드러내는 다음 단계다

## 배경

패키지는 `com.oinkoink.domain.<모듈>.<계층>`이었다. 한 모듈의 계층 패키지에 여러 업무가 섞여 있었다.

코드와 문서에서 확인한 사실(S15P31A303-674 계획서):

- `member`의 `application`에는 회원·약관, 프로필·세대원, 토큰, 저장 장소의 서비스가 한 패키지에 있었다. `domain`은 `entity/`, `profile/`, `place/`로, `infrastructure`는 `persistence/`, `catalog/`, `client/`로 나뉘어 종류별 묶음과 업무별 묶음이 섞여 있었다.
- `housingapplication`의 계층 패키지에는 신청 기록(ADR 0025)과 공고별 찜(ADR 0021) 두 애그리거트의 코드가 함께 있었다.
- [애그리거트 구조](../애그리거트구조.mmd)에는 회원 애그리거트 하나에 프로필이 VO로 붙어 있었다. 실제로는 세션(리프레시 토큰)과 저장 장소가 따로 저장되고 따로 바뀐다. 저장 장소의 5개 상한은 서비스가 개수를 세어 지켰고 루트가 없었다(S15P31A303-673에서 회원 행 잠금으로 동시 요청을 막았다).
- `judgment`의 공고별 답·직접 확인 체크와 `notification`의 푸시 기기·알림 설정·발송 기록·마감 알림 스냅샷은 행 단위로 저장하는 기능이고, 함께 지킬 불변 조건이 없다. `notice`는 backend에서 읽기만 한다.
- 저장 객체의 이름이 모두 `*Repository`여서 애그리거트를 저장하는 것과 행을 직접 쓰는 것을 이름으로 구분할 수 없었다.

애그리거트가 일관성 경계라는 설명은 ADR 0025의 참고 자료(Evans, Vernon)를 따른다. 영역이라는 패키지 단위와 그 이름은 원전에서 온 것이 아니라 이 저장소의 규칙이다.

## 결정

- 패키지를 `com.oinkoink.domain.<모듈>.<영역>.<계층>`으로 둔다. 다섯 모듈과 모듈 순서는 그대로다.
- 영역은 애그리거트 하나 또는 기능 하나다.

  | 모듈 | 영역 | 구분 |
  | --- | --- | --- |
  | `member` | `member`, `profile`, `session`, `savedplace` | 애그리거트 |
  | `notice` | `search`, `detail`, `schedule`, `document`, `batch` | 기능 |
  | `judgment` | `assessment` | 애그리거트(`AssessmentRecord`). 엔진 호출·결과 조립·재사용도 여기에 둔다 |
  | `judgment` | `noticeanswer`, `additionalquestion`, `directcheck` | 기능 |
  | `housingapplication` | `applicationrecord`, `wishlist` | 애그리거트(`HousingApplicationRecord`, `NoticeHouseLikes`) |
  | `notification` | `device`, `settings`, `delivery`, `deadline` | 기능 |

- `member`의 애그리거트는 넷이다. 회원(`Member`: 계정·약관 동의·입력 버전), 프로필(본인 답·세대원·시점별 값·카탈로그), 세션(`RefreshToken`: 발급·회전·폐기), 저장 장소(`SavedPlaces`).
- 저장 장소에 루트 `SavedPlaces`(회원 한 명의 목록)와 자식 `SavedPlace`를 둔다. 상한 5개, 칩 이름 유일성, 소유 여부를 루트가 판단하고 `SavedPlacesRepository`가 복원·저장한다. 추가는 회원 행을 잠근 뒤 목록을 읽어 판단한다(-673의 잠금 유지). 루트가 던지는 예외(`SavedPlaceLimitExceededException` 등)는 `domain`에 둔다.
- `housingapplication`의 두 영역이 함께 쓰던 `CurrentHouses`, `CurrentHousesService`, `LinkedNoticeService`, 다음 일정 응답 타입은 공용 패키지로 빼지 않고 두 영역에 각각 둔다. 같은 이름의 빈은 `wishlist` 쪽에 빈 이름을 준다(`wishlistCurrentHousesService`, `wishlistLinkedNoticeService`).
- 계층 안의 종류별 패키지 `domain/entity`, `infrastructure/persistence`, `infrastructure/catalog`를 없앤다. DB 접근은 `infrastructure` 루트, 외부 호출은 `client/`, 파일 읽기는 `file/`, 설정은 `config/`에 둔다.
- 저장 객체의 이름을 나눈다. `*Repository`는 애그리거트 저장, `*QueryRepository`는 읽기 전용 조회(ADR 0015), `*Dao`는 애그리거트가 아닌 표의 직접 SQL, `*Writer`는 기존 쓰기 계약이다. 이에 따라 이름을 바꿨다.

  | 이전 | 이후 |
  | --- | --- |
  | `MemberPlaceRepository`, `MemberPlace` | `SavedPlacesRepository`, `SavedPlace` |
  | `MemberPlaceService`, `MemberPlaceServiceRequest`, `MemberPlaceResponse`, `MemberPlacesResponse` | `SavedPlaceService`, `SavedPlaceServiceRequest`, `SavedPlaceResponse`, `SavedPlacesResponse`(OpenAPI 스키마 이름도 함께 바뀐다) |  | `MemberProfileRepository`, `HouseholdMemberRepository`, `MemberFactHistoryRepository`, `MemberInputVersionRepository` | `MemberProfileDao`, `HouseholdMemberDao`, `MemberFactHistoryDao`, `MemberInputVersionDao` |
  | `NoticeAnswerRepository` | `NoticeAnswerDao` |
  | `DocumentCheckRepository`, `ConfirmationPreferenceRepository` | `DocumentCheckDao`, `ConfirmationPreferenceDao` |
  | `PushDeviceRepository`, `NotificationPreferencesRepository`, `PushDeliveryRepository`, `DeadlineSnapshotRepository` | `PushDeviceDao`, `NotificationPreferencesDao`, `PushDeliveryDao`, `DeadlineSnapshotDao` |

- 의존 규칙은 모듈 단위 그대로다. 같은 모듈의 영역끼리는 참조를 제한하지 않는다.
- AGENTS의 모듈 추가 기준에서 "모듈은 자기 애그리거트를 하나 이상 가진다"(S15P31A303-610)를 뺀다. `notice`와 `notification`이 기능 영역만으로 이뤄져 있고, 애그리거트와 모듈이 일대일이 아니라는 원칙이 이미 있어 따로 둘 이유가 없다. "애그리거트 하나는 한 모듈에만 둔다"와 "같은 업무 개념의 애그리거트는 한 모듈에 모은다"는 남긴다.
- 공개 API의 URL·상태 코드·JSON, Python 계약, DB 스키마, 트랜잭션·잠금은 바꾸지 않는다.

## 검토한 대안과 이유

- 계층을 그대로 두고 계층 안에 영역 패키지 두기(`member/domain/profile`, `member/application/profile`): 한 업무의 코드가 네 계층 아래로 흩어져 있어 영역 하나를 볼 때 네 곳을 열어야 한다. 처음 제안이었고 이 결정으로 대체했다.
- 영역을 모듈로 올리기(애그리거트와 모듈 일대일): 모듈 순서 규칙의 대상이 다섯에서 열아홉으로 늘고, 같은 업무 개념 안의 참조(세션 → 회원, 추가 질문 → 판정)가 모두 Port를 거쳐야 한다. [AGENTS의 모듈 기준](../../AGENTS.md#업무-모듈-추가)도 같은 업무 개념의 애그리거트는 한 모듈에 모으라고 한다.
- 두 영역이 함께 쓰는 코드를 `common` 영역에 모으기: 영역 구분이 흐려지고 `common`이 계속 커지기 쉽다. 복제 대상은 작은 타입 넷이다.
- notification과 judgment의 기능 영역에 애그리거트 루트 만들기: 루트가 지킬 불변 조건이 없어 빈 껍데기가 된다. 계층을 채우기 위한 모델을 만들지 않는다는 AGENTS의 원칙과 어긋난다.

## 결과

- 한 영역의 Controller부터 SQL까지 한 폴더 아래에서 찾을 수 있다. 문서의 애그리거트와 코드의 패키지가 같은 단위를 가리킨다.
- 저장 장소의 규칙을 DB 없이 단위 테스트한다(`SavedPlacesTest`). 추가할 때 개수 조회 SQL과 칩 이름 확인 SQL 대신 회원의 목록을 한 번 읽는다(최대 5행).
- 패키지 깊이가 한 단계 늘어 import와 FQCN이 길어졌다.
- `housingapplication`의 복제한 타입은 한쪽을 고치면 다른 쪽도 살펴야 한다. 테스트는 이를 잡지 못한다.
- 영역 사이의 참조는 양방향으로 남아 있다(`applicationrecord` ↔ `wishlist`, `assessment` ↔ `additionalquestion`, `notice`의 `search` ↔ `detail` ↔ `schedule` 등). 영역만 떼어 내려면 이 참조를 먼저 풀어야 한다.
- 프로필 영역에는 아직 루트 클래스가 없다. 저장은 `*Dao` 셋이 맡고 규칙은 `OnboardingProfile`·`OnboardingMemberSlots` 등에 나뉘어 있다. 루트 도입은 S15P31A303-675의 범위다.
- `domain`과 `infrastructure`의 하위 패키지 규칙, 저장 객체의 접미사 구분은 테스트로 검사하지 않는다.

## 재검토 조건

- 같은 모듈의 영역 사이에 순환 참조가 늘어 영역 경계가 의미를 잃을 때(영역 간 의존 규칙을 정하거나 영역을 합친다).
- 기능 영역에 여러 행이 함께 지켜야 하는 규칙이 생길 때(애그리거트 영역으로 바꾸고 루트를 둔다).
- `housingapplication`의 복제 타입이 서로 다르게 바뀌어 같은 주택을 다르게 해석하는 문제가 생길 때.

## 참고 자료

- [Eric Evans — Domain-Driven Design Reference](https://www.domainlanguage.com/ddd/reference/) "Aggregates"
- [Vaughn Vernon — Effective Aggregate Design](https://www.dddcommunity.org/library/vernon_2011/)
