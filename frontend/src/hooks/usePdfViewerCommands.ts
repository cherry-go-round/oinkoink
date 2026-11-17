import { useEffect, useRef } from 'react';

import type { PdfHighlight, PdfViewerCommand } from '@/utils/pdfViewerHtml';

interface PdfViewerCommandsOptions {
  sendCommand: (command: PdfViewerCommand) => void;
  /** 뷰어 HTML이 'ready'를 보냈는지 */
  isViewerReady: boolean;
  /** 읽어 둔 PDF. 아직이면 null */
  pdfData: string | ArrayBuffer | null;
  pageIndex: number;
  highlight: PdfHighlight | null;
  /** 해당 부분 밖을 가릴지(「전체 보기」로 끈다) */
  isSpotlightOn: boolean;
}

/**
 * 뷰어가 준비되고 PDF를 읽으면 open을 한 번 보내고, 그 뒤로는 바뀐 것만 focus·spotlight로 보낸다.
 * 앱(WebView)과 웹(iframe)의 PdfViewer가 같이 쓴다.
 */
export function usePdfViewerCommands({
  sendCommand,
  isViewerReady,
  pdfData,
  pageIndex,
  highlight,
  isSpotlightOn,
}: PdfViewerCommandsOptions) {
  const isOpenedRef = useRef(false);

  // focus·spotlight 효과를 open 효과보다 먼저 둔다. open을 보낸 렌더에서 같은 내용을 한 번 더 보내지 않게 하기 위해서다.
  useEffect(() => {
    if (isOpenedRef.current) {
      sendCommand({ type: 'focus', pageIndex, highlight });
    }
  }, [sendCommand, pageIndex, highlight]);

  useEffect(() => {
    if (isOpenedRef.current) {
      sendCommand({ type: 'spotlight', isOn: isSpotlightOn });
    }
  }, [sendCommand, isSpotlightOn]);

  useEffect(() => {
    if (!isViewerReady || pdfData === null || isOpenedRef.current) {
      return;
    }
    isOpenedRef.current = true;
    sendCommand({ type: 'open', data: pdfData, pageIndex, highlight, isSpotlightOn });
  }, [sendCommand, isViewerReady, pdfData, pageIndex, highlight, isSpotlightOn]);
}
