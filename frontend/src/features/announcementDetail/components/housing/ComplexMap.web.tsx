import { useEffect, useMemo, useRef, useState } from 'react';

import { kakaoMapJsKey } from '@/api/config';
import { colors } from '@/theme/colors';
import { radius } from '@/theme/spacing';

import {
  getComplexMapHtml,
  getSelectPlacesMessage,
  parseComplexMapMessage,
} from '../../complexMap';
import type { ComplexMapProps } from './ComplexMap';

/**
 * 단지 지도(웹). react-native-webview가 웹을 지원하지 않아 같은 지도 HTML을 iframe으로 띄우고,
 * 고른 값과 누른 단지를 `postMessage`로 주고받는다.
 */
export function ComplexMap({ complexes, selection, onSelectComplex }: ComplexMapProps) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [initialSelection] = useState(selection);
  const html = useMemo(
    () => getComplexMapHtml(complexes, initialSelection, kakaoMapJsKey),
    [complexes, initialSelection],
  );
  const selectionRef = useRef(selection);

  useEffect(() => {
    selectionRef.current = selection;
    frameRef.current?.contentWindow?.postMessage(getSelectPlacesMessage(selection), '*');
  }, [selection]);

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (event.source !== frameRef.current?.contentWindow) {
        return;
      }
      const complexIndex = parseComplexMapMessage(event.data);
      if (complexIndex != null) {
        onSelectComplex(complexIndex);
      }
    }
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onSelectComplex]);

  return (
    <iframe
      ref={frameRef}
      title="단지 위치 지도"
      srcDoc={html}
      // HTML을 다시 만들면 처음 고른 값으로 그려지므로 지금 값을 다시 보낸다
      onLoad={() =>
        frameRef.current?.contentWindow?.postMessage(
          getSelectPlacesMessage(selectionRef.current),
          '*',
        )
      }
      style={{
        height: 260,
        width: '100%',
        border: `1px solid ${colors.border}`,
        borderRadius: radius[12],
        backgroundColor: colors.bgSubtle,
      }}
    />
  );
}
