# S15P31A303-600 — 푸시 발송과 발송 이력

## 티켓·완료 기준

- 티켓: [S15P31A303-600](https://ssafy.atlassian.net/browse/S15P31A303-600)
- 브랜치: `feat/S15P31A303-600-push-delivery` (시작 기준 `origin/develop` 94df0055)
- 완료 기준:
  - [ ] 회원·종류·제목·본문·이동 데이터와 중복 방지 키로 등록된 모든 기기에 발송하고, 미선택 또는 꺼진 종류는 발송하지 않는다.
  - [ ] 반복 요청과 다중 서버에서 같은 논리 키·기기 작업을 중복 생성하거나 동시에 처리하지 않는다. 외부 전송의 보장 범위는 아래 제안에 대한 확인이 필요하다.
  - [ ] Expo의 `DeviceNotRegistered` 응답을 처리하고 해당 토큰을 안전하게 삭제한다.
  - [ ] 실패를 호출자에게 전파하지 않고 로그와 기기별 이력에 기록한다. 외부 호출은 분리하고 가짜 구현으로 검사한다.
  - [ ] 필요한 배포 환경 설정, Flyway 및 앱 DB 계정 권한을 포함한다. 비밀값은 저장소에 넣지 않는다.

## 왜 필요한가

일정·서류 기한 등 후속 기능이 회원 설정을 존중하면서 푸시를 요청하고 발송 상태를 추적할 공통 경로가 필요하다. Expo 접수와 receipt는 기기 표시 성공을 뜻하지 않는다.

## 할 일 — 파일 단위

- `backend/src/main/java/com/oinkoink/domain/notification/application/`, `domain/`: 후속 기능이 사용할 발송 요청 계약과 종류별 설정 검사, 기기별 작업 생성·처리 및 실패 격리를 구현한다. 논리 키의 충돌 없는 표현과 호출 트랜잭션 경계를 명시한다.
- `backend/src/main/java/com/oinkoink/domain/notification/infrastructure/`: PostgreSQL 고유 제약과 원자적 선점, 만료 복구, Expo 전송·ticket·receipt 조회 및 기기별 상태 기록을 구현한다. 외부 호출 중 DB 잠금을 유지하지 않는다. 발송 직전 설정과 현재 기기 소유·토큰을 확인하며, 무효 응답은 조회 당시 토큰과 소유가 여전히 일치할 때만 삭제한다.
- `backend/src/main/resources/db/migration/`: 회원 삭제 시 발송 관련 데이터 삭제, 기기별 멱등성·상태·시도·receipt 기록 및 backend 계정 권한을 위한 신규 마이그레이션을 추가한다. 기기 해제·재등록에도 중복 방지 이력이 의도치 않게 사라지지 않도록 설계한다.
- `backend/src/main/resources/application.yml`, `infra/deploy/README.md` 및 필요한 배포 설정: Expo 연결·운영 설정과 비밀값 전달 방법을 기록한다. 실제 비밀값은 저장하지 않는다.
- `backend/src/test/java/com/oinkoink/domain/notification/`, `backend/src/test/java/com/oinkoink/support/DbRolePermissionTest.java`: 가짜 제공자와 PostgreSQL을 사용해 설정·다중 기기·중복 요청·동시 선점·실패·복구·receipt·토큰 변경 경합·권한·회원 삭제를 검증한다.
- `backend/docs/notification-design.md`, 관련 ADR 및 `docs/api/notice-analysis-api.md`: 확정된 재시도·보관·계약과 보장 한계를 반영한다. API의 `version`, `type`, 식별자 계약을 유지하고 미확정 정정·취소 종류는 추가하지 않는다.
- `docs/result/backend/S15P31A303-600-push-delivery.md`: 구현 결과와 실제 검증, 남은 위험을 기록한다.

## 검증 — 단계 → 확인 방법

- 단위·통합 → 실제 Expo 없이 가짜 제공자로 성공·실패·응답 유실·receipt·무효 토큰 및 변경된 토큰 보존 확인. 접수 ticket은 15분 후 receipt 조회를 시작하고 Expo의 24시간 보관 한도를 고려한다.
- PostgreSQL 동시성 → 같은 키의 반복·동시 요청과 복수 소비자 선점, 선점 만료 및 정해진 복구 정책을 확인.
- 마이그레이션 → Flyway 적용, backend DB 계정 권한 및 회원 삭제 cascade 확인.
- 전체 검사 → 최신 `origin/develop` 반영 후 `backend`에서 `./gradlew build` (Windows: `.\gradlew.bat build`); Docker/Testcontainers 필요. `git diff --check`와 가독성 검토.
- 실서비스 → 자격 증명과 실기기가 없으면 실발송·기기 표시를 검증하지 못한 사실을 기록한다.

## 하지 않을 것

- 어떤 일정·확인 건을 언제 발송할지 선정하는 후속 스케줄러, 공고 정정·취소 조건, 알림함, 카카오톡 채널 구현.
- Expo 접수 또는 receipt를 기기 수신·표시 성공으로 간주하거나 정확히 한 번 전달을 주장하는 것.

## 확정된 운영 기준

- 사용자가 일시 오류 최대 3회 재시도(1분·5분·15분 간격), 최초 예정 시각부터 24시간 이내 복구, 이력과 중복 방지 키를 회원 삭제까지 유지하는 방안을 확인했다.

## 중복 발송과 외부 응답 유실

티켓은 같은 키를 한 번만 발송한다고 하지만, [Expo FAQ](https://docs.expo.dev/push-notifications/faq/)는 Expo 자체도 드물게 중복 또는 누락이 가능하다고 설명한다. [Expo 발송 가이드](https://docs.expo.dev/push-notifications/sending-notifications/)는 네트워크 오류·429·5xx의 재시도와 ticket ID를 통한 receipt 확인을 권장한다. 공개 발송 API 명세에서 요청 멱등키는 확인되지 않았다. 따라서 ticket 응답을 잃으면 receipt 조회에 필요한 ID도 없어 결과를 확인할 수 없으며, 서버 DB만으로 외부 전송을 정확히 한 번 보장할 수 없다.

**사용자 확인:** DB 고유 제약과 원자적 선점으로 반복 요청·동시 실행에 의한 중복 작업을 막고, 결과 불명도 승인된 횟수와 기간 안에서 재시도한다. 일시 오류와 영구 오류를 구분하고, 접수된 ticket의 receipt 조회 실패는 발송을 반복하지 않고 조회만 재시도한다. 이 방식은 일정 알림 누락을 줄이지만 드물게 중복될 수 있다. 재시도하지 않는 대안도 Expo 자체의 중복 가능성을 없애지는 못하며 응답 유실 시 누락 가능성이 커진다. 티켓의 '한 번만 발송'은 DB 차원의 중복 작업 방지로 해석한다.

계획과 위 보장 범위는 사용자 확인을 받았다.
