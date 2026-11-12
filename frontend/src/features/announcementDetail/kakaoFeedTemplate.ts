// 공고 카카오톡 공유 메시지(피드 템플릿). 규칙은 FE-BE API 명세 「A14 카카오톡 공유 메시지」(-576)를 따른다.
// SDK를 부르지 않는 순수 모듈이다. 공유는 kakaoShare.ts가 한다.

import type { KakaoFeedTemplate } from '@react-native-kakao/share';

import { getReceiptLine } from '@/features/announcements/receipt';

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
function getNoticeWebUrl(noticeId: string): string {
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
