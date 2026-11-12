import * as Crypto from 'expo-crypto';

import { getStoredValue, setStoredValue } from '@/storage/deviceStorage';

import { getInstallationId } from './installationId';

jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));
jest.mock('@/storage/deviceStorage', () => ({
  getStoredValue: jest.fn(),
  setStoredValue: jest.fn(),
}));

const mockedGetStoredValue = jest.mocked(getStoredValue);
const mockedSetStoredValue = jest.mocked(setStoredValue);
const mockedRandomUUID = jest.mocked(Crypto.randomUUID);

describe('getInstallationId', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('저장해 둔 id가 있으면 그대로 쓴다', async () => {
    mockedGetStoredValue.mockResolvedValue('saved-id');

    await expect(getInstallationId()).resolves.toBe('saved-id');
    expect(mockedRandomUUID).not.toHaveBeenCalled();
    expect(mockedSetStoredValue).not.toHaveBeenCalled();
  });

  it('없으면 새로 만들어 저장한다', async () => {
    mockedGetStoredValue.mockResolvedValue(null);
    mockedRandomUUID.mockReturnValue('11111111-2222-4333-8444-555555555555');

    await expect(getInstallationId()).resolves.toBe('11111111-2222-4333-8444-555555555555');
    expect(mockedSetStoredValue).toHaveBeenCalledWith(
      'notification.installation-id.v1',
      '11111111-2222-4333-8444-555555555555',
    );
  });
});
