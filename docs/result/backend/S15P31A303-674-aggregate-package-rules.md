# S15P31A303-674 — 업무 영역별 패키지와 애그리거트 경계

## 1. 머리말

- 티켓: [S15P31A303-674](https://ssafy.atlassian.net/browse/S15P31A303-674)
- 브랜치: `refactor/S15P31A303-674-aggregate-package-rules`
- 계획서: [작업 계획](../../plan/backend/S15P31A303-674-aggregate-package-rules.md)
- 한 줄 요약: 백엔드 패키지를 `domain.<모듈>.<영역>.<계층>`으로 옮기고, 저장 장소에 애그리거트 루트를 두고, 규칙·구조 문서를 맞췄다.

## 2. 구조

- 다섯 모듈과 모듈 순서는 그대로다. 모듈 아래에 영역 19개를 두었다.

  | 모듈 | 영역 | 구분 |
  | --- | --- | --- |
  | `member` | `member`, `profile`, `session`, `savedplace` | 애그리거트 |
  | `notice` | `search`, `detail`, `schedule`, `document`, `batch` | 기능 |
  | `judgment` | `assessment` / `noticeanswer`, `additionalquestion`, `directcheck` | 애그리거트 / 기능 |
  | `housingapplication` | `applicationrecord`, `wishlist` | 애그리거트 |
  | `notification` | `device`, `settings`, `delivery`, `deadline` | 기능 |

- 이동 전 main의 Java 파일 608개(`package-info.java` 포함)를 모두 영역 아래로 옮겼다. `domain/entity`, `infrastructure/persistence`, `infrastructure/catalog`는 없앴고, 카탈로그 파일 리더는 `profile/infrastructure/file`에 있다.
- 테스트는 대상 클래스의 영역·계층 패키지로 옮겼다. 원래 패키지 선언이 모듈 루트이던 테스트(`housingapplication` 19개, `notification` 8개)는 선언대로 모듈 루트 폴더에 있다.
- 문서: [backend/AGENTS.md](../../../backend/AGENTS.md)(패키지 배치·의존·모듈 추가), [ADR 0027](../../../backend/docs/adr/0027-area-packages-in-modules.md)과 ADR 목록, [애그리거트 구조](../../../backend/docs/애그리거트구조.mmd), [도메인 구조](../../../backend/src/main/java/com/oinkoink/domain/README.md), notice·judgment 모듈 README, global README, [네이밍 문서](../../conventions/backend/function-naming.md) 7절, [가독성 문서](../../conventions/backend/readability.md)의 예시 링크, [중복신청 계약 문서](../../api/S15P31A303-188-duplicate-application-contract.md)의 클래스 이름.

## 3. 코드

이동 전 원본 608개(`package-info.java` 제외 564개)와 현재 파일을 패키지·import·개명을 빼고 대조했다. 551건은 내용이 같고, 달라진 것은 아래가 전부다.

- **저장 장소 애그리거트**(`member/savedplace`): 루트 `SavedPlaces`(회원 한 명의 목록)가 5개 상한, 칩 이름 유일성, 소유 여부를 판단한다. `SavedPlaceService`는 읽기 → 판단 → 저장의 순서만 남겼다. 추가는 회원 행을 잠근 뒤(-673) 목록을 읽어 판단하므로, 개수 조회 SQL과 칩 이름 확인 SQL 대신 목록 조회 한 번을 쓴다(최대 5행). 수정의 오류 순서(칩 이름 겹침 409 → 없는 장소 404)는 전과 같다. `MemberPlace` → `SavedPlace`, `MemberPlaceRepository` → `SavedPlacesRepository`, 예외 셋은 루트가 던지므로 `domain`으로 옮기고 `SavedPlace*Exception`으로 바꿨다. 서비스와 DTO도 루트 이름에 맞췄다(`MemberPlaceService`·`MemberPlaceServiceRequest`·`MemberPlaceResponse`·`MemberPlacesResponse` → `SavedPlace*`). 이에 따라 OpenAPI 스키마 이름 넷이 바뀐다(`MemberPlaceResponse`·`MemberPlacesResponse`와 `ApiResponse`로 감싼 이름 둘). FE 타입은 손으로 쓴 것이라 영향이 없다. URL·JSON 필드·오류 코드·HTTP 상태는 그대로다. 안 쓰게 된 `findPlace`·`countPlaces`·`existsLabel`·`isLimitReached`는 지웠다.
- **저장 객체 이름**: 애그리거트가 아닌 표를 직접 쓰는 11개를 `*Dao`로 바꿨다(notification 4, member 4, judgment 1, housingapplication 2). SQL은 같다. 목록은 ADR 0027에 있다.
- **housingapplication의 복제**: `CurrentHouses`, `CurrentHousesService`, `LinkedNoticeService`를 두 영역에 각각 두고 `wishlist` 쪽 빈에 이름을 줬다(`wishlistCurrentHousesService`, `wishlistLinkedNoticeService`). 저장한 주택 목록의 다음 일정은 `wishlist`의 `NextSchedule` 응답 타입을 쓴다. 필드와 JSON은 `MyApplicationListResponse.NextSchedule`과 같다.
- **develop 반영(-561)**: develop이 신청 기록의 실제 신청 대상을 `AppliedHouse`로 나누고 신청 기록이 찜 저장소 대신 `SavedHouseService.findAppliedHouse`를 쓰게 바꿨다. 이를 영역 구조에 옮겼다. `AppliedHouse`는 `applicationrecord/domain`에 둔다. 두 `CurrentHouses`는 맡은 타입만 바꾼다: `applicationrecord` 쪽은 `findHouse(AppliedHouse)`만, `wishlist` 쪽은 `findLikedHouse`·`findHouse(LikedHouse)`만 갖는다. 그래서 `applicationrecord`의 `domain`이 `wishlist`의 `domain`을 참조하지 않는다. `CurrentHousesTest`도 영역마다 하나씩 두었다.
- **중복신청 안내 이름**: S15P31A303-625에서 스키마 이름을 지키려고 남겼던 `MultipleApplicationNotice*` 다섯 타입(응답·서비스·Assembler·Controller·Api)과 그 테스트 넷을 `MultipleApplicationGuidance*`로 바꿨다. 이 이름의 Notice는 「안내」였는데 저장소에서 Notice는 「공고」여서, `NoticeMultipleApplication*`(공고의 중복신청)과 앞뒤만 뒤집힌 이름이 나란히 있었다. 용어사전이 안내를 Guidance로 쓴다. URL(`/multiple-application-notices`), JSON 필드(`multipleApplicationNotice`), 메서드 이름(`findActiveNotices`·`findNotices`)은 그대로다. S15P31A303-436의 `TaskRequest`·`CompletionRequest`·`CustomTask`는 -635에서 지워져 바꿀 대상이 없다.
- **공개 범위**: 영역이 갈리면서 패키지 전용이던 선언 6개를 `public`으로 넓혔다(`ScheduleEntry.passed`, `ConditionAssembler`와 그 메서드 둘, `QuestionLinks`, `QuestionResolverFactory`와 `createLinks`, `NoticeListService.findNoticeItem`, `NoticePageAssembler.receipt`).
- **Null 계약**: `@NullMarked` 패키지는 44개에서 112개가 됐고 표시 여부가 바뀐 클래스는 없다. 옮기는 중에 `notification` 전체와 `housingapplication`의 `domain`·`presentation`에서 `package-info.java`가 빠져 95개 클래스가 검사 밖으로 나가 있었고, 22개 패키지에 다시 만들었다. JPA 엔티티와 같은 패키지가 된 `TermType`만 클래스에 `@NullMarked`를 붙여 유지했다.
- **패키지 설명**: 원본 `package-info.java`의 설명 15개 중 한 패키지로 옮겨 간 7개를 되살렸다. 나머지 8개(member의 `application`·`presentation`·`persistence`·`config` 등, notice의 `application`·`infrastructure`)는 패키지가 여러 영역으로 갈려 되살리지 않았다.
- **아키텍처 테스트**: 패키지 패턴에 영역 단계를 넣었고(`domain.*.*.application` 등), 모든 업무 타입이 영역의 네 계층 중 하나에 있는지 검사하는 규칙을 더했다. 기존 규칙은 그대로다.
- 그 밖에는 Javadoc·주석의 클래스 이름과 줄바꿈뿐이다. `MemberSignupWriter`는 Javadoc 링크 때문에 있던 `AuthService` import를 지워 `member` → `session` 참조를 없앴다. 저장 장소를 뺀 Controller·`*Api`·요청/응답 DTO와 SQL은 내용이 같다.
- 가독성 검토: 저장 장소 서비스에서 "잠금 → 목록 읽기 → 루트 판단 → 저장"이 한눈에 보이고, 규칙은 `SavedPlaces`의 메서드 이름(`verifyCanAdd`, `verifyCanChange`, `getPlace`)으로 읽힌다. 영역 안의 타입 이름이 모두 `SavedPlace`로 시작해 루트와 같은 말을 쓴다. 한계: 화면·명세 용어는 「내 장소」이고 Controller·`*Api`·요청 DTO는 `Place*`라 계층에 따라 말이 둘이다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `backend`에서 `.\gradlew.bat build` (이어받은 직후) | 테스트는 모두 통과, `checkstyleMain`·`checkstyleTest` 실패(줄 길이 4건, 들여쓰기 1개 파일, CRLF 7개 파일). 이후 수정 |
| `backend`에서 `.\gradlew.bat build` (rebase 전 마지막) | 성공. 테스트 178개 클래스 1,658건 실행에 실패·오류·건너뜀 0 |
| `backend`에서 `.\gradlew.bat build` (최종, `origin/develop` `b7628479` 위로 rebase한 뒤) | 성공. Checkstyle·NullAway 컴파일 통과, 테스트 179개 클래스 1,660건 실행에 실패·오류·건너뜀 0 |
| `PlaceIntegrationTest`(9건)·`SavedPlacesTest`(6건) | 성공. 동시 추가 2건 중 하나는 200, 하나는 409 `PLACE_LIMIT_EXCEEDED`이고 5개만 저장됨 |
| `DependencyRulesTest`(5건)·`PackagePlacementRulesTest`(12건) | 성공. 새 영역·계층 규칙 포함 |
| 원본·현재 소스 대조 스크립트(패키지·import·개명 제외) | 551건 동일, 차이 18건은 3절에 적은 것뿐(그중 2건은 이름이 같은 서로 다른 `Member` 클래스끼리 대조된 것) |
| 패키지 선언과 폴더 대조(main 704, test 182) | 불일치 없음 |
| 이동 전후 `@NullMarked` 적용 범위 대조 스크립트 | 표시가 빠지거나 새로 붙은 클래스 없음(`TermType`은 클래스 표시) |
| 문서 상대 링크 검사(고친 문서 12개, 링크 123개) | 깨진 링크 없음 |
| `애그리거트구조.mmd`를 mermaid 10.9.1로 렌더링 | 성공(노드 38, 선 38, 묶음 10) |
| `git diff --check`, 고친 파일의 CRLF 검사 | 공백 오류 없음. CRLF 파일 없음 |
| `origin/develop`(`b7628479`)과 rebase한 현재 코드를 각각 `.\gradlew.bat bootTestRun`으로 띄워 `/v3/api-docs`를 저장하고 키를 정렬해 비교 | 경로 73개, 작업 84개, 스키마 238개로 같다. 차이는 스키마 이름 여섯뿐이다: `MemberPlaceResponse`·`MemberPlacesResponse`·`ApiResponseMemberPlaceResponse`·`ApiResponseMemberPlacesResponse` → `SavedPlace*`, `MultipleApplicationNoticeResponse`·`ApiResponseMultipleApplicationNoticeResponse` → `MultipleApplicationGuidance*`. 이름을 되돌려 비교하면 완전히 같다. rebase 전에 처음 기준(`34634386`)과 비교했을 때도 같은 결과였다 |

- 생략·실행 불가 항목과 이유: 없음.
- 최신 기준 브랜치 반영 여부: 반영했다. `origin/develop`(`b7628479`, 처음 기준 `34634386`보다 83커밋 뒤) 위로 rebase했다. 충돌은 코드 9개 파일(import 구간 8개와 새 파일 `AppliedHouse`의 위치)과 문서 2개(`애그리거트구조.mmd`, 도메인 README)였고, 영역 구조를 남기고 develop의 변경을 옮겨 해결했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 계획서의 "다섯 README" 중 `member`·`housingapplication`·`notification`에는 모듈 README가 원래 없어 만들지 않았다. 세 모듈의 영역과 클래스는 도메인 구조 README에 적었다.
- 남은 작업·위험:
  - push 전에 `origin/develop`이 다시 나아가 `housingapplication`·`member` 등 옮긴 파일을 고치면 같은 방식의 충돌이 또 난다.
  - 같은 모듈의 영역 사이 참조는 제한하지 않았고 양방향 참조가 남아 있다(ADR 0027 "결과"). `applicationrecord` → `wishlist`는 `HousingApplicationRecordService`가 `SavedHouseService`를 부르는 한 곳이다.
  - 복제한 타입이 서로 다르게 바뀌어도 테스트가 잡지 못한다.
  - `domain`·`infrastructure`의 하위 패키지 규칙과 `*Repository`·`*Dao` 구분은 테스트로 검사하지 않는다.
  - 프로필 루트 도입은 S15P31A303-675의 범위다.
  - 작업 폴더의 `.ouroboros/`(이전 도구의 이동 기록)는 저장소에 넣지 않는다.
- 전달 상태: 커밋함(코드 1, 문서 2, 이 문서의 rebase 기록 1). 미push·MR 미생성·미머지. push와 MR은 별도 승인 필요.
