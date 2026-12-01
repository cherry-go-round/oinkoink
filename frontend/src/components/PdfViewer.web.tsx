import { Asset } from 'expo-asset';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { usePdfViewerCommands } from '@/hooks/usePdfViewerCommands';
import { colors } from '@/theme/colors';
import {
  createPdfViewerMessage,
  getPdfViewerHtml,
  parsePdfViewerEvent,
  type PdfViewerCommand,
} from '@/utils/pdfViewerHtml';

import type { PdfViewerProps } from './PdfViewer';

/**
 * 원문 뷰어(웹). react-native-webview가 웹을 지원하지 않아 같은 뷰어 HTML을 iframe으로 띄운다.
 * PDF는 에셋 주소나 받은 주소(A9 서명 URL, S3 CORS 허용)에서 받아 iframe에 넘긴다.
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
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [isViewerReady, setIsViewerReady] = useState(false);
  const [pdfData, setPdfData] = useState<ArrayBuffer | null>(null);
  const html = useMemo(
    () =>
      getPdfViewerHtml({
        backgroundColor: colors.bgSubtle,
        dimColor: colors.documentDim,
      }),
    [],
  );

  const sourceUri = typeof source === 'number' ? Asset.fromModule(source).uri : source.uri;

  useEffect(() => {
    let isCancelled = false;
    readPdf(sourceUri, cacheKey)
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
  }, [sourceUri, cacheKey, onError]);

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (event.source !== iframeRef.current?.contentWindow) {
        return;
      }
      const viewerEvent = parsePdfViewerEvent(event.data);
      if (viewerEvent?.type === 'ready') {
        setIsViewerReady(true);
      } else if (viewerEvent?.type === 'loaded') {
        onLoad?.(viewerEvent.pageCount);
      } else if (viewerEvent?.type === 'page') {
        onPageChange?.(viewerEvent.pageIndex);
      } else if (viewerEvent?.type === 'error') {
        // 받아 둔 바이트가 깨졌을 수 있어 다음에는 다시 받는다
        if (cacheKey !== undefined) {
          cachedPdfs.delete(cacheKey);
        }
        onError?.(viewerEvent.message);
      }
    }
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onLoad, onPageChange, onError, cacheKey]);

  const sendCommand = useCallback((command: PdfViewerCommand) => {
    iframeRef.current?.contentWindow?.postMessage(createPdfViewerMessage(command), '*');
  }, []);

  usePdfViewerCommands({
    sendCommand,
    isViewerReady,
    pdfData,
    pageIndex,
    highlight,
    isSpotlightOn,
  });

  return (
    <iframe
      ref={iframeRef}
      title="공고 원문"
      srcDoc={html}
      style={{ flex: 1, width: '100%', border: 0, backgroundColor: colors.bgSubtle }}
    />
  );
}

// 최근에 연 PDF 바이트(파일 id → 바이트). 서명 URL이 열 때마다 달라 브라우저 캐시가 맞지 않아서다(866).
// iframe에는 복사본이 가므로 여기 둔 바이트는 그대로 남는다.
const MAX_CACHED_PDFS = 3;
const cachedPdfs = new Map<string, ArrayBuffer>();

async function readPdf(uri: string, cacheKey?: string): Promise<ArrayBuffer> {
  const cached = cacheKey === undefined ? undefined : cachedPdfs.get(cacheKey);
  if (cached) {
    return cached;
  }
  const response = await fetch(uri);
  if (!response.ok) {
    throw new Error(`PDF를 받지 못했어요(${response.status})`);
  }
  const data = await response.arrayBuffer();
  if (cacheKey !== undefined) {
    cachedPdfs.set(cacheKey, data);
    if (cachedPdfs.size > MAX_CACHED_PDFS) {
      cachedPdfs.delete(cachedPdfs.keys().next().value!);
    }
  }
  return data;
}
