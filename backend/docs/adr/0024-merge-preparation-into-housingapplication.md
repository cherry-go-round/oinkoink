# ADR 0024: preparation 모듈을 housingapplication에 합친다

- 상태: Accepted
- 날짜: 2026-11-10
- 관련 티켓: S15P31A303-610
- 대체 관계: 없음. preparation 모듈은 만들 때 남긴 ADR이 없다

## 배경

`preparation` 모듈은 S15P31A303-379(2026-11-05, 직접 추가 할 일)에서 만들어졌다. 계획서는 모듈을 만든다고만 적었고 이유는 없다. 같은 때 도메인 README에는 "개인 신청의 준비 정보는 housingapplication, 기능명으로 독립 모듈을 만들지 않는다"가 있었지만, 항상 읽는 AGENTS가 아니라 링크로만 걸린 문서였고 모듈 추가의 결정 절차도 없었다. 같은 날 S15P31A303-426이 `MODULE_ORDER`에 `preparation`을 넣었다. 그 뒤 서류 체크 저장(-253)·서류 목록(-187)·진행률(-382)·다음 할 일(-243)·일정(-254)이 이 모듈에 들어왔다. 직접 추가 할 일은 S15P31A303-635에서 지웠다([ADR 0010](0010-custom-task-ownership.md) Deprecated).

코드와 스키마에서 확인한 사실(S15P31A303-610 계획서 "현황"):

- 지금 `preparation`이 저장하는 것은 서류 체크(`preparation_item` DOCUMENT) 하나다. 신청 FK가 필수이고 신청 기록을 지우면 DB CASCADE로 함께 지워진다. 트리거는 같은 기록·같은 단계의 제출 사실(`document_submission_fact`, housingapplication이 저장)이 있으면 체크 값을 바꾸지 못하게 한다.
- 서류 체크 저장(`DocumentCheckService`)은 "종료한 기록은 바꿀 수 없다", "제출한 단계는 바꿀 수 없다"를 검사한다. 같은 규칙을 housingapplication의 상태 서비스도 따로 검사한다. 두 규칙 모두 신청 기록의 값(종료 여부, 제출 단계)으로만 판단한다.
- 나머지(서류 목록·진행률·다음 할 일·일정)는 신청 기록과 그 자식, 공고를 읽어 신청 상세 화면을 만드는 조회다. 저장하지 않는다.
- 다른 모듈에서 `preparation`을 참조하는 코드는 `notification`의 `DeadlineCandidateService`(S15P31A303-601, 서류 기한 규칙 `DocumentDeadlineRule`·`DocumentStageRule`) 하나다. `notification`은 모듈 순서상 `housingapplication`보다 뒤라 합친 뒤에도 순서 규칙에 맞는다.

## 결정

- `preparation`의 코드를 모두 `housingapplication`으로 옮기고 `preparation` 모듈을 없앤다. 공개 API의 URL·JSON은 바꾸지 않는다.
- 서류·절차 체크(DOCUMENT·PROCEDURE)는 신청 기록 애그리거트의 자식이다. 저장은 루트를 거친다. 루트 모델은 S15P31A303-610의 후속 MR에서 만든다.
- 근거는 [모듈 추가 기준](../../AGENTS.md#업무-모듈-추가)이다. `preparation`에는 자기 애그리거트가 없고(서류 체크는 신청 기록의 자식, 나머지는 조회), 서류 체크를 따로 두면 애그리거트 하나가 두 모듈에 나뉜다.

## 검토한 대안과 이유

- `preparation`을 남기고 조회 조립(서류 목록·진행률·다음 할 일·일정)만 맡긴다: 조회·화면 이름만으로 모듈을 두는 경우이고, 그 조회가 읽는 것도 대부분 신청 기록과 그 자식이다.
- 서류 체크 저장만 남기고 저장 전 검사만 루트를 거친다: 자식 저장이 루트 모듈 밖에 남아 불변식이 호출 규약에 기댄다. 이번 결정이 고치려는 상태 그대로다.
- 옮길 파일 수(main 약 60개, test 약 20개)와 `housingapplication`이 커지는 것은 모듈을 나눌 기준이 아니라고 보았다. 커지면 모듈 안의 하위 패키지로 정리한다.

## 결과

- 신청 기록 애그리거트가 한 모듈에 모인다. 종료·제출 규칙을 루트 한 곳에서 지킬 수 있다.
- `MODULE_ORDER`에서 `preparation`이 빠지고 `housingapplication` 다음은 `notification`이 된다.
- 패키지 이름이 바뀌어 서류 준비 쪽 코드를 import하던 곳(테스트 포함)은 import가 바뀐다. 공개 API 경로(`/api/me/preparation/...`)와 DB 테이블 이름(`preparation_item`)은 그대로라 코드와 이름이 다르게 보인다.
- 루트 모델이 생기기 전까지는 서류 체크 저장이 아직 루트를 거치지 않는다. 같은 모듈 안에 있으므로 S15P31A303-610의 다음 MR에서 바로 고칠 수 있다.

## 재검토 조건

- 신청 기록과 따로 설명할 수 있는 준비 관련 업무 개념과 그 애그리거트가 새로 생길 때.

## 참고 자료

- [Eric Evans — Domain-Driven Design Reference](https://www.domainlanguage.com/ddd/reference/) "Modules", "Aggregates"
- [Vaughn Vernon — Effective Aggregate Design](https://www.dddcommunity.org/library/vernon_2011/)
