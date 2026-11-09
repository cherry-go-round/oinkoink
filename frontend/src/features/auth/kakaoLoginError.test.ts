import { isKakaoLoginCancelled } from './kakaoLoginError';

describe('isKakaoLoginCancelled', () => {
  it('카카오톡·카카오계정 화면을 닫으면 취소다', () => {
    expect(isKakaoLoginCancelled({ code: 'Cancelled' })).toBe(true);
  });

  it('동의 화면에서 취소하면 취소다', () => {
    expect(isKakaoLoginCancelled({ code: 'AccessDenied' })).toBe(true);
  });

  it('그 밖의 SDK 오류는 취소가 아니다', () => {
    expect(isKakaoLoginCancelled({ code: 'Misconfigured' })).toBe(false);
    expect(isKakaoLoginCancelled(new Error('network'))).toBe(false);
    expect(isKakaoLoginCancelled(null)).toBe(false);
  });
});
