// 내 정보 조회(U3)·영역 저장(-244, 추가 질문 칸은 -517).

import { requestApi } from '@/api/client';
import { isMockApi } from '@/api/config';

import { getMockMyProfile } from './mocks';
import type { MyProfile, SaveProfileSectionRequest } from './types';

/** 내 프로필(U3). mock 모드에서는 내 정보 예시를 돌려준다. */
export async function getMyProfile(): Promise<MyProfile> {
  return isMockApi ? getMockMyProfile() : requestApi<MyProfile>('GET', '/members/me/profile');
}

/** 영역 하나를 저장한다. 온보딩 칸과 그 영역에서 고친 추가 질문 칸을 함께 보낸다. */
export async function saveProfileSection(
  step: number,
  request: SaveProfileSectionRequest,
): Promise<void> {
  await requestApi<MyProfile>('PUT', `/members/me/profile/steps/${step}`, { body: request });
}
