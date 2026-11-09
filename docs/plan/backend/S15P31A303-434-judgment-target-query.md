# S15P31A303-434 — 판정 임시 조회기 JudgmentTargetReader를 각 모듈의 조회 계약으로 나누기

## 티켓·완료 기준

- 티켓: [S15P31A303-434](https://ssafy.atlassian.net/browse/S15P31A303-434)
- 브랜치: `refactor/S15P31A303-434-judgment-target-query`
- 완료 기준(2026-11-09 Jira 본문을 고친 뒤):
  - [ ] `JudgmentTargetReader`가 없어지고, 그 조회가 데이터를 가진 모듈의 조회 계약으로 옮겨진다
  - [ ] JSON 응답·OpenAPI 문서·예외 종류와 순서가 바뀌지 않는다
  - [ ] 판정 테스트를 포함한 전체 빌드가 통과한다

## 왜 필요한가

`judgment/infrastructure/persistence/JudgmentTargetReader`는 "-168·-233이 생기기 전까지 쓰는 임시 조회기"로 남아 있다. interface 없는 구체 클래스를 `judgment` 서비스 다섯 곳이 직접 주입하고, 다른 모듈의 테이블(`housing.member`, `housing.notice_version`, `housing.supply_type_mapping`)을 SQL로 직접 읽는다. 436에서 정한 "읽기 전용 조회는 `application`의 `*QueryRepository` 계약 + `infrastructure` 구현" 규칙에서 벗어난 마지막 조회기다.

### 코드에서 확인한 사실

메서드 여섯 개가 세 종류의 데이터를 읽는다.

| 메서드 | 읽는 테이블 | 데이터를 가진 모듈 | 호출처 |
| --- | --- | --- | --- |
| `findMemberById` → `JudgmentMember(memberId, inputVersion)` | `member.input_version` | member | `MyTrackService`, `NoticeAssessmentService`, `NoticeJudgmentService` |
| `findProfileUpdatedAt` | `member.profile_updated_at` | member | `AssessmentConditionService` |
| `findMyTrackId`, `findMyTrackIds` | `notice_specific_response` + `housing_application_category` | judgment(같은 칸을 `MyTrackWriter`가 쓴다) | `MyTrackService`, `NoticeAssessmentService`, `NoticeJudgmentService` |
| `findNoticeVersion`, `findNoticeVersions` → `JudgmentNoticeVersion` | `notice_version` + `notice` + `supply_type_mapping` | notice | `NoticeAssessmentService`, `NoticeJudgmentService`, `AssessmentRecordReuse`(타입만) |

- member는 같은 칸을 읽는 메서드를 이미 갖고 있다. `MemberProfileRepository.findProfileHeader`가 `input_version`을, `findStatus`가 `profile_updated_at`을 읽는다. 둘 다 `MemberProfileQueryService`·`ProfileQueryService`가 쓰고 있어 새 SQL이 필요 없다.
- 티켓의 "현재 버전 선택 SQL"은 이 조회기에 없다. 이 조회기는 공고 버전을 추출 계약 id(`source_notice_version_id`)로 찾을 뿐 현재 버전을 고르지 않는다.
- 현재 버전을 고르는 SQL은 지금 두 가지 모양으로 10곳에 있다.
  - 포인터가 비면 버전 번호가 가장 큰 버전(`order by (nv.notice_version_id = n.current_notice_version_id) desc, nv.version_no desc limit 1`): notice의 `JdbcNoticeTrackQueryRepository` 2곳, `JdbcNoticeQueryRepository` 1곳.
  - 포인터로 바로 조인(`join notice_version v on v.notice_version_id = n.current_notice_version_id`): notice 2곳(`JdbcNoticeListQueryRepository`, `JdbcApplicationNoticeSearchQueryRepository`), housingapplication 3곳, preparation 2곳.
- `notice.current_notice_version_id`는 NULL을 허용한다(DDL 주석: "NULL은 아직 현재 판본을 연결하지 않은 상태"). 그래서 두 모양은 포인터가 빈 공고에서 결과가 다르다. 앞 모양은 최신 버전을 고르고, 뒤 모양은 그 공고를 빼거나(inner join) 버전 값을 비운다(left join).

티켓을 쓸 때는 이 조회기가 현재 버전 규칙을 복제한 것으로 봤지만, 지금 코드에서는 그렇지 않다. 그래서 처음 완료 기준(현재 버전 선택 SQL을 한 곳에)은 이 작업으로 채울 수 없고, 채우려면 다른 모듈의 SQL 결과가 바뀐다. 사용자 확인을 거쳐 Jira 제목·본문·완료 기준을 조회기 분리로 고쳤다(2026-11-09).

## 할 일 — 파일 단위

조회기를 데이터를 가진 모듈 기준으로 셋으로 나누고 원래 클래스를 지운다. SQL 본문과 결과 매핑은 그대로 옮긴다.

### 1. 공고 버전 → notice의 `NoticeTrackQueryRepository`

- `notice/application/NoticeTrackQueryRepository.java`: 메서드 두 개와 결과 record 하나를 추가한다.
  - `Optional<JudgmentVersion> findJudgmentVersion(String sourceNoticeVersionId)`
  - `List<JudgmentVersion> findJudgmentVersions(List<String> sourceNoticeVersionIds)`: 받은 id 순서대로, 없는 id는 뺀다(지금 계약 그대로).
  - `record JudgmentVersion(long noticeVersionId, long noticeId, String sourceNoticeVersionId, @Nullable Integer ruleRevision, String schemaVersion, boolean judgmentEnabled, @Nullable OffsetDateTime judgmentEnabledAt)`: `JudgmentNoticeVersion`과 필드가 같다.
- `notice/infrastructure/JdbcNoticeTrackQueryRepository.java`: `NOTICE_VERSION_SELECT`와 두 메서드의 SQL·매핑을 옮긴다.
- `notice/infrastructure/JdbcNoticeTrackQueryRepositoryTest.java`: 옮긴 두 메서드 테스트를 추가한다(매핑 없는 공고의 `judgmentEnabled = false`, 요청 순서 유지, 없는 id 제외). 지금은 이 SQL의 DB 테스트가 없다.

### 2. 회원 값 → member의 `MemberProfileQueryService`

- `member/application/MemberProfileQueryService.java`: 메서드 두 개를 추가한다. 둘 다 기존 `MemberProfileRepository` 메서드를 쓴다.
  - `Optional<Long> findInputVersion(long memberId)`: `findProfileHeader(memberId).map(ProfileHeader::inputVersion)`
  - `Optional<OffsetDateTime> findProfileUpdatedAt(long memberId)`: `findStatus(memberId).map(ProfileStatus::profileUpdatedAt)`. 수정 시각이 NULL이면 비어 있다. 호출처가 `orElse(null)`로 받으므로 결과는 지금과 같다.
- `judgment`의 `JudgmentMember(memberId, inputVersion)`는 `judgment/application`의 패키지 전용 record로 옮겨 남긴다. 서비스가 `findInputVersion` 결과로 만든다. 구현 중 바꾼 결정이다. 이 값이 `AssessmentRecordReuse.findReusable`·`findPrevious`의 인자로 쌍으로 넘어가서, 지우면 두 메서드의 인자가 늘고 테스트가 더 바뀐다.
- `member/application/MemberProfileQueryServiceTest.java`(새 파일, 지금 없음): 두 메서드의 있음·없음. `profile_updated_at`은 NOT NULL이고 회원 행을 고칠 때 트리거가 다시 정하므로 NULL 경우는 없다.

### 3. 내 신청 구분 → judgment의 새 조회 계약

- `judgment/application/MyTrackQueryRepository.java`(새 interface): `Optional<String> findMyTrackId(long memberId, long noticeId)`, `Map<Long, String> findMyTrackIds(long memberId, List<Long> noticeIds)`.
- `judgment/infrastructure/persistence/JdbcMyTrackQueryRepository.java`(새 구현): 두 메서드의 SQL을 옮긴다.
- `judgment/infrastructure/persistence/MyTrackWriter.java`: Javadoc의 `{@link JudgmentTargetReader#findMyTrackId}`를 새 계약으로 바꾼다.
- 테스트: 별도 테스트 파일은 두지 않는다. `MyTrackServiceTest`가 `MyTrackWriter`로 저장한 값을 이 계약으로 다시 읽어 확인하고, `NoticeJudgmentRecordTest`가 다건 읽기를 실제 DB로 지난다. 구현 중 바꾼 결정이다.

### 4. 호출처와 문서

- `judgment/application/` 서비스 다섯 개(`MyTrackService`, `NoticeAssessmentService`, `NoticeJudgmentService`, `AssessmentConditionService`, `AssessmentRecordReuse`): `targetReader` 필드를 `NoticeTrackQueryRepository`(이미 주입한 곳은 재사용)·`MemberProfileQueryService`·`MyTrackQueryRepository`로 바꾼다. 흐름과 예외 순서는 그대로 둔다.
- 서비스 테스트 여섯 개(`AdditionalQuestionServiceTest`, `AssessmentConditionServiceTest`, `MyTrackServiceTest`, `NoticeAssessmentServiceTest`, `NoticeJudgmentRecordTest`, `NoticeJudgmentServiceTest`): mock 대상만 바꾼다. 단언은 고치지 않는다.
- `judgment/infrastructure/persistence/JudgmentTargetReader.java`: 지운다.
- `judgment/README.md`(18행 표, 157행 "임시 조회기" 문단), `notice/README.md`, `domain/README.md`: 조회 위치를 새 계약으로 고친다.
- 결과 문서 `docs/result/backend/S15P31A303-434-judgment-target-query.md`.

## 검증 — 단계 → 확인 방법

- 빌드 → `./gradlew build`(Docker 필요). Checkstyle 0건, NullAway 포함.
- 배치·의존 규칙 → `PackagePlacementRulesTest` 11건, `DependencyRulesTest` 통과. judgment → notice·member 참조는 앞 순서 모듈 참조라 허용된다.
- 옮긴 SQL → 원래 클래스의 SQL 문자열과 새 구현의 문자열을 공백 정규화 뒤 대조해 같음을 확인한다.
- 판정 동작 → 판정 Controller·통합 테스트가 단언 수정 없이 통과한다. 서비스 테스트는 mock 대상 변경 외의 diff가 없음을 확인한다.
- API 문서 → `./gradlew bootTestRun`(8080)으로 띄워 `/v3/api-docs`를 작업 전후로 저장하고 키를 정렬해 비교한다. 차이 0건.
- 잔여 참조 → `git grep JudgmentTargetReader`가 계획·결과 문서 밖에서 0건.

## 하지 않을 것

- 현재 버전 선택 SQL 10곳의 통일. 포인터가 빈 공고에서 결과가 달라지는 동작 변경이고 housingapplication·preparation의 조회 SQL을 고쳐야 한다. 필요하면 "포인터가 빈 공고를 어떻게 볼지"를 정하는 새 티켓으로 다룬다.
- `NoticeQueryRepository.findCurrentVersion`과 `NoticeTrackQueryRepository.findCurrentVersion`의 중복 정리. 같은 행을 다른 모양으로 돌려준다. 합치면 notice 서비스 여러 곳이 바뀐다.
- `MyTrackWriter`·`NoticeAnswerRepository` 등 저장 쪽 이름(티켓 없는 저장 쪽 이름 규칙 범위).
- `getNoticeJudgment` 제거(S15P31A303-432).

## 열린 질문

없음. 정한 것:

- 범위: 조회기 분리까지만 한다. Jira 제목·본문을 그에 맞게 고쳤다.
- notice 결과 record 이름: `JudgmentVersion`.
- 회원 값: member에 interface를 새로 두지 않고 기존 공개 서비스 `MemberProfileQueryService`에 메서드를 더한다.
