import { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import type {
  ShouldStartLoadRequest,
  WebViewOpenWindowEvent,
} from 'react-native-webview/lib/WebViewTypes';

import { kakaoMapJsKey, webBaseUrl } from '@/api/config';
import { colors } from '@/theme/colors';
import { radius, sizes } from '@/theme/spacing';

import { isMapFrameUrl } from '../../complexMap';
import { getHousingMapHtml, getSelectHouseScript, parseHousingMapMessage } from '../../housingMap';
import type { HousingPin } from '../../housingTabList';

export interface HousingPinMapProps {
  pins: HousingPin[];
  /** 고른 주택의 모집단위 id */
  selectedRecruitUnitId: string | null;
  /** 핀을 누르면 그 주택의 모집단위 id */
  onSelectHouse: (recruitUnitId: string) => void;
}

// 카카오 지도는 등록한 도메인에서만 열리고 OSM 타일 서버는 출처(Referer)가 없는 요청을 막을 수 있어
// 앱 주소를 기준 주소로 준다(단지 지도 `ComplexMap`과 같다).
const MAP_BASE_URL = webBaseUrl ? `${webBaseUrl}/` : 'http://localhost:8081/';

/**
 * 주택 탭 지도(앱, -766). WebView 안의 카카오 지도(키가 없으면 OSM)에 주택 핀을 그린다.
 * HTML은 핀 목록이 바뀔 때만 다시 만들고, 고른 핀은 스크립트로 넣어 지도 위치가 튀지 않게 한다.
 */
export function HousingPinMap({ pins, selectedRecruitUnitId, onSelectHouse }: HousingPinMapProps) {
  const webViewRef = useRef<WebView>(null);
  const [initialSelectedId] = useState(selectedRecruitUnitId);
  const html = useMemo(
    () => getHousingMapHtml(pins, initialSelectedId, kakaoMapJsKey),
    [pins, initialSelectedId],
  );
  const selectedRef = useRef(selectedRecruitUnitId);

  useEffect(() => {
    selectedRef.current = selectedRecruitUnitId;
    if (selectedRecruitUnitId) {
      webViewRef.current?.injectJavaScript(getSelectHouseScript(selectedRecruitUnitId));
    }
  }, [selectedRecruitUnitId]);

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
    const recruitUnitId = parseHousingMapMessage(event.nativeEvent.data);
    if (recruitUnitId) {
      onSelectHouse(recruitUnitId);
    }
  }

  function handleLoadEnd() {
    // HTML을 다시 만들면 처음 고른 값으로 그려지므로 지금 값을 다시 넣는다
    if (selectedRef.current) {
      webViewRef.current?.injectJavaScript(getSelectHouseScript(selectedRef.current));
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
        onLoadEnd={handleLoadEnd}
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
  // 주택 상세 지도와 같은 모서리 20(Figma `2170:6273`)
  frame: {
    height: sizes.housingMapHeight,
    borderRadius: radius[20],
    overflow: 'hidden',
  },
  map: {
    flex: 1,
    backgroundColor: colors.bgSubtle,
  },
});
