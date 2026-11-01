import { useCallback, useEffect, useState } from 'react';

import { getAnalysis, getAnnouncementSummary, getRemovedMyTrackName, updateMyTrack } from '../api';
import type { MockAnalysisScenarioKey } from '../mocks';
import type { AnalysisResponse, AnnouncementSummary, TrackSelectSheetMode } from '../types';

interface LoadedDetail {
  /** 어떤 요청의 결과인지. 지금 요청과 다르면 아직 불러오는 중이다. */
  requestKey: string;
  summary: AnnouncementSummary | null;
  analysis: AnalysisResponse | null;
  removedTrackName: string | null;
  error: Error | null;
}

// 처음 1회 팝업 조건: 신청 가능한 유형이 2개 이상이고 내가 고른 유형이 없을 때.
function getInitialSheetMode(
  analysis: AnalysisResponse,
  removedTrackName: string | null,
): TrackSelectSheetMode | null {
  if (analysis.judgmentState !== 'READY') {
    return null;
  }
  if (removedTrackName) {
    return 'repick';
  }
  const eligibleCount = analysis.tracks.filter((track) => track.result === 'ELIGIBLE').length;
  return eligibleCount >= 2 && analysis.defaultTrack?.source !== 'MY_TRACK' ? 'first' : null;
}

/**
 * 공고 요약과 내 판정을 불러오고, 「내 분석」에서 보는 신청 유형을 관리한다.
 * 보는 유형은 `defaultTrack`에서 시작한다. 유형을 바꿔도 다시 불러오지 않는다.
 */
export function useAnnouncementDetail(noticeId: string, scenario: MockAnalysisScenarioKey) {
  const [reloadCount, setReloadCount] = useState(0);
  const [loaded, setLoaded] = useState<LoadedDetail | null>(null);
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const [sheetMode, setSheetMode] = useState<TrackSelectSheetMode | null>(null);
  const [pendingNoMatchTrackId, setPendingNoMatchTrackId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const requestKey = `${noticeId}|${scenario}|${reloadCount}`;

  useEffect(() => {
    let isCancelled = false;

    Promise.all([
      getAnnouncementSummary(noticeId),
      getAnalysis(noticeId, scenario),
      getRemovedMyTrackName(noticeId, scenario),
    ])
      .then(([summary, analysis, removedTrackName]) => {
        if (isCancelled) {
          return;
        }
        setLoaded({ requestKey, summary, analysis, removedTrackName, error: null });
        setSelectedTrackId(analysis.defaultTrack?.trackId ?? analysis.tracks[0]?.trackId ?? null);
        setSheetMode(getInitialSheetMode(analysis, removedTrackName));
      })
      .catch((error: Error) => {
        if (!isCancelled) {
          setLoaded((previous) => ({
            requestKey,
            summary: previous?.summary ?? null,
            analysis: previous?.analysis ?? null,
            removedTrackName: null,
            error,
          }));
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [noticeId, scenario, requestKey]);

  const analysis = loaded?.analysis ?? null;
  const selectedTrack = analysis?.tracks.find((track) => track.trackId === selectedTrackId) ?? null;

  const reloadAnalysis = useCallback(() => setReloadCount((count) => count + 1), []);
  const hideToast = useCallback(() => setToastMessage(null), []);

  async function applyTrack(trackId: string) {
    const isChange = sheetMode === 'change';
    // TODO(S15P31A303-179): 실패하면 지정을 되돌리고 오류를 알린다.
    await updateMyTrack(noticeId, { trackId });
    setSelectedTrackId(trackId);
    setSheetMode(null);
    setPendingNoMatchTrackId(null);
    if (isChange) {
      setToastMessage('신청 유형을 변경했어요');
    }
  }

  /** 시트에서 고른 유형을 적용한다. 해당 아님 유형이면 확인 창을 먼저 띄운다. */
  function selectTrack(trackId: string) {
    const track = analysis?.tracks.find((candidate) => candidate.trackId === trackId);
    if (track?.idStatus === 'NO_MATCH') {
      setPendingNoMatchTrackId(trackId);
      return;
    }
    applyTrack(trackId);
  }

  function confirmNoMatchTrack() {
    if (pendingNoMatchTrackId) {
      applyTrack(pendingNoMatchTrackId);
    }
  }

  return {
    summary: loaded?.summary ?? null,
    analysis,
    isLoading: loaded?.requestKey !== requestKey,
    error: loaded?.requestKey === requestKey ? loaded.error : null,
    removedTrackName: loaded?.removedTrackName ?? null,
    selectedTrack,
    sheetMode,
    openChangeSheet: () => setSheetMode('change'),
    closeSheet: () => setSheetMode(null),
    selectTrack,
    pendingNoMatchTrack:
      analysis?.tracks.find((track) => track.trackId === pendingNoMatchTrackId) ?? null,
    confirmNoMatchTrack,
    cancelNoMatchTrack: () => setPendingNoMatchTrackId(null),
    toastMessage,
    hideToast,
    reloadAnalysis,
  };
}
