# ADR 0018: 푸시 발송 경로

- 상태: Accepted
- 날짜: 2026-11-09
- 관련 티켓: [S15P31A303-597](https://ssafy.atlassian.net/browse/S15P31A303-597)
- 대체 관계: 없음

## 배경

앱은 Expo 기반이고 FE 토큰 연동 티켓은 `expo-notifications`를 사용한다. 서버에서 Android와 iOS로 알림을 전달할 경로가 필요하다. 현재 저장소에는 해당 라이브러리와 푸시 발송 구현이 없다.

## 결정

Expo Push Service를 사용한다. 앱이 Expo 푸시 토큰을 등록하고 서버는 Expo API로 전송한다. Expo가 FCM 또는 APNs로 전달한다. 전송 접수와 기기 수신은 구분한다.

## 검토한 대안과 이유

- Expo Push Service: 기존 Expo 앱과 FE 작업 방향에 맞고 플랫폼별 전송 경로를 하나로 다룬다. 다만 Expo 서비스에 의존하며 토큰·티켓·receipt 처리와 재시도가 필요하다.
- FCM 직접 호출: Expo 중개를 제거하고 플랫폼별 기능을 세밀하게 제어할 수 있다. 클라이언트의 네이티브 토큰·자격 증명과 플랫폼별 설정을 다뤄야 한다. iOS 전달은 APNs를 거친다.

## 결과

- Expo 전송 성공 receipt는 FCM/APNs 인계 결과이지 기기 표시나 사용자 수신을 보장하지 않는다. 네트워크 타임아웃은 처리 결과가 불명확할 수 있어 재시도 시 중복 가능성이 있다.
- Expo는 별도 서비스 의존성과 전송 제한을 추가한다. payload에는 화면 이동에 필요한 최소 정보만 넣는다.
- Expo Push Service의 알림 전송 자체는 현재 무료이고 프로젝트당 초당 600건 제한이 있다. EAS 빌드 및 Apple 개발자 계정 등은 별도 비용이 발생할 수 있다.
- Android FCM 및 iOS APNs 자격 증명, 실기기 테스트와 운영 중 실패·무효 토큰 처리는 후속 구현에서 필요하다.

## 재검토 조건

Expo 서비스 의존성·전송 한도·기능 또는 운영 요구가 적합하지 않거나 FE의 푸시 기술이 달라지면 다시 비교한다.

## 참고 자료

- [Expo: 발송 API](https://docs.expo.dev/push-notifications/sending-notifications/)
- [Expo: 전달 보장 및 운영 FAQ](https://docs.expo.dev/push-notifications/faq/)
- [Firebase: FCM 아키텍처](https://firebase.google.com/docs/cloud-messaging/fcm-architecture)
