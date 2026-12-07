// 공고 카카오톡 공유 메시지(피드 템플릿). 규칙은 FE-BE API 명세 「A14 카카오톡 공유 메시지」(-576)를 따른다.
// SDK를 부르지 않는 순수 모듈이다. 공유는 kakaoShare.ts가 한다.

import type { KakaoFeedTemplate } from '@react-native-kakao/share';

import { getReceiptLine } from '@/features/notice/receipt';

import type { NoticeSummaryResponse } from './types';

const SHARE_BUTTON_TITLE = '공고 보러 가기';

/**
 * A14 요약으로 카카오톡 피드 메시지를 만든다.
 * 설명은 공고 카드와 같은 접수일 문구다. 끝날짜가 없으면 마감일을 쓰지 않는다(예: 「접수일 2026.11.10 ~」).
 * 버튼을 누르면 앱이 있는 Android 카카오톡은 `noticeId` 실행 파라미터로 앱을 열고, 그 밖에는 웹 주소로 간다.
 */
export function createNoticeFeedTemplate(
  summary: NoticeSummaryResponse,
  webBaseUrl: string,
): KakaoFeedTemplate {
  const webUrl = `${webBaseUrl}/announcements/${encodeURIComponent(summary.noticeId)}`;
  const link = {
    webUrl,
    mobileWebUrl: webUrl,
    androidExecutionParams: { noticeId: summary.noticeId },
  };
  return {
    content: {
      title: summary.title,
      description: getReceiptLine(summary.receipt),
      imageUrl: `${webBaseUrl}/share/kakao-card.png`,
      imageWidth: 800,
      imageHeight: 534,
      link,
    },
    buttons: [{ title: SHARE_BUTTON_TITLE, link }],
  };
}
