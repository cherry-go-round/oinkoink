import { useMemo } from 'react';

import { kakaoMapJsKey } from '@/api/config';
import { colors } from '@/theme/colors';
import { radius } from '@/theme/spacing';

import { getComplexMapHtml } from '../../complexMap';
import type { ComplexMapProps } from './ComplexMap';

/** 단지 지도(웹). react-native-webview가 웹을 지원하지 않아 같은 지도 HTML을 iframe으로 띄운다. */
export function ComplexMap({ complexes }: ComplexMapProps) {
  const html = useMemo(() => getComplexMapHtml(complexes, kakaoMapJsKey), [complexes]);
  return (
    <iframe
      title="단지 위치 지도"
      srcDoc={html}
      style={{
        height: 220,
        width: '100%',
        border: `1px solid ${colors.border}`,
        borderRadius: radius[12],
        backgroundColor: colors.bgSubtle,
      }}
    />
  );
}
