import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError } from '@/api/client';
import { noticeKeys } from '@/features/announcements/queryKeys';

import { getAnalysis, getAnnouncementSummary, getRemovedMyTrackName, updateMyTrack } from '../api';
import { findPreferredTrack } from '../filterContext';
import { getTrackName } from '../labels';
import type { MockAnalysisScenarioKey } from '../mocks';
import { noticeDetailKeys } from '../queryKeys';
import type { AnalysisResponse, ApplicantType, TrackSelectSheetMode } from '../types';

interface AnalysisResult {
  analysis: AnalysisResponse;
  /** 정정으로 없어진 내 유형의 이름(목 데이터로만 있음) */
  removedMyTrackName: string | null;
}

/** 보는 유형과 처음 1회 팝업을 어느 판정으로 정했는지. */
interface TrackInit {
  scenario: MockAnalysisScenarioKey;
  /** 이 시각 뒤에 받은 판정으로 정한다. reloadAnalysis가 앞서 받아 둔 판정을 쓰지 않게 한다. */
  requestedAt: number;
  isDone: boolean;
}

/**
 * A1 판정을 다시 부를 간격(ms). 공고 쪽이 분석·정정 반영 중(`UPDATING`)이면 BE가 준 `retryAfterSeconds` 뒤에
 * 다시 부르고, 그 밖에는 멈춘다(-556). 표시는 -215 몫이다.
 */
export function getAnalysisRefetchInterval(analysis: AnalysisResponse | undefined): number | false {
  if (analysis?.assessmentState !== 'UPDATING' || !analysis.retryAfterSeconds) {
    return false;
  }
  return analysis.retryAfterSeconds * 1000;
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
 * 보는 유형은 그 공고의 판정을 처음 받았을 때 `defaultTrack`에서 시작한다. 유형을 바꿔도 다시 불러오지 않는다.
 * 앱 복귀 등으로 판정을 뒤에서 다시 받으면 보던 유형을 그대로 두고, 그 유형이 없어졌을 때만 기본 유형으로 돌린다.
 * 공고 목록에서 신청대상을 골라 들어오면(preferredApplicantTypes) 그 신청대상에 맞는 유형 중 결과가 가장 좋은 유형으로
 * 시작하고 처음 1회 팝업은 띄우지 않는다(-327). 맞는 유형이 없으면 위와 같다.
 */
export function useAnnouncementDetail(
  noticeId: string,
  scenario: MockAnalysisScenarioKey,
  preferredApplicantTypes: readonly ApplicantType[] = [],
) {
  const queryClient = useQueryClient();
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const [removedTrackName, setRemovedTrackName] = useState<string | null>(null);
  const [sheetMode, setSheetMode] = useState<TrackSelectSheetMode | null>(null);
  const [pendingNoMatchTrackId, setPendingNoMatchTrackId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  // A6이 409(정정으로 경로가 사라짐)로 실패한 경로 이름. 판정을 다시 불러온 뒤 '다시 고르기' 시트에 쓴다.
  const unavailableTrackNameRef = useRef<string | null>(null);
  const trackInitRef = useRef<TrackInit>({ scenario, requestedAt: 0, isDone: false });

  const summaryQuery = useQuery({
    queryKey: noticeDetailKeys.summary(noticeId),
    queryFn: () => getAnnouncementSummary(noticeId),
  });
  const analysisQuery = useQuery({
    queryKey: noticeDetailKeys.analysis(noticeId, scenario),
    queryFn: async (): Promise<AnalysisResult> => {
      const [analysis, removedMyTrackName] = await Promise.all([
        getAnalysis(noticeId, scenario),
        getRemovedMyTrackName(noticeId, scenario),
      ]);
      return { analysis, removedMyTrackName };
    },
    refetchInterval: (query) => getAnalysisRefetchInterval(query.state.data?.analysis),
  });
  const myTrackMutation = useMutation({
    mutationFn: (trackId: string) => updateMyTrack(noticeId, { trackId }),
    // 내 신청 유형이 바뀌면 판정을 다시 해야 해서 목록 카드의 판정 배지도 바뀔 수 있다(명세 A6).
    onSuccess: () => queryClient.invalidateQueries({ queryKey: noticeKeys.all }),
  });

  // 판정 요청이 실패하면 이전 판정 결과를 대신 보여 주지 않는다(COM-04).
  const analysisResult = analysisQuery.isError ? null : (analysisQuery.data ?? null);
  const analysisUpdatedAt = analysisQuery.dataUpdatedAt;
  // 다시 들어오면 캐시에 남은 예전 판정이 먼저 온다. 보는 유형은 이 화면이 열린 뒤 받은 판정으로만 정한다(-326).
  const isAnalysisFetchedAfterMount = analysisQuery.isFetchedAfterMount;
  // 배열은 렌더마다 새로 만들어지므로 내용으로만 비교한다.
  const preferredKey = preferredApplicantTypes.join(',');

  useEffect(() => {
    if (trackInitRef.current.scenario !== scenario) {
      trackInitRef.current = { scenario, requestedAt: 0, isDone: false };
    }
    if (!analysisResult) {
      return;
    }
    const trackInit = trackInitRef.current;
    const { analysis } = analysisResult;
    const defaultTrackId = analysis.defaultTrack?.trackId ?? analysis.tracks[0]?.trackId ?? null;
    if (!trackInit.isDone) {
      if (!isAnalysisFetchedAfterMount || analysisUpdatedAt < trackInit.requestedAt) {
        return;
      }
      const nextRemovedTrackName =
        analysisResult.removedMyTrackName ?? unavailableTrackNameRef.current;
      unavailableTrackNameRef.current = null;
      trackInit.isDone = true;
      setRemovedTrackName(nextRemovedTrackName);
      const preferredTrack = findPreferredTrack(
        analysis.tracks,
        preferredKey === '' ? [] : (preferredKey.split(',') as ApplicantType[]),
      );
      if (preferredTrack) {
        // 목록에서 고른 유형으로 바로 보여 준다. 정정으로 내 유형이 없어졌으면 다시 고르기는 그대로 띄운다.
        setSelectedTrackId(preferredTrack.trackId);
        setSheetMode(nextRemovedTrackName ? 'repick' : null);
      } else {
        setSelectedTrackId(defaultTrackId);
        setSheetMode(getInitialSheetMode(analysis, nextRemovedTrackName));
      }
      return;
    }
    setSelectedTrackId((trackId) =>
      analysis.tracks.some((track) => track.trackId === trackId) ? trackId : defaultTrackId,
    );
  }, [analysisResult, analysisUpdatedAt, isAnalysisFetchedAfterMount, scenario, preferredKey]);

  // 다시 부르는 동안에는 이전 요약을 그대로 둔다. 실패하면 비운다.
  const summary = summaryQuery.isError ? null : (summaryQuery.data ?? null);
  const summaryError = summaryQuery.isFetching ? null : summaryQuery.error;
  const analysis = analysisResult?.analysis ?? null;
  const analysisError = analysisQuery.isFetching ? null : analysisQuery.error;
  const selectedTrack = analysis?.tracks.find((track) => track.trackId === selectedTrackId) ?? null;

  const { refetch: refetchSummary } = summaryQuery;
  const reloadSummary = useCallback(() => {
    refetchSummary();
  }, [refetchSummary]);
  // 판정은 받아 둔 값을 비우고 다시 부른다. 받은 뒤 보는 유형과 팝업을 다시 정한다.
  const reloadAnalysis = useCallback(() => {
    trackInitRef.current = { scenario, requestedAt: Date.now(), isDone: false };
    queryClient.resetQueries({
      queryKey: noticeDetailKeys.analysis(noticeId, scenario),
      exact: true,
    });
  }, [queryClient, noticeId, scenario]);
  const hideToast = useCallback(() => setToastMessage(null), []);

  /**
   * 고른 유형을 내 신청 경로로 저장(A6)하고 화면에 반영한다.
   * 저장이 실패하면 보던 유형을 그대로 두고 알린다. 정정으로 경로가 사라졌으면(409) 판정을 다시 불러 다시 고르게 한다.
   */
  async function applyTrack(trackId: string) {
    const isChange = sheetMode === 'change';
    try {
      await myTrackMutation.mutateAsync(trackId);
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
    isSummaryLoading: summaryQuery.isPending || summaryQuery.isFetching,
    summaryError,
    analysis,
    isAnalysisLoading: analysis === null && analysisError === null,
    analysisError,
    removedTrackName: analysis ? removedTrackName : null,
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
