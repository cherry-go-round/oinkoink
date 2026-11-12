import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { getStoredValue, setStoredValue } from '@/storage/deviceStorage';
import { decodeInterestRegions, encodeInterestRegions } from '@/utils/region/interestRegions';
import type { InterestRegion } from '@/utils/region/types';

const INTEREST_REGIONS_KEY = 'home.interest-regions.v1';

export interface InterestRegionsState {
  /** 기기에 저장된 관심 지역. 읽는 중이거나 읽지 못했으면 null */
  regions: InterestRegion[] | null;
  /** 저장값을 읽지 못했을 때 안내 문구. 다시 고르면 사라진다 */
  loadError: string | null;
  /** 마지막 저장이 실패했을 때 안내 문구 */
  saveError: string | null;
  /** 저장하고 성공하면 true. 실패하면 saveError를 채우고 false */
  saveRegions: (regions: InterestRegion[]) => Promise<boolean>;
  clearSaveError: () => void;
}

/**
 * 홈과 공고 목록이 같이 쓰는 관심 지역. 화면에 들어올 때마다 저장값을 다시 읽어서
 * 다른 화면에서 바꾼 지역이 반영된다.
 */
export function useInterestRegions(): InterestRegionsState {
  const [regions, setRegions] = useState<InterestRegion[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  // 읽기·저장이 겹치면 마지막 작업의 결과만 쓴다.
  const operation = useRef(0);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const current = ++operation.current;
      getStoredValue(INTEREST_REGIONS_KEY)
        .then((value) => decodeInterestRegions(value))
        .then((nextRegions) => {
          if (active && current === operation.current) {
            setRegions(nextRegions);
            setLoadError(null);
          }
        })
        .catch(() => {
          if (active && current === operation.current) {
            setRegions(null);
            setLoadError('저장된 관심 지역을 불러올 수 없어요. 지역을 다시 선택해 주세요.');
          }
        });
      return () => {
        active = false;
      };
    }, []),
  );

  const saveRegions = useCallback(async (nextRegions: InterestRegion[]) => {
    const current = ++operation.current;
    try {
      await setStoredValue(INTEREST_REGIONS_KEY, encodeInterestRegions(nextRegions));
    } catch {
      setSaveError('관심 지역을 저장하지 못했어요. 다시 시도해 주세요.');
      return false;
    }
    if (current === operation.current) {
      setRegions(nextRegions);
      setLoadError(null);
      setSaveError(null);
    }
    return true;
  }, []);

  const clearSaveError = useCallback(() => setSaveError(null), []);

  return { regions, loadError, saveError, saveRegions, clearSaveError };
}
