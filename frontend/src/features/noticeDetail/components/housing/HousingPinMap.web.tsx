import { useEffect, useMemo, useRef, useState } from 'react';

import { kakaoMapJsKey } from '@/api/config';
import { colors } from '@/theme/colors';
import { radius, sizes } from '@/theme/spacing';

import { getHousingMapHtml, getSelectHouseMessage, parseHousingMapMessage } from '../../housingMap';
import type { HousingPinMapProps } from './HousingPinMap';

/**
 * 주택 탭 지도(웹, -766). react-native-webview가 웹을 지원하지 않아 같은 지도 HTML을 iframe으로 띄우고,
 * 고른 핀과 누른 핀을 `postMessage`로 주고받는다.
 */
export function HousingPinMap({ pins, selectedRecruitUnitId, onSelectHouse }: HousingPinMapProps) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [initialSelectedId] = useState(selectedRecruitUnitId);
  const html = useMemo(
    () => getHousingMapHtml(pins, initialSelectedId, kakaoMapJsKey),
    [pins, initialSelectedId],
  );
  const selectedRef = useRef(selectedRecruitUnitId);

  useEffect(() => {
    selectedRef.current = selectedRecruitUnitId;
    if (selectedRecruitUnitId) {
      frameRef.current?.contentWindow?.postMessage(
        getSelectHouseMessage(selectedRecruitUnitId),
        '*',
      );
    }
  }, [selectedRecruitUnitId]);

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (event.source !== frameRef.current?.contentWindow) {
        return;
      }
      const recruitUnitId = parseHousingMapMessage(event.data);
      if (recruitUnitId) {
        onSelectHouse(recruitUnitId);
      }
    }
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onSelectHouse]);

  function handleLoad() {
    // HTML을 다시 만들면 처음 고른 값으로 그려지므로 지금 값을 다시 보낸다
    if (selectedRef.current) {
      frameRef.current?.contentWindow?.postMessage(getSelectHouseMessage(selectedRef.current), '*');
    }
  }

  return (
    <iframe
      ref={frameRef}
      title="주택 위치 지도"
      srcDoc={html}
      onLoad={handleLoad}
      style={{
        height: sizes.housingMapHeight,
        width: '100%',
        border: 'none',
        borderRadius: radius[20],
        backgroundColor: colors.bgSubtle,
      }}
    />
  );
}
