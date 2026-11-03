# S15P31A303-357 — 공고 선정 방식 조회 API (A5)

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-357
- 브랜치: `feat/S15P31A303-357-selection-methods` (develop `943e539`에서 분리, 커밋 전 `104ab02`로 올림)
- 계획서: [S15P31A303-357-selection-methods.md](../../plan/backend/S15P31A303-357-selection-methods.md)
- 한 줄 요약: `GET /api/notices/{noticeId}/selection-methods`를 명세 A5 모양으로 만들었다. 현재 공고 버전의 추출 `selection_method`와 순위를 주는 규칙(`ASSIGN_RANK`)의 원문을 신청 구분별로 내린다. 구현 전에 Drive 「FE-BE API 명세서(11/02)」로 계획을 다시 점검했다.

## 2. 구조

| 위치 | 내용 |
| --- | --- |
| `notice/application/NoticeQuery`·`notice/infrastructure/JdbcNoticeQuery` | `findSelectionMethods`(차수 보조 객체), `findRankRules`(`ASSIGN_RANK` 규칙의 순위·원문·신청 구분). 보조 객체 읽기를 `readSupportingObjects`로 꺼내 기존 `findSupportingObjects`와 같이 쓴다 |
| `notice/application/NoticeSelectionService`·`SelectionMethodsResponse` | A5 조립 |
| `notice/presentation/NoticeDetailApi`·`NoticeDetailController`·`NoticeDetailExamples` | 경로 하나 추가(열린 질문 1 A안) |
| `notice/README.md`, `domain/README.md`, 명세 A5 「BE 구현(-357)」 | 안내 |

테스트:

| 위치 | 내용 |
| --- | --- |
| `NoticeSelectionServiceTest`(DB, 3) | 샘플: 제주(단계 RANK·POINTS·LOTTERY, 1순위 규칙 3개를 기재 순서로 묶음·2·3순위, 동점 원문, 근거 3), SH(신청 구분 2개), 전세임대(ELIGIBILITY·UNTIL_QUOTA, 1순위 3개), 없는 공고 404 |
| `NoticeSelectionRulesTest`(2) | 목록 밖 단계 → `OTHER`, 순위 오름차순, 우선공급 비율, 예비입주자 기간, 전환 대상이 같은 버전이면 그대로·다른 id면 `null`, 공고 공통 규칙은 빠짐, 공고일 `null`, 공개 차수 없음 → `[]` |
| `NoticeDetailControllerTest`(+1) | JSON 모양, null 칸 |
| `OpenApiDocumentationTest`(수정) | 경로 수 16, A5 요약 |

## 3. 코드

- **명세 재점검**: Drive 사본(노션 최종 수정 11/02 16:23)의 A5는 저장소 명세와 모양이 같다. 노션 A5 표는 `shortfallTransferTrackId`를 「v1은 항상 `null`」로, 노션 결정 목록·저장소 명세는 「추출 id를 BE가 `trackId`로」로 적었다. 결정 목록대로(열린 질문 3 A안) 같은 버전 신청 구분이면 넘기고, 지금 데이터는 비어 있어 실제 응답은 늘 `null`이다.
- **순위 원문**: 규칙은 판정용이라 -299에서 Java가 읽지 않기로 했지만, A5 `rankLevels`에 원문 표기가 필요해 `ASSIGN_RANK` 규칙의 표시 칸(순위·원문·순서·신청 구분)만 SQL로 읽는다. 조건식은 읽지 않는다. 신청 구분 없는(공고 공통) 순위 규칙은 어느 신청 구분에도 넣지 않는다.
- **기재 순서**: 규칙 `source_order`는 순위 묶음 안 순서다(제주 2순위 규칙도 1번). 순위로 묶은 뒤 그 안에서 `source_order` 순이라 의도대로다.
- **`noticeDate`**(열린 질문 2): 공고일을 못 찾으면 `null`. FE 타입(`string`)과 다르다.
- **경로 위치**(열린 질문 1): 같은 `/api/notices/{noticeId}/…` 묶음이라 `NoticeDetailApi`에 두고, 조립은 새 서비스로 나눠 `NoticeDetailService`를 키우지 않았다.

### 가독성 검토 (`docs/conventions/backend/readability.md`)

- `NoticeSelectionService.getSelectionMethods`: 버전 → 순위 규칙 묶기 → 같은 버전 신청 구분 → 선정 방식별 조립 순서로 읽힌다. 순위 묶기는 `rankLevels`, 단계 코드 정리는 한 줄 매핑으로 이름이 드러난다.
- 응답 record는 null 의미(공고에 없음·추출 전)를 `@param`에 적었다. `NoticeQuery.SelectionMethod`도 같은 칸을 같은 이름으로 둬 옮기는 대응이 한눈에 보인다.
- 남은 한계: `NoticeQuery.WaitlistValidity`와 `SelectionMethodsResponse.WaitlistValidity`가 같은 모양이다. 조회 계약과 응답 계약을 나누는 기존 방식(-299)을 따랐다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew test --tests '*NoticeSelection*' --tests '*NoticeDetail*' --tests '*OpenApiDocumentationTest'` | 성공. 새 테스트 6건 포함 19건 |
| `./gradlew clean build` (`backend/`, Docker Desktop 켬) 처음 | 실패. 테스트 273건은 통과했지만 `checkstyleTest`가 `NoticeDetailControllerTest` import 순서(ImportOrder)를 지적. 순서를 고쳤다 |
| `./gradlew clean build` 다시 | 성공. checkstyle·NullAway 컴파일·테스트 273건(실패 0, 건너뜀 0) |
| FE 선정 방식 영역 실 API 표시 | 하지 않았다. 로그인 회원이 필요하다(-355~-299와 같은 이유) |

- 최신 기준 브랜치 반영: 커밋 전 develop `104ab02`로 올렸다. 새 커밋 5개는 CI 설정만 바꿔 겹치는 파일이 없어 빌드는 다시 돌리지 않았다.

## 5. 남은 것·위험

미충족 완료 기준:

- [ ] FE 선정 방식 영역이 실 API로 표시: 확인하지 못했다.

그 밖:

- A1 `autoTransferTrackId`도 추출 `rejected_transfer_track_id`로 같은 방식(같은 버전 신청 구분이면 그대로)으로 이을 수 있다. -355 코드라 이번에 고치지 않았다(후속).
- 샘플에는 `priority_ratio`·`waitlist_validity`·`shortfall_transfer_track_id`가 없어 그 칸은 단위 테스트로만 확인했다.
- FE 타입과 다른 점: `noticeDate`가 `null`일 수 있다.
- `stepCodes`가 원문 순서인지는 AI 확인 대기(명세 A5 추가 확인).

전달 상태: 미커밋, 미push, MR 없음.
