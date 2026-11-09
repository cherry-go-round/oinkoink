import { logoutSession } from './logoutSession';

describe('logoutSession', () => {
  it('서버 폐기 성공 후 기기의 토큰을 지운다', async () => {
    const steps: string[] = [];
    await logoutSession(
      'refresh',
      async (token) => {
        steps.push(`서버:${token}`);
      },
      async () => {
        steps.push('refresh 삭제');
      },
      () => {
        steps.push('access 삭제');
      },
    );
    expect(steps).toEqual(['서버:refresh', 'refresh 삭제', 'access 삭제']);
  });

  it('서버가 실패하면 재시도를 위해 기기 토큰을 보존한다', async () => {
    const removeRefresh = jest.fn();
    const removeAccess = jest.fn();
    await expect(
      logoutSession(
        'refresh',
        async () => {
          throw new Error('offline');
        },
        removeRefresh,
        removeAccess,
      ),
    ).rejects.toThrow('offline');
    expect(removeRefresh).not.toHaveBeenCalled();
    expect(removeAccess).not.toHaveBeenCalled();
  });

  it('기기 토큰 삭제가 실패하면 access 토큰을 유지하고 오류를 알린다', async () => {
    const removeAccess = jest.fn();
    await expect(
      logoutSession(
        'refresh',
        async () => {},
        async () => {
          throw new Error('storage');
        },
        removeAccess,
      ),
    ).rejects.toThrow('storage');
    expect(removeAccess).not.toHaveBeenCalled();
  });
});
