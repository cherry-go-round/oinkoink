import { Asset } from 'expo-asset';
import { File, Paths } from 'expo-file-system';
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

/** require()로 가져온 PDF 에셋, 또는 PDF 주소(A9 서명 URL·기기 안 파일 주소). */
export type PdfSource = number | { uri: string };

export interface PdfViewerProps {
  /** 바꾸면 다시 읽는다. 주소는 값(uri)으로 비교하므로 매 렌더 새 객체를 넘겨도 된다. */
  source: PdfSource;
  /**
   * 같은 파일이면 다시 받지 않게 하는 키(원문 파일 id). 서명 URL은 열 때마다 달라 주소로는 캐시할 수 없다.
   * 없으면 지금처럼 매번 받는다.
   */
  cacheKey?: string;
  /** 처음 보여 줄 쪽(0부터). 바꾸면 그 쪽으로 이동한다. */
  pageIndex: number;
  highlight: PdfHighlight | null;
  /** 해당 부분 밖을 어둡게 가릴지. 「전체 보기」로 끄면 아무 표시 없는 원본이다 */
  isSpotlightOn: boolean;
  onLoad?: (pageCount: number) => void;
  onPageChange?: (pageIndex: number) => void;
  onError?: (message: string) => void;
}

/**
 * 원문 뷰어(앱). WebView 안의 pdf.js가 PDF를 이어 스크롤로 그리고 형광펜을 얹는다.
 * PDF는 앱이 파일로 받아 데이터로 넘긴다. WebView가 주소로 직접 읽으면 출처 제한에 걸릴 수 있어서다.
 * 한 번 연 뒤에는 다른 PDF로 바꾸지 않는다. 파일이 바뀌면 부르는 쪽이 key로 새로 그린다.
 */
export function PdfViewer({
  source,
  cacheKey,
  pageIndex,
  highlight,
  isSpotlightOn,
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
        dimColor: colors.documentDim,
      }),
    [],
  );

  const sourceKey = typeof source === 'number' ? source : source.uri;

  useEffect(() => {
    let isCancelled = false;
    readPdfAsBase64(source, cacheKey)
      .then((data) => {
        if (!isCancelled) {
          setPdfData(data);
        }
      })
      .catch((error: unknown) => {
        if (!isCancelled) {
          onError?.(String(error));
        }
      });
    return () => {
      isCancelled = true;
    };
    // 주소 객체는 매 렌더 새로 만들어질 수 있어 값(sourceKey)이 바뀔 때만 다시 읽는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceKey, cacheKey, onError]);

  const sendCommand = useCallback((command: PdfViewerCommand) => {
    webViewRef.current?.postMessage(JSON.stringify(createPdfViewerMessage(command)));
  }, []);

  usePdfViewerCommands({
    sendCommand,
    isViewerReady,
    pdfData,
    pageIndex,
    highlight,
    isSpotlightOn,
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
      // 받아 둔 파일이 깨졌을 수 있어 다음에는 다시 받는다
      forgetCachedPdf(cacheKey);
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

// 마지막에 연 PDF 1건. 같은 파일을 다시 열면 파일을 읽지 않고 바로 넘긴다(866).
let lastPdf: { cacheKey: string; data: string } | null = null;

async function readPdfAsBase64(source: PdfSource, cacheKey?: string): Promise<string> {
  if (typeof source === 'number') {
    const asset = Asset.fromModule(source);
    await asset.downloadAsync();
    return new File(asset.localUri ?? asset.uri).base64();
  }
  if (source.uri.startsWith('file:')) {
    return new File(source.uri).base64();
  }
  if (cacheKey === undefined) {
    // 서명 URL은 쿼리가 매번 달라 이름을 정할 수 없으니, 캐시의 한 파일에 덮어쓴다(뷰어는 한 번에 하나다).
    const file = await File.downloadFileAsync(source.uri, new File(Paths.cache, DOWNLOAD_NAME), {
      idempotent: true,
    });
    return file.base64();
  }
  if (lastPdf?.cacheKey === cacheKey) {
    return lastPdf.data;
  }
  const cached = getCachedPdfFile(cacheKey);
  if (!cached.exists) {
    // Android는 받다 실패하면 반쯤 쓴 파일이 남을 수 있어, 받기용 파일에 받은 뒤 성공하면 옮긴다.
    const file = await File.downloadFileAsync(source.uri, new File(Paths.cache, DOWNLOAD_NAME), {
      idempotent: true,
    });
    await file.move(cached, { overwrite: true });
  }
  const data = await cached.base64();
  lastPdf = { cacheKey, data };
  return data;
}

const DOWNLOAD_NAME = 'pdf-viewer.pdf';

function getCachedPdfFile(cacheKey: string): File {
  // 파일 id는 영문·숫자·하이픈이다. 그 밖의 글자는 파일 이름에 넣지 않는다.
  return new File(Paths.cache, `pdf-viewer-${cacheKey.replace(/[^A-Za-z0-9_-]/g, '_')}.pdf`);
}

function forgetCachedPdf(cacheKey?: string) {
  if (cacheKey === undefined) {
    return;
  }
  if (lastPdf?.cacheKey === cacheKey) {
    lastPdf = null;
  }
  const cached = getCachedPdfFile(cacheKey);
  if (cached.exists) {
    cached.delete();
  }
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
