import { useCallback, useEffect, useState } from 'react';

import { getAnalysis, getAnnouncementSummary, getRemovedMyTrackName, updateMyTrack } from '../api';
import type { MockAnalysisScenarioKey } from '../mocks';
import type { AnalysisResponse, AnnouncementSummary, TrackSelectSheetMode } from '../types';

interface LoadedSummary {
  /** 어떤 요청의 결과인지. 지금 요청과 다르면 아직 불러오는 중이다. */
  requestKey: string;
  summary: AnnouncementSummary | null;
  error: Error | null;
}

interface LoadedAnalysis {
  requestKey: string;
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
 * 요약과 판정은 따로 불러, 판정 요청이 실패해도 공고 요약은 그대로 보인다(COM-04).
 * 보는 유형은 `defaultTrack`에서 시작한다. 유형을 바꿔도 다시 불러오지 않는다.
 */
export function useAnnouncementDetail(noticeId: string, scenario: MockAnalysisScenarioKey) {
  const [summaryReloadCount, setSummaryReloadCount] = useState(0);
  const [analysisReloadCount, setAnalysisReloadCount] = useState(0);
  const [loadedSummary, setLoadedSummary] = useState<LoadedSummary | null>(null);
  const [loadedAnalysis, setLoadedAnalysis] = useState<LoadedAnalysis | null>(null);
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const [sheetMode, setSheetMode] = useState<TrackSelectSheetMode | null>(null);
  const [pendingNoMatchTrackId, setPendingNoMatchTrackId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const summaryKey = `${noticeId}|${summaryReloadCount}`;
  const analysisKey = `${noticeId}|${scenario}|${analysisReloadCount}`;

  useEffect(() => {
    let isCancelled = false;
    getAnnouncementSummary(noticeId)
      .then((summary) => {
        if (!isCancelled) {
          setLoadedSummary({ requestKey: summaryKey, summary, error: null });
        }
      })
      .catch((error: Error) => {
        if (!isCancelled) {
          setLoadedSummary({ requestKey: summaryKey, summary: null, error });
        }
      });
    return () => {
      isCancelled = true;
    };
  }, [noticeId, summaryKey]);

  useEffect(() => {
    let isCancelled = false;
    Promise.all([getAnalysis(noticeId, scenario), getRemovedMyTrackName(noticeId, scenario)])
      .then(([analysis, removedTrackName]) => {
        if (isCancelled) {
          return;
        }
        setLoadedAnalysis({ requestKey: analysisKey, analysis, removedTrackName, error: null });
        setSelectedTrackId(analysis.defaultTrack?.trackId ?? analysis.tracks[0]?.trackId ?? null);
        setSheetMode(getInitialSheetMode(analysis, removedTrackName));
      })
      .catch((error: Error) => {
        // 판정 요청이 실패하면 이전 판정 결과를 대신 보여 주지 않는다(COM-04).
        if (!isCancelled) {
          setLoadedAnalysis({
            requestKey: analysisKey,
            analysis: null,
            removedTrackName: null,
            error,
          });
        }
      });
    return () => {
      isCancelled = true;
    };
  }, [noticeId, scenario, analysisKey]);

  const currentSummary = loadedSummary?.requestKey === summaryKey ? loadedSummary : null;
  const currentAnalysis = loadedAnalysis?.requestKey === analysisKey ? loadedAnalysis : null;
  // 다시 부르는 동안에는 이전 요약을 그대로 둔다. 판정은 다시 부르는 동안 비운다.
  const summary = loadedSummary?.summary ?? null;
  const analysis = currentAnalysis?.analysis ?? null;
  const selectedTrack = analysis?.tracks.find((track) => track.trackId === selectedTrackId) ?? null;

  const reloadSummary = useCallback(() => setSummaryReloadCount((count) => count + 1), []);
  const reloadAnalysis = useCallback(() => setAnalysisReloadCount((count) => count + 1), []);
  const hideToast = useCallback(() => setToastMessage(null), []);

  async function applyTrack(trackId: string) {
    const isChange = sheetMode === 'change';
    // TODO(S15P31A303-326): 실패하면 지정을 되돌리고 오류를 알린다.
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
    summary,
    isSummaryLoading: currentSummary === null,
    summaryError: currentSummary?.error ?? null,
    analysis,
    isAnalysisLoading: currentAnalysis === null,
    analysisError: currentAnalysis?.error ?? null,
    removedTrackName: currentAnalysis?.removedTrackName ?? null,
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
    reloadSummary,
    reloadAnalysis,
  };
}
