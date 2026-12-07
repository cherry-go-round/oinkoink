// 공고 카카오톡 공유(FE -564). 규칙은 FE-BE API 명세 「A14 카카오톡 공유 메시지」(-576)를 따른다.
// 새 API 없이 공고 상세가 이미 받은 A14 요약으로 피드 템플릿을 만든다.
// 공유는 카카오 SDK 네이티브 모듈이 있는 앱(APK·개발 빌드)에서만 된다. 웹·Expo Go는 공유하지 않는다.

import { webBaseUrl } from '@/api/config';
import { canUseKakaoSdk, initializeKakaoSdk } from '@/features/auth/kakaoAuthorization';

import { createNoticeFeedTemplate } from './kakaoFeedTemplate';
import type { NoticeSummaryResponse } from './types';

/** 공유 결과. 웹·Expo Go처럼 카카오 SDK가 없으면 공유하지 않고 'unsupported'. */
export type KakaoShareResult = 'shared' | 'unsupported';

/**
 * 카카오톡 공유 화면을 연다. 카카오톡이 없으면 SDK가 웹 공유 화면으로 연다.
 * 공유 대상 고르기·전송은 카카오 화면에서 하므로, 'shared'는 공유 화면을 띄웠다는 뜻이다.
 */
export async function shareNoticeToKakaoTalk(
  summary: NoticeSummaryResponse,
): Promise<KakaoShareResult> {
  if (!webBaseUrl || !canUseKakaoSdk()) {
    return 'unsupported';
  }
  await initializeKakaoSdk();
  // 네이티브 모듈이 없는 환경에서 화면이 깨지지 않게 쓸 때만 불러온다.
  const { shareFeedTemplate } = await import('@react-native-kakao/share');
  await shareFeedTemplate({ template: createNoticeFeedTemplate(summary, webBaseUrl) });
  return 'shared';
}
