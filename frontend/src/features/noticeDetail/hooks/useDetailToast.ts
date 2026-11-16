import { useCallback, useState } from 'react';

/**
 * 공고 상세 화면의 토스트 문구. 공고 조회 훅(`useAnnouncementDetail`)의 문구가 먼저이고,
 * 그다음 링크 열기·공유·스크랩·추가 질문·찜·직접 체크·신청 기록 문구 순으로 하나만 보인다.
 */
export function useDetailToast(detailToastMessage: string | null, hideDetailToast: () => void) {
  const [linkErrorMessage, setLinkErrorMessage] = useState<string | null>(null);
  const [shareMessage, setShareMessage] = useState<string | null>(null);
  // 스크랩 저장·해제 실패(-778)
  const [scrapMessage, setScrapMessage] = useState<string | null>(null);
  const [questionMessage, setQuestionMessage] = useState<string | null>(null);
  // 찜 하트·입구 줄 안내(-593)
  const [likeMessage, setLikeMessage] = useState<string | null>(null);
  const [directCheckMessage, setDirectCheckMessage] = useState<string | null>(null);
  // 신청 기록 칩 진행 단계 저장 실패(-803)
  const [recordMessage, setRecordMessage] = useState<string | null>(null);

  const toastMessage =
    detailToastMessage ??
    linkErrorMessage ??
    shareMessage ??
    scrapMessage ??
    questionMessage ??
    likeMessage ??
    directCheckMessage ??
    recordMessage;
  // 토스트는 onHide가 바뀌면 타이머를 다시 거므로 같은 함수를 유지한다.
  const hideToast = useCallback(() => {
    hideDetailToast();
    setLinkErrorMessage(null);
    setShareMessage(null);
    setScrapMessage(null);
    setQuestionMessage(null);
    setLikeMessage(null);
    setDirectCheckMessage(null);
    setRecordMessage(null);
  }, [hideDetailToast]);

  return {
    toastMessage,
    hideToast,
    setLinkErrorMessage,
    setShareMessage,
    setScrapMessage,
    setQuestionMessage,
    setLikeMessage,
    setDirectCheckMessage,
    setRecordMessage,
  };
}
