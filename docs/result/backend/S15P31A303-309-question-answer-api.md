# S15P31A303-309 — 추가 질문 조회·답변 저장·재판정 입력 연결 API

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-309
- 브랜치: `feat/S15P31A303-309-question-answer-api` (`origin/develop` `f4460ef` 위에 머지 전 -456 `1cb6931`을 `--no-ff`로 쌓음. -456 머지 뒤 rebase로 덜어 낸다)
- 계획서: [S15P31A303-309-question-answer-api.md](../../plan/backend/S15P31A303-309-question-answer-api.md) (11/05 지영 「추천안대로 확정」)
- 한 줄 요약: 엔진 물을 칸을 카탈로그 질문으로 바꾸는 A22, 답을 프로필·공고 전용으로 저장하고 다시 판정해 남은 질문을 주는 A23을 만들고, A1·A3·A4 `linkAction.questionIds`와 판정 요청의 공고 전용 답 칸을 채웠다. 직접 확인할 사항(-465 합침분)은 D9대로 다음 MR이다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `member/domain/profile/question/`(새로) | `QuestionDefinition`·`QuestionColumn`·`QuestionCatalog`(질문 113개와 질문 칼럼), `ShownWhen`(노출 조건 계산, 참·거짓·모름·미정), `FollowUpStates`(앞 답에 따른 뒤 칸 상태), `SaveScope` |
| `member/infrastructure/catalog/QuestionCatalogFileReader`(새로) | 카탈로그 BE 복사본의 `questions[]`·칼럼 읽기. 질문이 가리키는 칼럼이 없으면 서버 시작 실패 |
| `member/infrastructure/config/ProfileCatalogConfig` | `QuestionCatalog` 빈 |
| `member/application/QuestionAnswerConverter`·`InvalidQuestionAnswerException`(새로) | A23 값 검사·변환(D4 지역 코드, D8 공통 범위, 상태 규칙) |
| `member/application/ProfileAnswerWriter`(새로) | 다른 모듈용 공개 쓰기. 본인·묶음·자녀·세대원 칸 저장, 뒤 칸 상태, 출처 키, 입력 버전 |
| `member/infrastructure/persistence/MemberProfileRepository` | 칸 몇 개만 바꾸는 `updateAnswers`·`updatePersonAnswers`(출처 키 넣고 빼기 포함) |
| `notice/application/NoticeTrackQuery`·`JdbcNoticeTrackQuery` | 공고 모집단위 지역 `findRegions`(공고 지역 조건·문구 자리 표시자) |
| `judgment/application/QuestionResolver`·`QuestionResolverFactory`·`QuestionLinks`(새로) | 물을 칸 → 질문 인스턴스, `linkAction`·A3 `checkGuide` 채우기 |
| `judgment/application/AdditionalQuestionService`(새로)와 예외 3개 | A22·A23 흐름. 404 `QUESTION_NOT_FOUND`, 409 `QUESTION_NOT_AVAILABLE`·`GATE_NOT_ANSWERED` |
| `judgment/application/dto/response/AdditionalQuestion*`·`AnswerSaveResponse`(새로), `LinkAction` | A22·A23 응답, `LinkAction.input(questionIds)` |
| `judgment/presentation/AdditionalQuestionApi`·`AdditionalQuestionController`·`AnswerSaveRequest`(새로), `JudgmentExceptionHandler` | HTTP 계약과 오류 변환(400은 `errors[].field`에 위치) |
| `judgment/infrastructure/persistence/NoticeAnswerRepository`(새로) | `notice_specific_response.answers_json`의 공고 전용 답(D2)과 판정 요청 칸 변환 |
| `judgment/application/NoticeAssessmentService`·`NoticeJudgmentService`·`AssessmentConditionService`·`AssessmentRankingService`·`*Assembler`, `infrastructure/client/JudgmentRequestFactory` | 공고 전용 답을 상세·묶음 요청에 싣기, A1·A3·A4 질문 ID 연결, 지금 기준 기록 찾기 `findCurrentAssessment` |
| 문서 | 명세 A22·A23·「A22·A23 BE 구현(-309)」·변경 이력, `judgment/README.md`, `domain/README.md` |

DB 마이그레이션은 없다(D2 A안: 기존 `answers_json` 사용).

## 3. 코드

- **질문 ID 계산을 한 곳에 모음(`QuestionResolver`)**: A22 목록, A23 저장 대상 확인, A1·A3·A4 `linkAction`이 모두 같은 계산기를 써서 질문 ID가 어디서나 같다. 저장소는 `QuestionResolverFactory`만 읽고 계산기는 받은 값만 쓴다. 그래서 단위 테스트에서 카탈로그·프로필·응답만으로 규칙을 확인할 수 있다.
- **뒤 칸 규칙을 칼럼 하나로 모음(`QuestionCatalog.findFollowUpRule`)**: 칼럼 노출 조건이 있으면 그것을, 없고 칼럼 있는 선행의 뒤 질문이면 「선행 값이 `opens_on`」을 그 칼럼 규칙으로 만든다. 칼럼 없는 선행(…p)은 저장하지 않으므로 답을 저장할 때만 `applyGateWithoutColumn`으로 뒤 칸을 바꾼다. 앞 칸이 바뀐 칸만 다시 계산하고 바뀐 칸이 또 앞 칸이면 이어서 계산한다. 온보딩 칸은 바꾸지 않는다(온보딩 규칙의 몫).
- **모듈 경계(D3)**: 프로필 저장 규칙(표 고르기·출처 키·입력 버전)은 member가 지키고, 판정 기록·물을 칸·공고 전용 답은 judgment가 다룬다. judgment → member 의존 방향만 쓴다.
- **A23 재판정(D1)**: 저장은 각 쓰기의 트랜잭션에서 끝나고, 그 뒤 `createAssessment`로 판정한다. 판정 API를 부르는 동안 DB 잠금을 잡지 않는다. 판정 실패는 저장 실패가 아니라 `remainingQuestionIds: null`이다. 판정 기록이 남으므로 시트를 닫은 뒤 A1이 404 없이 바로 결과를 준다.
- **공고 전용 답(D2·D5)**: 회원·공고 한 행의 `answers_json`에 공고 버전을 같이 둔다. 다른 버전의 답은 읽지 않아 정정 뒤 다시 묻는다. 입력 버전을 올리지 않아도 판정 요청 본문이 바뀌어 재사용 키가 달라진다.
- **로그**: 답 저장 로그에는 질문 ID·칼럼 키만 남긴다. 검사 오류 메시지에도 값을 넣지 않는다.
- **가독성 검토**: 새 클래스는 「규칙(domain) / 흐름(application) / 저장(infrastructure)」으로 나눴고 Javadoc에 명세 절과 결정 번호를 적었다. 남은 한계: `AdditionalQuestionService`가 응답 조립(`toView`)까지 맡아 500줄 가까이 된다. 조립을 따로 떼면 읽기 쉬워지지만, 이번에는 계약 모양을 한 파일에서 대조하기 쉬운 쪽을 택했다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew test --tests "com.oinkoink.domain.judgment.*" --tests "com.oinkoink.domain.member.*" --tests "com.oinkoink.architecture.*"` | 성공(새 테스트를 더하기 전, 기존 테스트 회귀 확인) |
| `./gradlew test --tests "…AdditionalQuestionServiceTest"` | 첫 실행 1건 실패(테스트 픽스처의 세대원 행 `ordinal` CHECK 위반) → 고친 뒤 10건 성공 |
| `./gradlew test --tests "…QuestionResolverTest" --tests "…QuestionAnswerConverterTest" --tests "…QuestionCatalogFileReaderTest"` | 성공(6·4·3건) |
| `./gradlew build` | 첫 실행 실패: checkstyle 6건(import 순서 3, 줄 길이 3)과 `OpenApiDocumentationTest` 경로 수 43 → 45. 고친 뒤 성공(테스트 1028개, 실패 0. 새 `AdditionalQuestionControllerTest` 6건 포함) |

새 테스트가 보는 것:

- `AdditionalQuestionServiceTest`(실제 DB, 판정 API 가짜): 엔진 순서·카탈로그 없는 칸 빠짐·…p 선행 바꾸기, 기록 없음 404, 연속거주 시작일 답 뒤 다시 판정해 낮은 순위 질문이 빠짐(`remainingQuestionIds` 빈 목록)·출처 키·같은 답 두 번이면 입력 버전 그대로, 모름 답은 기본 목록에 다시 안 나옴, …p 「아니요」→ 뒤 칸 NOT_APPLICABLE·「네」→ NOT_ANSWERED와 뒤 질문, 체크리스트 행 없을 때 선행 「아니요」 저장·뒤 질문 409·「네」로 고치면 다시 묻기, 값·상태·칸·대상 오류, 같은 등본 부모 묶음과 따로 사는 부모 ID·저장 위치, 공고 전용 답이 그 공고 요청의 `notice_answers`에만 실리고 입력 버전을 올리지 않으며 다른 버전 답은 읽지 않음, 기간 앞뒤 오류
- `QuestionResolverTest`: 자녀별 질문의 대상 모음, 칼럼 있는 선행 바꾸기, 노출 조건·답한 칸·모름 칸 거르기와 `questionIds`일 때 모름 질문, linkAction 순서, 자리 표시자, 공고 지역 조건
- `QuestionAnswerConverterTest`: 지역 코드, 특수 답 `NONE`, 범위, 상태 규칙
- `QuestionCatalogFileReaderTest`: 질문 113개·묶음·선행 읽기, 뒤 칸 연쇄 계산(아니요·모름·네), 칼럼 없는 질문이면 시작 실패
- `AdditionalQuestionControllerTest`: 반복 `questionIds`, 저장 응답 모양, 400(`errors[].field`)·404·409, 빈 답·잘못된 질문 ID 400

- 생략·실행 불가 항목과 이유: 실제 판정 엔진(ai 서버)을 띄운 A2 → A22 → A23 → A1 수동 확인은 하지 않았다. 판정 API는 테스트에서 가짜로 두고 U4-08 응답의 물을 칸만 바꿨다.
- 최신 기준 브랜치 반영 여부: 아직 반영하지 않았다. 검사 뒤 `git fetch origin`으로 보니 -456이 머지됐고(`00f38a5`) develop이 `b26f6d1`로 나아갔다. -464·-415 등이 이 작업과 같은 파일(`PointsAssembler`·`AssessmentRankingService`·`NoticeTrackQuery`·`JdbcNoticeTrackQuery`·명세)을 고쳐 충돌이 날 수 있다. 미커밋 변경을 임시 커밋·stash 하지 않으려고, 커밋 허락 뒤 `git rebase origin/develop`(-456 머지 커밋도 이때 빠진다)으로 반영하고 `./gradlew build`를 다시 돌린다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - (-465 합침분) A1 경로 직접 확인할 사항 건수·A3 목록·`DIRECT_CHECK` 줄 처리·명세 A1·A3 — D9대로 FE -418 타입이 생기면 같은 티켓의 다음 MR에서 한다.
  - 「API 문서 갱신, 코드 리뷰 및 병합」 중 리뷰·병합은 사람 몫이다.
- 남은 작업·위험:
  - FE(은진님, -201): REGION 값을 5자리 코드로 보내기(D4), A23 `remainingQuestionIds`를 읽어 시트 안에서 필요 없어진 질문 빼기(D1), …p 질문의 `fieldKey`는 질문 코드, 특수 답 선택지 코드 `NONE`. 고치기 전에도 지금 흐름은 그대로 동작한다(새 칸은 무시해도 됨, REGION만 400).
  - A23은 답마다 판정 API를 한 번 부른다. 엔진이 느리면 응답이 늦어진다(D28 목표 p95 0.5초 안).
  - `{판정 조건}`은 공고 원문 조건 이름이라 조사(을/를)가 어색할 수 있다.
  - 온보딩 후속 규칙(`OnboardingProfile.FOLLOW_UPS`)을 카탈로그 노출 조건으로 바꾸는 일은 하지 않았다(계획서 「하지 않을 것」).
- 전달 상태: 미커밋·미push. 커밋·push·MR은 각각 허락을 받아 진행한다.
