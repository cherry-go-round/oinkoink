import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError } from '@/api/client';

import { getAnalysis, getAnnouncementSummary, getRemovedMyTrackName, updateMyTrack } from '../api';
import { getTrackName } from '../labels';
import type { MockAnalysisScenarioKey } from '../mocks';
import type { AnalysisResponse, NoticeSummaryResponse, TrackSelectSheetMode } from '../types';

interface LoadedSummary {
  /** 어떤 요청의 결과인지. 지금 요청과 다르면 아직 불러오는 중이다. */
  requestKey: string;
  summary: NoticeSummaryResponse | null;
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
  if (analysis.assessmentState !== 'JUDGED') {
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
  // A6이 409(정정으로 경로가 사라짐)로 실패한 경로 이름. 판정을 다시 불러온 뒤 '다시 고르기' 시트에 쓴다.
  const unavailableTrackNameRef = useRef<string | null>(null);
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
      .then(([analysis, removedMyTrackName]) => {
        if (isCancelled) {
          return;
        }
        const removedTrackName = removedMyTrackName ?? unavailableTrackNameRef.current;
        unavailableTrackNameRef.current = null;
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

  /**
   * 고른 유형을 내 신청 경로로 저장(A6)하고 화면에 반영한다.
   * 저장이 실패하면 보던 유형을 그대로 두고 알린다. 정정으로 경로가 사라졌으면(409) 판정을 다시 불러 다시 고르게 한다.
   */
  async function applyTrack(trackId: string) {
    const isChange = sheetMode === 'change';
    try {
      await updateMyTrack(noticeId, { trackId });
    } catch (error) {
      // 시트는 화면 위를 덮어 알림이 가려지므로 닫는다. 보던 유형은 바꾸지 않는다.
      setPendingNoMatchTrackId(null);
      setSheetMode(null);
      if (
        error instanceof ApiError &&
        error.status === 409 &&
        error.code === 'TRACK_NOT_AVAILABLE'
      ) {
        const track = analysis?.tracks.find((candidate) => candidate.trackId === trackId);
        unavailableTrackNameRef.current = track ? getTrackName(track) : null;
        reloadAnalysis();
        return;
      }
      setToastMessage('신청 유형을 저장하지 못했어요. 다시 시도해 주세요');
      return;
    }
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
