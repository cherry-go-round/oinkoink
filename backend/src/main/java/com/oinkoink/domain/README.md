# domain — 업무 모듈

업무별로 관련 코드를 모으고, 모듈 안에 영역을, 영역 안에 계층을 둔다. 배치·의존 규칙의 원본은 [백엔드 AGENTS](../../../../../../AGENTS.md)다. 업무 용어와 모델은 [용어사전](../../../../../../../docs/용어사전.md), [애그리거트 구조](../../../../../../docs/애그리거트구조.mmd)를 따른다.

```text
domain/
├── member/              # 회원·프로필·입력 버전, 인증·계정 관리의 업무 측면
│   ├── member/          #   회원 애그리거트: 계정·약관 동의·입력 버전
│   ├── profile/         #   프로필 애그리거트와 이력 저장·항목 정의
│   ├── session/         #   세션 애그리거트: 로그인·토큰 발급·회전·폐기
│   └── savedplace/      #   저장 장소 애그리거트: 내 장소, 장소 찾기·출퇴근 경로
├── notice/              # 공고·버전 조회와 회원의 공고 북마크
│   ├── bookmark/        #   공고 북마크 애그리거트: 회원 × 공고
│   ├── search/          #   목록·검색·필터·지역 선택
│   ├── detail/          #   상세·모집단위·임대조건·선정 방식·단지, 판정용 조회 계약
│   ├── schedule/        #   공고 일정·접수 상태
│   ├── document/        #   첨부·파일 열기·근거
│   └── batch/           #   공고 수집 배치 호출
├── judgment/            # 판정 API 연동·판정 기록·재사용
│   ├── assessment/      #   판정 기록 애그리거트, 엔진 호출·결과 조립·재사용
│   ├── noticeanswer/    #   기능: 공고별 답(내 신청 구분·공고 전용 답)
│   ├── additionalquestion/  # 기능: 추가 질문 A22·A23
│   └── directcheck/     #   기능: 직접 확인 「해당 없음」 체크
├── housingapplication/  # 실제 신청 정보·제출 기록·서류 체크·준비 화면 조회·다음 행동
│   ├── applicationrecord/   # 신청 기록 애그리거트
│   └── wishlist/        #   공고별 찜 애그리거트: 찜·저장한 주택
└── notification/        # 푸시 알림(기능 영역)
    ├── device/          #   푸시 기기 등록·해제
    ├── settings/        #   알림 설정
    ├── delivery/        #   발송 기록·발송 작업
    └── deadline/        #   마감 알림 대상 계산·스냅샷
```

각 영역의 기본 구성은 `presentation/`, `application/`, `domain/`, `infrastructure/`이고 필요한 계층만 둔다. 영역은 애그리거트 하나와 관련 기능 또는 기능 하나를 담는다([ADR 0027](../../../../../../docs/adr/0027-area-packages-in-modules.md)). 애그리거트 영역에는 루트·구성원 외에도 관련 조회·계산·정의 데이터가 있다. 그 일관성 경계는 [애그리거트 구조](../../../../../../docs/애그리거트구조.mmd)에 표시한다. 기능 영역은 함께 지킬 불변 조건 없이 행 단위로 저장하거나 읽기만 한다. `housingapplication`은 사용 사례 계층인 `application`과 이름을 구분한다.

같은 모듈의 영역끼리는 서로 참조할 수 있다. `housingapplication`의 두 영역은 지금 차수 주택 읽기(`CurrentHouses`·`CurrentHousesService`), 연결 공고 읽기(`LinkedNoticeService`), 다음 일정 응답 타입을 각자 가진다. `CurrentHouses`는 `applicationrecord` 쪽이 실제 신청 대상(`AppliedHouse`)을, `wishlist` 쪽이 찜한 주택(`LikedHouse`)을 바꾼다(-561). 한쪽을 고치면 다른 쪽도 확인한다.

## 애그리거트 핵심과 계층 내부 묶음

[ADR 0030](../../../../../../docs/adr/0030-aggregate-aware-subpackages.md)에 따라 핵심 상태·구성원은 루트 가까이 두고 주변 기능을 묶는다. 하위 패키지는 새 애그리거트가 아니다.

| 영역 | 핵심과 주변 기능의 배치 |
| --- | --- |
| `housingapplication/applicationrecord` | `domain` 루트에 `HousingApplicationRecord`·직접 입력 공고·상태·제출 단계·변경 결과·예외 13개. `domain/answer`는 답의 상태·값·출처, `choice`는 선정순위 선택지 문구, `house`는 실제 신청 대상과 현재 주택 대응. `domain/document`는 서류 준비 상태·대상자 키와 서류 계산, `schedule`은 일정·흐름·할 일 계산, `confirmation`은 상태 확인, `multipleapplication`은 여러 기록 대조. application·presentation은 `document`, `status`, `confirmation`, `multipleapplication`, `schedule`로 사용 사례를 묶고 각 묶음 아래 DTO·API를 둔다. 기본 기록 등록·조회와 infrastructure는 기존 루트에 둔다 |
| `member/profile` | `domain` 루트에 `Profile`·`ProfilePerson`·사람 표현·답·변경 예외. 온보딩 계산은 `onboarding`, 항목 정의는 `field`, 시점별 값·계산은 `history`, 질문 정의는 기존 `question`. 사람 생성·변경은 루트와의 패키지 전용 협력을 유지한다 |
| `judgment/assessment` | `AssessmentRecord`가 JSON 문자열을 보관한다. 엔진 계약 DTO는 `infrastructure/client/dto/request`, `response`와 그 아래 `track`, `condition`, `display`, `document`. application의 결과 조립 협력은 함께 둔다 |

신청 기록은 루트와 제출 단계만 부분 로딩하고 서류 체크의 저장 가능 여부를 루트에서 판단한다. `ApplicationRecordWriter`·`ApplicationStatusWriter`·`DocumentCheckDao`의 저장 책임은 그대로다. 프로필의 시점별 값은 `ProfileRepository.save`가 변경 때 읽어 저장하며 `Profile`이 이력을 보유하지 않는다. 다음 할 일은 `NextTaskService`·`NextTaskRule`이 조회할 때 계산한다. 상태 확인 숨김은 신청 기록의 내부 상태가 아니다.

## 책임과 구현 상태

`notification`의 `device`는 `PushDeviceService`와 `PushDeviceDao`로 푸시 토큰의 회원·설치·로그인 세션 연결과 해제를 관리한다. `settings`는 알림 설정(`NotificationPreferencesService`·`NotificationPreferencesDao`), `delivery`는 발송 기록과 발송 작업(`PushDeliveryService`·`PushDeliveryWorker`·`PushDeliveryDao`, 발송 경로 `PushGateway`), `deadline`은 마감 알림 대상 계산과 스냅샷(`DeadlineCandidateService`·`DeadlineSnapshotService`·`DeadlineSnapshotDao`)을 맡는다. 설계는 [알림 설계](../../../../../../docs/notification-design.md)를 참고한다.

`housingapplication`의 서류 준비 부분은 원래 `preparation` 모듈이었고 S15P31A303-610에서 합쳤다([ADR 0024](../../../../../../docs/adr/0024-merge-preparation-into-housingapplication.md)). 서류 체크(`preparation_item` DOCUMENT)는 신청 기록 애그리거트의 자식이다. 서류 체크 저장(-253)은 `DocumentCheckService`가 맡고, 서류 목록·진행률은 `DocumentCheckQueryRepository`로 현재 체크 값을 읽는다. 지금 서류 단계는 `DocumentStageFinder`가 정해 저장과 목록이 같은 단계를 쓰고, 저장한 체크는 `SavedDocumentChecks`가 `natural_key`로 다시 분석한 공고의 같은 서류에 붙인다(-378). 서류 목록·발급 기준(B20·B21, -187)은 `DocumentListService`가 공고 서류 요건(`DocumentListQueryRepository`)을 읽고, 단계는 `DocumentStageRule`, 출처 묶음과 필수·해당자 서류 결정은 추출의 서류 묶음으로 `DocumentListRule`이 정한다. 판정 기록은 읽지 않는다(-638). 대상자별 자격 증빙은 기록의 내 유형일 때만 필수다(-680). 서류 준비 진행률(B22, -382)은 `DocumentProgressService`가 B20의 지금 단계 대상을 받아 `DocumentProgress`로 세고(해당자 서류는 체크한 것만), 제출 마감은 `DocumentDeadlineRule`로 고른다. 신청 상세의 다음 할 일(B17, -243)은 `NextTaskService`가 신청 기록·제출 기록·공고 일정·공고 행동(`notice`의 `NoticeActionQueryRepository`)을 읽어 `NextTaskRule`에 넘긴다. 공고 절차 항목의 완료 저장은 구현하지 않았다. 직접 추가 할 일(CUSTOM, -379)은 -635에서 지웠다. 공개 API 경로(`/api/me/preparation/schedules` 등)는 합치기 전과 같다.

| 모듈 | 담당 책임 | 주요 클래스 | 상태 |
| --- | --- | --- | --- |
| `member` | 회원·프로필·세대원 사실과 입력 버전, 회원 업무로서의 인증·가입·약관 동의·계정 삭제 | `Member`, `RefreshToken`, `MemberTermAgreement`, `TermType`, `AuthService`, `MemberSignupWriter`, `TermAgreementService`, `KakaoAuthClient`, `AuthController`, `MemberController`, 프로필(-281) `OnboardingProfile`(profile/domain/onboarding)·`ProfileCatalog`(profile/domain/field), `OnboardingService`·`ProfileQueryService`·`MemberInputVersionService`, 다른 모듈용 프로필 조회 `MemberProfileQueryService`(-402), 프로필 조회 계약 `ProfileQueryRepository`·`JdbcProfileQueryRepository`(-675), 세대원 행(-455, ADR 0012) `OnboardingMemberSlots`·`ChildListChange`(profile/domain/onboarding)·`HouseholdMember`(profile/domain)·`HouseholdMemberService`·`HouseholdController`, `ColumnCatalogFileReader`(profile/infrastructure/file)·`ProfileCatalogConfig`, `ProfileController`, 추가 질문(-309) `QuestionCatalog`·`QuestionDefinition`·`ShownWhen`·`FollowUpStates`(profile/domain/question)·`QuestionCatalogFileReader`(profile/infrastructure/file)·다른 모듈용 `ProfileAnswerWriter`·`QuestionAnswerConverter`, 내 장소·출퇴근 경로(-508) 저장 장소 루트 `SavedPlaces`·`SavedPlace`·`CommuteStatus`(savedplace/domain)·`SavedPlaceService`·`CommuteService`·`SavedPlacesRepository`·`TmapTransitClient`(savedplace/infrastructure/client)·`PlaceController`·`CommuteController`, 장소 찾기(-627) `PlaceSearchService`·`KakaoLocalClient`(savedplace/infrastructure/client), 프로필 시점별 값(-578, ADR 0020) `FactHistory`·`FactRecord`(profile/domain/history), 프로필 루트와 저장 진입점(-675, ADR 0028) `Profile`·`ProfilePerson`(profile/domain)·`ProfileSaveService`·`ProfileRepository`·`ProfileRowMapper`·`OnboardingCompletionDao` | 카카오 로그인·JWT 인증(-166), 로그인 주소 발급(-335), 카카오 앱 SDK 액세스 토큰 로그인(-575), 회원가입·약관 동의 저장·동의 내역 조회(-167), 시연용 아이디·비밀번호 로그인(-399), 온보딩 단계 저장·완료·내 프로필 조회와 입력 버전 공통 처리(-281, ADR 0009) 구현. 프로필 항목 명단 `ProfileCatalog`는 서버 시작 때 컬럼 카탈로그 파일(`resources/catalog/column-catalog.json`, ai 원본의 복사본)에서 만들어 주입한다(-446). 온보딩 관계별 인원으로 세대원 행 맞추기·세대원 카드·자녀 추가 API(A24~A27, -455) 구현. 추가 질문 정의 읽기·답 저장(-309, 판정 모듈 A23이 부름) 구현. 내 장소(U6~U9)와 TMAP 대중교통 출퇴근 경로(A29, -508), 카카오 로컬 장소 찾기(U10, -627) 구현. 내 장소의 5개 상한·칩 이름·소유 규칙은 루트 `SavedPlaces`가 판단한다(-674). 소득·자산·거주지 등 이력 대상 칸의 시점별 값 저장과 판정 요청 `fact_history`(-578) 구현. 프로필 쓰기는 루트 `Profile`이 규칙을 계산하고 `ProfileRepository.save`가 바뀐 것만 저장하며 시점별 값을 남긴다. 입력 버전 +1은 저장을 감싼 `ProfileSaveService`가 맡는다(-675). 프로필 수정·항목 삭제·계정 삭제는 미구현 |
| `notice` | 공고 목록·검색·6축 필터, 공통 지역 선택·홈 지역 필터, 공고 현재 버전·신청 구분 조회, 공고 상세(요약·모집단위·일정·임대조건·선정 방식·단지 위치), 첨부·파일 열기·근거 | `NoticeListService`, `NoticeListQueryRepository`, `RegionSelection`, `ReceiptStatus`, `NoticeTrackQueryRepository`, `JdbcNoticeTrackQueryRepository`, `NoticeDetailService`, `NoticeQueryRepository`, `JdbcNoticeQueryRepository`, `NoticeComplexService`, `NoticeActionQueryRepository`, 뒤 모듈이 구현하는 계약 `NoticeJudgmentPort`·`RentApplicabilityPort`·`ActiveApplicationNoticeQueryRepository`(ADR 0017) | 목록·지역(-353), 판정 A1·A2·A6용 최소 조회(-355·-358), 상세 A14~A17·ai 스키마 조회 계층(-299), 선정 방식 A5(-357), 단지 위치 A28(-505), 첨부·파일·근거 A7~A10(-301), 다음 할 일용 공고 행동 조회(-243) 구현. [상세](notice/README.md) |
| `judgment` | Python 엔진 호출, 결과 조회·기록·재사용, 화면용 판정 결과 조립 | `NoticeAssessmentController`, `NoticeAssessmentService`, `NoticeJudgmentService`, `AssessmentRecord`, `JudgmentClient`, 추가 질문 A22·A23(-309) `AdditionalQuestionService`·`QuestionResolver` | 기존 기능 구현 있음. [상세 목록](judgment/README.md) |
| `housingapplication` | 실제 신청 구분·대상·상태, 판정 기록 참조, 제출자료 준비 체크와 다음 행동 안내 | 신청 기록 루트 `HousingApplicationRecord`(상태 변경·종료·제출·서류 체크·삭제·수정 규칙, ADR 0025)·직접 입력 공고 `ManualNotice`·상태 변경 결과 `StatusChange`(applicationrecord/domain), 공고별 찜 루트 `NoticeHouseLikes`(wishlist/domain) | 공고 일정용 진행 중 공고 ID 조회(notice의 `ActiveApplicationNoticeQueryRepository` 구현, -374), 홈 카드 조회·절차별 상태·완료 여부(-375), 신청 기록용 공고 검색(B8, `ApplicationNoticeSearchService`가 notice의 검색 계약을 쓰고 공고별 신청 기록 수 `NoticeRecordCountQueryRepository`를 붙임, -406). 내 신청 목록·상세(B2·B3, `MyApplicationService`), 진행 중 기록·내 신청·상태 변경·상태 확인이 같이 쓰는 기록의 연결 공고 조회(`LinkedNoticeService`)와 기록 단위 판정 요약(`RecordAssessmentService`), 신청 흐름·다음 일정 규칙(`ApplicationFlowRule`·`NextScheduleRule`)(-252). 신청 기록 입력 정보(B9, `HousingApplicationFormService`, -241). 같은 순위 선정순위 선택지의 거주 지역 요약은 `PriorityRegionRule`, 대상 이름 다듬기는 `PrioritySubjectRule`(-672). 신청 기록 등록(B10 공고 연결·B11 직접 입력, `HousingApplicationRecordService`·`ApplicationRecordWriter`, 칸별 답 값 객체 `RecordAnswer`, -310). 입력 내용 수정(B12·B13)·앱 기록 삭제(B7)와 판정 요청 종료 기록 조회 `JdbcClosedApplicationQueryRepository`(judgment의 `ClosedApplicationQueryRepository` 구현, -242). 상태 변경·제출 기록·제출 취소(B4~B6, `HousingApplicationStatusService`, -186). 지난 일정의 상태 확인 건·숨김(B18·B19, `StatusConfirmationService`·`StatusConfirmationRule`, 숨김 설정 `ConfirmationPreferenceQueryRepository`·`ConfirmationPreferenceDao`, -313). 공고별 주택 찜(F1~F3, `HouseLikeService`, 찜한 주택 VO `LikedHouse`, 주택 키 ↔ 지금 차수 주택 `CurrentHouses`(찜과 신청 기록이 영역마다 하나씩 두는 같은 기준의 부품, -561·-674), 카드 금액 고르기 `HouseRentRule`, 읽기 `HouseLikeQueryRepository`·저장 `HouseLikeRepository`, notice의 모집단위 이름표 `NoticeQueryRepository.findRecruitUnitKeys`, -534, ADR 0021). 찜 카드의 기관 단지·생활환경·사진(F1 `complex`, 단지 칸 조립 `HouseComplexAssembler`, notice의 잇기 규칙 `ComplexMatchRule`·사진 고르기 `ComplexPhotoRule`·이미지 읽기 `NoticeComplexQueryRepository.findComplexImages`, -608). 저장한 주택(F4~F6, `SavedHouseService`, 공고별 찜 루트 `NoticeHouseLikes`, 접수 일정 `SavedHouseScheduleRule`, 지금 차수 주택 읽기 `CurrentHousesService`)과 신청 기록 등록 때 실제 신청 대상으로 옮겨 적기·내 신청 카드 주택(B10·B2·B3 `house`, 실제 신청 대상 VO `AppliedHouse`, 옮겨 적을 값은 `SavedHouseService.findAppliedHouse` 한 곳에서만 내줌, 읽기 `ApplicationTargetQueryRepository`, -535·-561) |

미구현 행의 클래스 이름은 후속 구현의 후보이며 현재 존재하는 타입으로 import하지 않는다. README의 클래스 목록 때문에 빈 Java 클래스를 만들지 않는다.

## 계층별 위치

`housingapplication`의 중복신청 공통 대조(-188)는 `MultipleApplicationRule`(순수 규칙),
`RestrictionMatchService`(공개 application 계약, 결과 한 건은 `RestrictionMatch`), `JdbcRestrictionMatchQueryRepository`(본인 기록·현재 공개 조항·상품 이름 조회)로 구성한다.
공고 상세 안내(B14 -377)는 `NoticeMultipleApplicationService`, 카드 안내(B15·B1 -376)는 `MultipleApplicationGuidanceService`가 이 계약으로 대조 결과와 상품 이름을 받고, static 변환 `MultipleApplicationGuidanceAssembler`가 정렬·건수·응답을 조립한다. 기록 두 건을 함께 보는 안내는 `ReserveReplacementRule`(예비 지위 교체, -312)과 `MoveInClearRule`(당첨·계약 완료에 따른 명부 제외, -380)이 맡고, 카드 안내(B1·B15)에만 합친다. 문장은 FE가 문형 코드와 값으로 만든다. [계약과 데이터 한계](../../../../../../../docs/api/S15P31A303-188-duplicate-application-contract.md)를 참고한다.

- Controller·HTTP 입력 검증은 `presentation`에 둔다.
- 업무 실행 순서와 공개 사용 사례는 `application`에 둔다. 결과 DTO는 `application/dto/response`, 화면용 조립 코드는 application 협력 클래스로 제공한다. `presentation`과 `application`의 하위 패키지는 [백엔드 지침](../../../../../../AGENTS.md#계층-안의-하위-패키지)을 따른다(S15P31A303-436).
- 애그리거트·Entity·VO는 영역의 `domain` 계층에 둔다. JPA 매핑 유지 등 적용 예외는 AGENTS를 따른다.
- DB 접근·외부 API 계약 DTO·클라이언트·전용 설정은 `infrastructure`에 둔다. 외부 판정 계약의 `Member` record는 `judgment/assessment/infrastructure/client/dto/request`의 타입이며 회원 업무의 Entity가 아니다.

## 후속 구현의 담당 위치

- AI 스키마의 읽기 전용 조회는 `notice`의 각 영역 `infrastructure`에서 구현하고 그 영역의 `application` 계약으로 제공한다. 판정 모듈도 공고 버전 값은 `NoticeTrackQueryRepository`로 읽는다.
- 판정 호출은 `judgment/assessment/application`에서 조율하고 Python API 호출·계약은 `judgment/assessment/infrastructure/client`가 담당한다. 계산 엔진을 Java에 새로 만들지 않는다.
- 회원 입력 버전의 업무 소유자는 `member`다. 다른 업무의 변경과 버전 갱신을 연결하는 실제 트랜잭션·동시성 정책은 후속 기능에서 정한다. 이번 재배치는 현재 저장·재사용 정책을 바꾸지 않는다.
- 제출자료는 준비 여부 체크, 다음 행동은 완료 체크 없는 안내다. 신청 기록은 판정이 없어도 존재할 수 있으며 관련 판정이 있으면 결과를 참조한다.
- 업무 모듈을 만드는 기준과 절차는 [백엔드 지침](../../../../../../AGENTS.md#업무-모듈-추가)을 따른다. 공고의 기준 정보는 notice, 개인 신청의 상태·준비 정보는 housingapplication, 판정 결과는 judgment의 책임을 기준으로 배치한다.
