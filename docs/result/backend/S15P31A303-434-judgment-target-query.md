# S15P31A303-434 — 판정 임시 조회기 JudgmentTargetReader를 각 모듈의 조회 계약으로 나누기

## 1. 머리말

- 티켓: [S15P31A303-434](https://ssafy.atlassian.net/browse/S15P31A303-434)
- 브랜치: `refactor/S15P31A303-434-judgment-target-query`
- 계획서: [S15P31A303-434-judgment-target-query.md](../../plan/backend/S15P31A303-434-judgment-target-query.md)
- 한 줄 요약: `JudgmentTargetReader`를 지웠다. 이 클래스가 하던 조회는 데이터를 가진 모듈로 옮겼다. 공고 버전은 notice의 `NoticeTrackQueryRepository`, 회원 값은 member의 `MemberProfileQueryService`, 내 신청 구분은 judgment의 새 `MyTrackQueryRepository`가 맡는다. SQL과 응답은 바꾸지 않았다.

## 2. 구조

| 원래 메서드 | 옮긴 곳 | SQL |
| --- | --- | --- |
| `findNoticeVersion`, `findNoticeVersions` | `notice/application/NoticeTrackQueryRepository.findJudgmentVersion`·`findJudgmentVersions`, 구현 `JdbcNoticeTrackQueryRepository` | 그대로 옮김 |
| `findMemberById` | `member/application/MemberProfileQueryService.findInputVersion` | 새 SQL 없음. 기존 `MemberProfileRepository.findProfileHeader`를 씀 |
| `findProfileUpdatedAt` | `MemberProfileQueryService.findProfileUpdatedAt` | 새 SQL 없음. 기존 `MemberProfileRepository.findStatus`를 씀 |
| `findMyTrackId`, `findMyTrackIds` | `judgment/application/MyTrackQueryRepository`(새 interface), 구현 `judgment/infrastructure/persistence/JdbcMyTrackQueryRepository` | 그대로 옮김 |

- 결과 타입 `JudgmentNoticeVersion`은 notice 계약 안의 중첩 record `JudgmentVersion`이 됐다. 필드는 같다.
- `JudgmentMember(memberId, inputVersion)`는 `judgment/application`의 패키지 전용 record로 옮겼다.
- judgment → notice·member 참조는 앞 순서 모듈을 참조하는 것이라 의존 규칙에 맞는다.

## 3. 코드

- **조회기를 셋으로 나눈 이유**: 이 클래스는 세 모듈의 테이블을 읽었다. 436에서 정한 규칙은 "읽기 전용 조회는 데이터를 가진 모듈의 `application` 계약으로 제공한다"이다. 그래서 테이블을 가진 모듈마다 입구를 하나씩 뒀다. 내 신청 구분 칸(`notice_specific_response.apply_track_id`)은 judgment의 `MyTrackWriter`가 쓰므로 judgment 안에 계약을 뒀다.
- **회원 값에 interface를 두지 않은 이유**: member는 같은 칸을 읽는 Repository 메서드를 이미 갖고 있다. judgment의 `MemberProfileSnapshotService`도 공개 서비스 `MemberProfileQueryService`로 member를 읽는다. 같은 입구에 메서드 두 개를 더했다. `findInputVersion`은 회원 행이 있는지도 함께 알려 준다. 회원 행이 없으면 빈 결과라서 `MyTrackService`의 `MemberNotFoundException` 판정과 판정 서비스의 NOT_EVALUATED 판정이 그대로다.
- **`JudgmentMember`를 남긴 이유**(계획에서 바꿈): 계획은 이 record를 지우는 것이었다. 하지만 이 값은 `AssessmentRecordReuse.findReusable`·`findPrevious`에 회원 id와 입력 버전의 쌍으로 넘어간다. 지우면 두 메서드의 인자가 늘고 테스트도 더 바뀐다. 서비스가 `findInputVersion(memberId).map(v -> new JudgmentMember(memberId, v))`로 만든다.
- **조회 순서**: 원래 순서를 지켰다. 목록 판정은 공고 버전 → 회원, 상세 판정은 회원 → 프로필 → 공고 버전 → 내 신청 구분 순이다. 예외 종류와 던지는 순서도 바뀌지 않는다.
- **트랜잭션**: 원래 조회기에는 `@Transactional`이 없었다. 옮긴 공고 버전 조회는 `JdbcNoticeTrackQueryRepository` 클래스의 `@Transactional(readOnly = true)` 아래에서, member 메서드 두 개는 기존 `findCompletedProfile`처럼 `@Transactional(readOnly = true)` 아래에서 실행된다. 기본 전파(REQUIRED)라서 호출자의 트랜잭션이 있으면 그 안에 참여하고, 없으면 읽기 전용 트랜잭션을 따로 연다. 읽기만 하므로 결과는 같다.
- **null 계약**: 옮긴 record의 `ruleRevision`·`judgmentEnabledAt`에 `@Nullable`을 달았다. 원래 Javadoc에 "없으면 null"이라고 적혀 있던 칸이다. NullAway가 켜진 컴파일이 통과했다.
- **가독성**: 서비스의 필드 이름을 `targetReader` 하나에서 `memberProfiles`·`myTrackQuery`·`noticeTrackQuery`로 나눴다. 호출하는 줄만 봐도 어느 모듈에서 읽는지 드러난다. 남은 한계도 있다. `NoticeAssessmentService`의 생성자 인자가 12개에서 13개로 늘었다. 원래 크던 생성자를 이 작업에서 줄이지는 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew build` | rebase 전(`5075823a` 기준) 성공. 테스트 1,281건, 실패·오류·건너뜀 0건. Checkstyle·NullAway 포함 |
| `./gradlew build`(rebase 뒤, `dd70f7fc` 기준) | 성공. 테스트 1,306건, 실패 0건 |
| `./gradlew checkstyleMain checkstyleTest` | 위 빌드에 포함. 0건 |
| `PackagePlacementRulesTest`, `DependencyRulesTest` | 위 빌드에서 16건 통과. 동결 목록 파일은 바뀌지 않음 |
| 판정 테스트(`com.oinkoink.domain.judgment.*`) | 위 빌드에서 153건 통과. 단언 수정 없음 |
| 새 테스트 `JdbcNoticeTrackQueryRepositoryTest.judgmentVersionsReadMappingAndKeepRequestOrder` | 통과. 매핑 값 읽기, 매핑 없는 공고의 `judgmentEnabled = false`·`judgmentEnabledAt = null`, 요청 순서 유지, 없는 id와 중복 id 제외를 확인 |
| 새 테스트 `MemberProfileQueryServiceTest` 2건 | 통과. 입력 버전·프로필 수정 시각을 회원 행에서 읽고, 없는 회원이면 비어 있음을 확인 |
| 옮긴 SQL 대조(`git show HEAD:…/JudgmentTargetReader.java`와 새 구현의 문자열을 공백 정규화 뒤 비교) | 7개 중 5개 같음. 다른 2개는 회원 값 SQL이다. 계획대로 member의 기존 쿼리로 바꿨고, 같은 테이블·같은 `where member_id`에서 칼럼을 더 읽는다 |
| `./gradlew bootTestRun` 뒤 `/v3/api-docs` 전후 비교(기준 커밋 `5075823a`) | 키 정렬 뒤 완전히 같음(차이 0건). 작업 전은 `5075823a`의 임시 체크아웃, 작업 후는 이 브랜치에서 띄움 |
| `git grep JudgmentTargetReader`(계획·결과 문서 제외) | 0건 |
| 서비스 테스트 diff | 바뀐 것은 mock·주입 대상, 생성자 인자, import뿐이다. 단언은 고치지 않았다 |

- 생략·실행 불가 항목과 이유: 화면 수동 테스트는 하지 않았다. API 문서 비교와 판정 통합 테스트로 대신했다.
- 최신 기준 브랜치 반영 여부: 작업 기준은 `5075823a`(443 머지)다. 그 뒤 `origin/develop`이 `dd70f7fc`로 나아갔다(S15P31A303-312). 바뀐 backend 파일 12개 중 이 작업 파일과 겹치는 것은 없다. 커밋 세 개를 `dd70f7fc` 위로 충돌 없이 rebase했고, 전체 빌드를 다시 실행해 통과했다. OpenAPI 비교는 rebase 전 기준으로 한 것이다. 이 작업은 API 계층을 바꾸지 않는다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 처음 티켓의 기준이던 "현재 버전 선택 SQL을 한 곳에"는 Jira 본문을 고쳐 이 티켓에서 뺐다(2026-11-09, 사용자 확인).
- 남은 작업·위험:
  - 현재 버전 선택 SQL은 notice·housingapplication·preparation 10곳에 두 가지 모양으로 남아 있다. `current_notice_version_id`가 NULL인 공고에서 결과가 다르다. 맞추려면 그런 공고를 어떻게 볼지 먼저 정해야 한다. 티켓은 아직 없다.
  - `findMyTrackIds`는 `NoticeJudgmentRecordTest`가 실제 DB로 실행하지만, 지정한 신청 구분을 읽어 오는 경우를 단언하는 DB 테스트는 없다. 이 SQL은 원래도 그런 테스트가 없었고, 문자열은 그대로 옮겼다.
- 전달 상태: 커밋 세 개를 만들었다(승인받음). push·MR은 하지 않았고 별도 승인을 기다린다. 머지와 Jira 완료 처리는 하지 않는다.
