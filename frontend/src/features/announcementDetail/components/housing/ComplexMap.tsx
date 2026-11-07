import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { kakaoMapJsKey } from '@/api/config';
import { colors } from '@/theme/colors';
import { radius } from '@/theme/spacing';

import { getComplexMapHtml, type LocatedComplex } from '../../complexMap';

export interface ComplexMapProps {
  complexes: LocatedComplex[];
}

// 카카오 지도는 등록한 도메인에서만 열리고 OSM 타일 서버는 출처(Referer)가 없는 요청을 막을 수 있어
// 앱 주소를 기준 주소로 준다.
const MAP_BASE_URL = 'https://oinkoink.kr/';

/** 단지 지도(앱). WebView 안의 카카오 지도(키가 없으면 OSM)에 단지와 생활시설을 그린다. 보기만 한다. */
export function ComplexMap({ complexes }: ComplexMapProps) {
  const html = useMemo(() => getComplexMapHtml(complexes, kakaoMapJsKey), [complexes]);
  return (
    <View style={styles.frame}>
      <WebView
        originWhitelist={['*']}
        source={{ html, baseUrl: MAP_BASE_URL }}
        style={styles.map}
        nestedScrollEnabled
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    height: 220,
    borderRadius: radius[12],
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  map: {
    flex: 1,
    backgroundColor: colors.bgSubtle,
  },
});
