import { getAnnouncementPath, getNoticeIdFromKakaoLink } from './sharedNoticeLink';

describe('getNoticeIdFromKakaoLink', () => {
  it('카카오톡 공유 링크에서 공고 id를 꺼낸다', () => {
    expect(
      getNoticeIdFromKakaoLink(
        'kakaof5c601b2985730b2776c4c240d6312bd://kakaolink?noticeId=abc-123',
      ),
    ).toBe('abc-123');
  });

  it('다른 파라미터와 섞여 있어도 공고 id를 꺼낸다', () => {
    expect(getNoticeIdFromKakaoLink('kakao1234://kakaolink?foo=1&noticeId=a%2Fb&bar=2')).toBe(
      'a/b',
    );
  });

  it.each(['kakaolink?noticeId=abc', '/kakaolink?noticeId=abc'])(
    '경로만 넘어와도 공고 id를 꺼낸다: %s',
    (url) => {
      expect(getNoticeIdFromKakaoLink(url)).toBe('abc');
    },
  );

  it('공유 링크인데 공고 id가 없으면 빈 문자열', () => {
    expect(getNoticeIdFromKakaoLink('kakao1234://kakaolink')).toBe('');
  });

  it.each([
    'eodisalka://auth/kakao/callback?code=1',
    'eodisalka://announcements/abc',
    '/announcements/abc?noticeId=abc',
  ])('공유 링크가 아니면 null: %s', (url) => {
    expect(getNoticeIdFromKakaoLink(url)).toBeNull();
  });
});

describe('getAnnouncementPath', () => {
  it('공고 상세 화면 주소를 만든다', () => {
    expect(getAnnouncementPath('abc-123')).toBe('/announcements/abc-123');
  });
});
