import { getKakaoCallbackTarget } from './kakaoCallbackTarget';

describe('getKakaoCallbackTarget', () => {
  it('state에 앱 주소가 있으면 그 주소에 쿼리를 그대로 붙여 앱으로 넘긴다', () => {
    const query = '?code=abc&state=1f2e.eodisalka://auth/kakao/callback';

    expect(getKakaoCallbackTarget(query)).toEqual({
      kind: 'app',
      url: `eodisalka://auth/kakao/callback${query}`,
    });
  });

  it('동의를 취소해 code 대신 error가 와도 앱으로 넘긴다', () => {
    const query = '?error=access_denied&state=1f2e.eodisalka://auth/kakao/callback';

    expect(getKakaoCallbackTarget(query)).toEqual({
      kind: 'app',
      url: `eodisalka://auth/kakao/callback${query}`,
    });
  });

  it('state에 앱 주소가 없으면 웹 팝업 로그인이다', () => {
    expect(getKakaoCallbackTarget('?code=abc&state=1f2e')).toEqual({ kind: 'webPopup' });
  });

  it('state가 없어도 웹 팝업 로그인으로 본다', () => {
    expect(getKakaoCallbackTarget('')).toEqual({ kind: 'webPopup' });
    expect(getKakaoCallbackTarget('?code=abc')).toEqual({ kind: 'webPopup' });
  });

  it('허용하지 않은 주소로는 넘기지 않는다', () => {
    expect(getKakaoCallbackTarget('?code=abc&state=1f2e.https://example.com/steal')).toEqual({
      kind: 'invalid',
    });
  });
});
