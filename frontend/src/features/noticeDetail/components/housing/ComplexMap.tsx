import { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import type {
  ShouldStartLoadRequest,
  WebViewOpenWindowEvent,
} from 'react-native-webview/lib/WebViewTypes';

import { kakaoMapJsKey, webBaseUrl } from '@/api/config';
import { colors } from '@/theme/colors';
import { radius } from '@/theme/spacing';

import {
  getComplexMapHtml,
  getSelectPlacesScript,
  isMapFrameUrl,
  parseComplexMapMessage,
  type ComplexMapSelection,
  type LocatedComplex,
} from '../../complexMap';

export interface ComplexMapProps {
  complexes: LocatedComplex[];
  /** 지도에 시설을 그릴 단지와 종류 */
  selection: ComplexMapSelection;
  /** 단지 핀을 누르면 그 단지의 A28 순번 */
  onSelectComplex: (complexIndex: number) => void;
}

// 카카오 지도는 등록한 도메인에서만 열리고 OSM 타일 서버는 출처(Referer)가 없는 요청을 막을 수 있어
// 앱 주소를 기준 주소로 준다.
const MAP_BASE_URL = webBaseUrl ? `${webBaseUrl}/` : 'http://localhost:8081/';

/**
 * 단지 지도(앱). WebView 안의 카카오 지도(키가 없으면 OSM)에 단지 핀과 고른 종류의 시설을 그린다.
 * HTML은 단지 목록이 바뀔 때만 다시 만들고, 고른 값은 스크립트로 넣어 지도 위치가 튀지 않게 한다.
 */
export function ComplexMap({ complexes, selection, onSelectComplex }: ComplexMapProps) {
  const webViewRef = useRef<WebView>(null);
  const [initialSelection] = useState(selection);
  const html = useMemo(
    () => getComplexMapHtml(complexes, initialSelection, kakaoMapJsKey),
    [complexes, initialSelection],
  );
  const selectionRef = useRef(selection);

  useEffect(() => {
    selectionRef.current = selection;
    webViewRef.current?.injectJavaScript(getSelectPlacesScript(selection));
  }, [selection]);

  // 지도 안 링크(출처 표시·카카오 로고)는 지도 칸이 아니라 외부 브라우저로 연다(-553)
  function handleShouldStartLoad(request: ShouldStartLoadRequest) {
    if (request.isTopFrame === false || isMapFrameUrl(request.url, MAP_BASE_URL)) {
      return true;
    }
    openExternalUrl(request.url);
    return false;
  }

  function handleOpenWindow(event: WebViewOpenWindowEvent) {
    openExternalUrl(event.nativeEvent.targetUrl);
  }

  function handleMessage(event: WebViewMessageEvent) {
    const complexIndex = parseComplexMapMessage(event.nativeEvent.data);
    if (complexIndex != null) {
      onSelectComplex(complexIndex);
    }
  }

  return (
    <View style={styles.frame}>
      <WebView
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html, baseUrl: MAP_BASE_URL }}
        style={styles.map}
        nestedScrollEnabled
        onMessage={handleMessage}
        onShouldStartLoadWithRequest={handleShouldStartLoad}
        onOpenWindow={handleOpenWindow}
        // HTML을 다시 만들면 처음 고른 값으로 그려지므로 지금 값을 다시 넣는다
        onLoadEnd={() =>
          webViewRef.current?.injectJavaScript(getSelectPlacesScript(selectionRef.current))
        }
      />
    </View>
  );
}

function openExternalUrl(url: string) {
  if (/^https?:\/\//.test(url)) {
    Linking.openURL(url).catch(() => undefined);
  }
}

const styles = StyleSheet.create({
  frame: {
    height: 260,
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
