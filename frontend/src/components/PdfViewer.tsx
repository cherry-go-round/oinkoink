import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { usePdfViewerCommands } from '@/hooks/usePdfViewerCommands';
import { colors } from '@/theme/colors';
import {
  createPdfViewerMessage,
  getPdfViewerHtml,
  parsePdfViewerEvent,
  PDF_JS_BASE_URL,
  type PdfHighlight,
  type PdfViewerCommand,
} from '@/utils/pdfViewerHtml';

export interface PdfViewerProps {
  /** require()로 가져온 PDF 에셋. TODO: A9 서명 URL을 연결할 때 주소도 받게 넓힌다. */
  source: number;
  /** 처음 보여 줄 쪽(0부터). 바꾸면 그 쪽으로 이동한다. */
  pageIndex: number;
  highlight: PdfHighlight | null;
  highlightColor: string;
  onLoad?: (pageCount: number) => void;
  onPageChange?: (pageIndex: number) => void;
  onError?: (message: string) => void;
}

/**
 * 원문 뷰어(앱). WebView 안의 pdf.js가 PDF를 이어 스크롤로 그리고 형광펜을 얹는다.
 * PDF는 앱이 파일로 읽어 데이터로 넘긴다. WebView가 주소로 직접 읽으면 출처 제한에 걸릴 수 있어서다.
 */
export function PdfViewer({
  source,
  pageIndex,
  highlight,
  highlightColor,
  onLoad,
  onPageChange,
  onError,
}: PdfViewerProps) {
  const webViewRef = useRef<WebView>(null);
  const [isViewerReady, setIsViewerReady] = useState(false);
  const [pdfData, setPdfData] = useState<string | null>(null);
  const html = useMemo(
    () =>
      getPdfViewerHtml({
        backgroundColor: colors.bgSubtle,
        labelColor: colors.textAccent,
        labelTextColor: colors.textInverse,
      }),
    [],
  );

  useEffect(() => {
    let isCancelled = false;
    readPdfAsBase64(source)
      .then((data) => {
        if (!isCancelled) {
          setPdfData(data);
        }
      })
      .catch((error: unknown) => onError?.(String(error)));
    return () => {
      isCancelled = true;
    };
  }, [source, onError]);

  const sendCommand = useCallback((command: PdfViewerCommand) => {
    webViewRef.current?.postMessage(JSON.stringify(createPdfViewerMessage(command)));
  }, []);

  usePdfViewerCommands({
    sendCommand,
    isViewerReady,
    pdfData,
    pageIndex,
    highlight,
    highlightColor,
  });

  function handleMessage(event: WebViewMessageEvent) {
    const viewerEvent = parsePdfViewerEvent(event.nativeEvent.data);
    if (viewerEvent?.type === 'ready') {
      setIsViewerReady(true);
    } else if (viewerEvent?.type === 'loaded') {
      onLoad?.(viewerEvent.pageCount);
    } else if (viewerEvent?.type === 'page') {
      onPageChange?.(viewerEvent.pageIndex);
    } else if (viewerEvent?.type === 'error') {
      onError?.(viewerEvent.message);
    }
  }

  return (
    <View style={styles.container}>
      <WebView
        ref={webViewRef}
        originWhitelist={['*']}
        // pdf.js와 같은 출처로 띄워 pdf.js 작업자(worker)를 별도 스레드로 쓸 수 있게 한다.
        // 이 주소로 요청을 보내는 것은 pdf.js 파일을 받을 때뿐이다.
        source={{ html, baseUrl: PDF_JS_BASE_URL }}
        onMessage={handleMessage}
        setDisplayZoomControls={false}
        style={styles.webView}
      />
    </View>
  );
}

async function readPdfAsBase64(source: number): Promise<string> {
  const asset = Asset.fromModule(source);
  await asset.downloadAsync();
  return new File(asset.localUri ?? asset.uri).base64();
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgSubtle,
  },
  webView: {
    flex: 1,
    backgroundColor: colors.bgSubtle,
  },
});
