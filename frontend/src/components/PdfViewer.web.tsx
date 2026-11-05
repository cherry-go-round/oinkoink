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
  pageIndex,
  highlight,
  highlightColor,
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
        labelColor: colors.textAccent,
        labelTextColor: colors.textInverse,
      }),
    [],
  );

  const sourceUri = typeof source === 'number' ? Asset.fromModule(source).uri : source.uri;

  useEffect(() => {
    let isCancelled = false;
    fetch(sourceUri)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`PDF를 받지 못했어요(${response.status})`);
        }
        return response.arrayBuffer();
      })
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
  }, [sourceUri, onError]);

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
        onError?.(viewerEvent.message);
      }
    }
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onLoad, onPageChange, onError]);

  const sendCommand = useCallback((command: PdfViewerCommand) => {
    iframeRef.current?.contentWindow?.postMessage(createPdfViewerMessage(command), '*');
  }, []);

  usePdfViewerCommands({
    sendCommand,
    isViewerReady,
    pdfData,
    pageIndex,
    highlight,
    highlightColor,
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
