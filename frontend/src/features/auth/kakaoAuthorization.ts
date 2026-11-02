// 카카오 인가 단계. 이 티켓에서는 브라우저를 열지 않고 목 시나리오 이름을 인가 코드로 돌려준다.
// TODO(S15P31A303-322): GET /auth/kakao/authorize-url로 주소를 받아 WebBrowser.openAuthSessionAsync로 열고,
//   콜백(https://oinkoink.kr/auth/kakao/callback)이 앱으로 넘겨준 code를 돌려준다. 사용자가 닫으면 null.

import type { MockLoginScenarioKey } from './mocks';

/** 카카오 인가 코드를 받는다. 사용자가 카카오 화면을 닫으면 null. */
export async function requestKakaoAuthorizationCode(
  mockScenario: MockLoginScenarioKey,
): Promise<string | null> {
  return mockScenario;
}
