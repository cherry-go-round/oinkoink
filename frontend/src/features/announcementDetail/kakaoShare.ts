// 공고 카카오톡 공유(FE -564). 규칙은 FE-BE API 명세 「A14 카카오톡 공유 메시지」(-576)를 따른다.
// 새 API 없이 공고 상세가 이미 받은 A14 요약으로 피드 템플릿을 만든다.
// 공유는 카카오 SDK 네이티브 모듈이 있는 앱(APK·개발 빌드)에서만 된다. 웹·Expo Go는 공유하지 않는다.

import type { KakaoFeedTemplate } from '@react-native-kakao/share';

import { getReceiptLine } from '@/features/announcements/receipt';
import { canUseKakaoSdk, initializeKakaoSdk } from '@/features/auth/kakaoAuthorization';

import type { NoticeSummaryResponse } from './types';

/** 웹 공고 상세 주소의 기준. 앱이 없거나 PC 카카오톡에서 누르면 이 웹으로 간다. */
const WEB_BASE_URL = 'https://oinkoink.kr';

/**
 * 카드 위 그림. 모든 공고가 같은 한 장을 쓴다(공고 이미지 없음).
 * 파일은 frontend/public/share/kakao-card.png이고 웹 배포로 이 주소가 된다(Figma FUT-16 시안 「카드 그림 A 3:2」).
 */
const SHARE_IMAGE = {
  url: `${WEB_BASE_URL}/share/kakao-card.png`,
  width: 800,
  height: 534,
} as const;

const SHARE_BUTTON_TITLE = '공고 보러 가기';

/** 공고 상세 웹 주소. */
export function getNoticeWebUrl(noticeId: string): string {
  return `${WEB_BASE_URL}/announcements/${encodeURIComponent(noticeId)}`;
}

/**
 * A14 요약으로 카카오톡 피드 메시지를 만든다.
 * 설명은 공고 카드와 같은 접수일 문구다. 끝날짜가 없으면 마감일을 쓰지 않는다(예: 「접수일 2026.11.10 ~」).
 * 버튼을 누르면 앱이 있는 Android 카카오톡은 `noticeId` 실행 파라미터로 앱을 열고, 그 밖에는 웹 주소로 간다.
 */
export function createNoticeFeedTemplate(summary: NoticeSummaryResponse): KakaoFeedTemplate {
  const webUrl = getNoticeWebUrl(summary.noticeId);
  const link = {
    webUrl,
    mobileWebUrl: webUrl,
    androidExecutionParams: { noticeId: summary.noticeId },
  };
  return {
    content: {
      title: summary.title,
      description: getReceiptLine(summary.receipt),
      imageUrl: SHARE_IMAGE.url,
      imageWidth: SHARE_IMAGE.width,
      imageHeight: SHARE_IMAGE.height,
      link,
    },
    buttons: [{ title: SHARE_BUTTON_TITLE, link }],
  };
}

/** 공유 결과. 웹·Expo Go처럼 카카오 SDK가 없으면 공유하지 않고 'unsupported'. */
export type KakaoShareResult = 'shared' | 'unsupported';

/**
 * 카카오톡 공유 화면을 연다. 카카오톡이 없으면 SDK가 웹 공유 화면으로 연다.
 * 공유 대상 고르기·전송은 카카오 화면에서 하므로, 'shared'는 공유 화면을 띄웠다는 뜻이다.
 */
export async function shareNoticeToKakaoTalk(
  summary: NoticeSummaryResponse,
): Promise<KakaoShareResult> {
  if (!canUseKakaoSdk()) {
    return 'unsupported';
  }
  await initializeKakaoSdk();
  // 네이티브 모듈이 없는 환경에서 화면이 깨지지 않게 쓸 때만 불러온다.
  const { shareFeedTemplate } = await import('@react-native-kakao/share');
  await shareFeedTemplate({ template: createNoticeFeedTemplate(summary) });
  return 'shared';
}
