// 내 정보 조회·저장. 화면 구현(-218)이라 mock으로 동작하고, 실제 연결은 -323에서 한다.

import { requestApi } from '@/api/client';
import { isMockApi } from '@/api/config';

import { getMockMyProfile } from './mocks';
import type { MyProfile, SaveProfileSectionRequest } from './types';

/** 내 프로필(U3). mock 모드에서는 내 정보 예시를 돌려준다. */
export async function getMyProfile(): Promise<MyProfile> {
  return isMockApi ? getMockMyProfile() : requestApi<MyProfile>('GET', '/members/me/profile');
}

/** 영역 하나를 저장한다. 경로는 -244 계약 전 mock 전용 가정이다. 수정 화면은 mock에서만 열린다. */
export async function saveProfileSection(
  step: number,
  request: SaveProfileSectionRequest,
): Promise<void> {
  await requestApi<MyProfile>('PUT', `/members/me/profile/steps/${step}`, { body: request });
}
