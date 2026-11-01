import { useCallback, useEffect, useState } from 'react';

import { getAnalysis, getAnnouncementSummary } from '../api';
import type { MockAnalysisScenarioKey } from '../mocks';
import type { AnalysisResponse, AnnouncementSummary } from '../types';

interface LoadedDetail {
  /** 어떤 요청의 결과인지. 지금 요청과 다르면 아직 불러오는 중이다. */
  requestKey: string;
  summary: AnnouncementSummary | null;
  analysis: AnalysisResponse | null;
  error: Error | null;
}

/**
 * 공고 요약과 내 판정을 불러오고, 「내 분석」에서 보는 경로를 관리한다.
 * 보는 경로는 `defaultTrack`에서 시작한다. 경로를 바꿔도 다시 불러오지 않는다.
 */
export function useAnnouncementDetail(noticeId: string, scenario: MockAnalysisScenarioKey) {
  const [reloadCount, setReloadCount] = useState(0);
  const [loaded, setLoaded] = useState<LoadedDetail | null>(null);
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const requestKey = `${noticeId}|${scenario}|${reloadCount}`;

  useEffect(() => {
    let isCancelled = false;

    Promise.all([getAnnouncementSummary(noticeId), getAnalysis(noticeId, scenario)])
      .then(([summary, analysis]) => {
        if (isCancelled) {
          return;
        }
        setLoaded({ requestKey, summary, analysis, error: null });
        setSelectedTrackId(analysis.defaultTrack?.trackId ?? analysis.tracks[0]?.trackId ?? null);
      })
      .catch((error: Error) => {
        if (!isCancelled) {
          setLoaded((previous) => ({
            requestKey,
            summary: previous?.summary ?? null,
            analysis: previous?.analysis ?? null,
            error,
          }));
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [noticeId, scenario, requestKey]);

  const reloadAnalysis = useCallback(() => setReloadCount((count) => count + 1), []);

  const analysis = loaded?.analysis ?? null;
  const selectedTrack = analysis?.tracks.find((track) => track.trackId === selectedTrackId) ?? null;

  return {
    summary: loaded?.summary ?? null,
    analysis,
    isLoading: loaded?.requestKey !== requestKey,
    error: loaded?.requestKey === requestKey ? loaded.error : null,
    selectedTrack,
    setSelectedTrackId,
    reloadAnalysis,
  };
}
