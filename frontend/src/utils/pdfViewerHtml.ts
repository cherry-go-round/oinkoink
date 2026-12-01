// 원문 뷰어(PdfViewer)가 WebView·iframe에 띄우는 HTML. pdf.js로 PDF를 그리고 형광펜을 얹는다.
//
// 앱 → 뷰어 메시지(PdfViewerCommand)
//   open      : PDF 데이터와 처음 보여 줄 쪽·해당 부분·가림 여부. 한 번만 보낸다.
//   focus     : 다른 근거로 바꿀 때. 그 쪽으로 이동하고 해당 부분을 다시 잡는다.
//   spotlight : 해당 부분 밖 가림을 켜고 끈다(-813). 끄면 아무 표시 없는 원본이다.
// 해당 부분이 있으면 그 너비가 화면을 거의 채우도록 쪽을 넓혀(최대 2.5배) 가운데로 보이고, 밖을 어둡게 가린다.
// 두 번 탭(웹은 더블클릭)하면 누른 자리를 2배로 확대하고, 다시 두 번 탭하면 처음 배율로 돌아간다.
// 모션(Figma 05-1 공고문 확정 `2734:19618` 주석): 가림 나타남 240ms·켜고 끄기 180ms·이전/다음 300ms·두 번 탭 200ms.
// 기기의 「동작 줄이기」가 켜져 있으면 전환 없이 바로 바꾼다.
// 뷰어 → 앱 메시지(PdfViewerEvent)
//   ready  : HTML이 준비돼 open을 받을 수 있다.
//   loaded : PDF를 열었다. 전체 쪽 수.
//   page   : 스크롤로 지금 보는 쪽(화면 위쪽 1/3 높이의 쪽)이 바뀌었다.
//   error  : PDF를 열지 못했다.
// 앱(WebView)은 JSON 문자열, 웹(iframe)은 객체로 주고받는다. 두 방향 모두 channel이 같아야 받는다.

/** pdf.js 버전을 고정해 jsDelivr에서 불러온다. 바꾸면 폰·웹에서 다시 확인한다. */
export const PDF_JS_BASE_URL = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/';

const PDF_VIEWER_CHANNEL = 'pdf-viewer';

/** 쪽 왼쪽 위 기준 0~1 비율 좌표 [x0, y0, x1, y1]. */
export type PdfBox = readonly [number, number, number, number];

export interface PdfHighlight {
  pageIndex: number;
  /** 해당 부분 상자. 비어 있으면 그 쪽으로 이동만 하고 가리지 않는다. */
  boxes: readonly PdfBox[];
  /** 상자 안에서 이 문구를 찾으면 문구가 있는 줄만 해당 부분으로 잡는다. 못 찾으면 상자 전체다. */
  focusText: string | null;
}

export type PdfViewerCommand =
  | {
      type: 'open';
      data: string | ArrayBuffer; // 앱은 base64 문자열, 웹은 ArrayBuffer
      pageIndex: number;
      highlight: PdfHighlight | null;
      isSpotlightOn: boolean;
    }
  | { type: 'focus'; pageIndex: number; highlight: PdfHighlight | null }
  | { type: 'spotlight'; isOn: boolean };

export type PdfViewerEvent =
  | { type: 'ready' }
  | { type: 'loaded'; pageCount: number }
  | { type: 'page'; pageIndex: number }
  | { type: 'error'; message: string };

export interface PdfViewerTheme {
  backgroundColor: string;
  /** 해당 부분 밖을 덮는 색(rgba) */
  dimColor: string;
}

/** 뷰어 → 앱 메시지를 읽는다. 다른 출처의 메시지면 null. */
export function parsePdfViewerEvent(data: unknown): PdfViewerEvent | null {
  let message = data;
  if (typeof message === 'string') {
    try {
      message = JSON.parse(message);
    } catch {
      return null;
    }
  }
  if (typeof message !== 'object' || message === null) {
    return null;
  }
  const { channel, ...event } = message as { channel?: string } & PdfViewerEvent;
  return channel === PDF_VIEWER_CHANNEL ? event : null;
}

export function createPdfViewerMessage(command: PdfViewerCommand) {
  return { channel: PDF_VIEWER_CHANNEL, ...command };
}

export function getPdfViewerHtml(theme: PdfViewerTheme): string {
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<meta id="viewport" name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=4, user-scalable=yes" />
<style>
  html, body { margin: 0; padding: 0; background: ${theme.backgroundColor}; }
  /* manipulation: 두 손가락 확대·스크롤은 두고 브라우저의 두 번 탭 확대만 막는다(두 번 탭은 아래에서 직접 처리) */
  body { -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
  #doc { position: relative; display: flex; flex-direction: column; gap: 8px; padding: 8px 0 24px; }
  .page { position: relative; width: 100%; background: #fff; overflow: hidden; }
  .page canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
  /* 해당 부분만 비우고 나머지(쪽 바깥·쪽 사이·다른 쪽)를 위·아래·왼쪽·오른쪽 네 판과 둥근 모서리 네 조각으로 덮는다 */
  #dims { position: absolute; left: 0; top: 0; z-index: 2; pointer-events: none; opacity: 0;
    transition: opacity 240ms ease-out; }
  .dim { position: absolute; background: ${theme.dimColor};
    transition: left 300ms ease-in-out, top 300ms ease-in-out, width 300ms ease-in-out, height 300ms ease-in-out; }
  .corner { width: 4px; height: 4px; background: transparent; }
  .corner.tl { background: radial-gradient(circle 4px at 100% 100%, transparent 98%, ${theme.dimColor} 100%); }
  .corner.tr { background: radial-gradient(circle 4px at 0% 100%, transparent 98%, ${theme.dimColor} 100%); }
  .corner.bl { background: radial-gradient(circle 4px at 100% 0%, transparent 98%, ${theme.dimColor} 100%); }
  .corner.br { background: radial-gradient(circle 4px at 0% 0%, transparent 98%, ${theme.dimColor} 100%); }
  #dims.is-instant .dim { transition: none; }
  @media (prefers-reduced-motion: reduce) { #dims, .dim { transition: none; } }
</style>
</head>
<body>
<div id="doc"><div id="dims"><div class="dim"></div><div class="dim"></div><div class="dim"></div><div class="dim"></div><div class="dim corner tl"></div><div class="dim corner tr"></div><div class="dim corner bl"></div><div class="dim corner br"></div></div></div>
<script>
(function () {
  var CHANNEL = '${PDF_VIEWER_CHANNEL}';
  var BASE = '${PDF_JS_BASE_URL}';
  var MAX_RENDER_ZOOM = 3;
  // 형광펜으로 이동할 때 넓히는 배율. 형광펜 너비가 화면의 94%쯤 되게 하되 2.5배를 넘기지 않는다.
  var MAX_FOCUS_ZOOM = 2.5;
  var FOCUS_FILL = 0.94;
  var MAX_TAP_ZOOM = 4;
  var SPOT_PADDING = 4;
  var docEl = document.getElementById('doc');
  var dimsEl = document.getElementById('dims');
  var dimEls = Array.prototype.slice.call(document.querySelectorAll('.dim'));
  var SPOT_RADIUS = 4;
  var reducedMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function isMotionReduced() { return !!(reducedMotion && reducedMotion.matches); }
  var DIM_APPEAR_MS = 240;
  var DIM_TOGGLE_MS = 180;
  var TAP_ZOOM_MS = 200;
  var viewportMeta = document.getElementById('viewport');
  var state = { lib: null, libLoading: null, pdf: null, pages: [], visible: new Set(), zoom: 1, layoutZoom: 1, baseZoom: 1, highlight: null, spot: null, isSpotlightOn: true, currentPage: -1 };

  function send(message) {
    message.channel = CHANNEL;
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify(message));
    } else if (window.parent !== window) {
      window.parent.postMessage(message, '*');
    }
  }

  function receive(event) {
    var message = event.data;
    if (typeof message === 'string') {
      try { message = JSON.parse(message); } catch (error) { return; }
    }
    if (!message || message.channel !== CHANNEL) return;
    if (message.type === 'open') openDocument(message);
    else if (message.type === 'focus') focusHighlight(message.pageIndex, message.highlight, true);
    else if (message.type === 'spotlight') setSpotlight(message.isOn);
  }
  window.addEventListener('message', receive);
  document.addEventListener('message', receive); // Android WebView는 document로 온다

  // 뷰어가 뜨자마자 부르고(맨 아래), 열기는 같은 약속을 기다린다. PDF를 받는 동안 함께 불러 둔다(866).
  function loadLibrary() {
    if (!state.libLoading) {
      state.libLoading = import(BASE + 'legacy/build/pdf.min.mjs').then(
        function (lib) {
          lib.GlobalWorkerOptions.workerSrc = BASE + 'legacy/build/pdf.worker.min.mjs';
          state.lib = lib;
          return lib;
        },
        function (error) {
          state.libLoading = null; // 실패하면 열 때 다시 부른다
          throw error;
        },
      );
    }
    return state.libLoading;
  }

  function toBytes(data) {
    if (typeof data === 'string') {
      var binary = atob(data);
      var bytes = new Uint8Array(binary.length);
      for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      return bytes;
    }
    return new Uint8Array(data);
  }

  function setSpotlight(isOn) {
    state.isSpotlightOn = isOn;
    placeSpot(DIM_TOGGLE_MS);
  }

  // 해당 부분 상자를 #doc 기준 픽셀로 옮긴다. 쪽 너비가 바뀔 때마다(확대·화면 회전) 다시 부른다.
  // 가림을 해당 부분 둘레에 놓는다. fadeMs는 켜고 끌 때의 길이(처음 나타날 때 240ms, 버튼 180ms).
  // isInstant면 밝은 부분을 미끄러지지 않고 바로 옮긴다(확대·화면 크기 변경). 이전·다음만 300ms로 움직인다.
  function placeSpot(fadeMs, isInstant) {
    dimsEl.style.transitionDuration = (isMotionReduced() ? 0 : fadeMs === undefined ? DIM_APPEAR_MS : fadeMs) + 'ms';
    dimsEl.classList.toggle('is-instant', !!isInstant);
    if (!state.spot || !state.isSpotlightOn) {
      dimsEl.style.opacity = '0';
      return;
    }
    var el = state.spot.page.el;
    var box = state.spot.box;
    var width = docEl.offsetWidth;
    var height = docEl.scrollHeight;
    var left = Math.max(0, el.offsetLeft + box[0] * el.offsetWidth - SPOT_PADDING);
    var top = Math.max(0, el.offsetTop + box[1] * el.offsetHeight - SPOT_PADDING);
    var right = Math.min(width, el.offsetLeft + box[2] * el.offsetWidth + SPOT_PADDING);
    var bottom = Math.min(height, el.offsetTop + box[3] * el.offsetHeight + SPOT_PADDING);
    var r = SPOT_RADIUS;
    // 위 · 아래 · 왼쪽 · 오른쪽 판, 그리고 둥근 모서리 네 조각 [x, y, 너비, 높이]
    var rects = [
      [0, 0, width, top],
      [0, bottom, width, height - bottom],
      [0, top, left, bottom - top],
      [right, top, width - right, bottom - top],
      [left, top, r, r],
      [right - r, top, r, r],
      [left, bottom - r, r, r],
      [right - r, bottom - r, r, r],
    ];
    dimsEl.style.width = width + 'px';
    dimsEl.style.height = height + 'px';
    dimEls.forEach(function (dim, index) {
      var rect = rects[index];
      dim.style.left = rect[0] + 'px';
      dim.style.top = rect[1] + 'px';
      dim.style.width = Math.max(0, rect[2]) + 'px';
      dim.style.height = Math.max(0, rect[3]) + 'px';
    });
    // 처음 놓을 때 자리부터 잡고 다음 프레임에 나타나야 나타나는 동안 판이 미끄러지지 않는다.
    requestAnimationFrame(function () {
      dimsEl.style.opacity = '1';
      dimsEl.classList.remove('is-instant');
    });
  }
  function onResize() { placeSpot(0, true); }
  window.addEventListener('resize', onResize);

  function openDocument(message) {
    state.isSpotlightOn = message.isSpotlightOn;
    loadLibrary()
      .then(function (lib) {
        return lib.getDocument({ data: toBytes(message.data), cMapUrl: BASE + 'cmaps/', cMapPacked: true }).promise;
      })
      .then(function (pdf) {
        state.pdf = pdf;
        var tasks = [];
        for (var i = 1; i <= pdf.numPages; i++) tasks.push(pdf.getPage(i));
        return Promise.all(tasks);
      })
      .then(function (pdfPages) {
        buildPages(pdfPages);
        send({ type: 'loaded', pageCount: pdfPages.length });
        return focusHighlight(message.pageIndex, message.highlight);
      })
      .catch(function (error) {
        send({ type: 'error', message: String((error && error.message) || error) });
      });
  }

  // 쪽마다 비율에 맞는 빈 자리를 먼저 깔고, 화면 근처에 들어온 쪽만 그린다.
  function buildPages(pdfPages) {
    var observer = new IntersectionObserver(handleIntersection, { rootMargin: '150% 0px' });
    state.pages = pdfPages.map(function (pdfPage, index) {
      var viewport = pdfPage.getViewport({ scale: 1 });
      var el = document.createElement('div');
      el.className = 'page';
      el.dataset.index = String(index);
      el.style.aspectRatio = viewport.width + ' / ' + viewport.height;
      docEl.appendChild(el);
      observer.observe(el);
      return { pdfPage: pdfPage, width: viewport.width, height: viewport.height, el: el, canvas: null, renderedScale: 0, task: null };
    });
  }

  function handleIntersection(entries) {
    entries.forEach(function (entry) {
      var index = Number(entry.target.dataset.index);
      if (entry.isIntersecting) {
        state.visible.add(index);
        renderPage(index);
      } else {
        state.visible.delete(index);
        releasePage(index);
      }
    });
  }

  function renderPage(index) {
    var page = state.pages[index];
    var cssScale = page.el.clientWidth / page.width;
    var scale = cssScale * (window.devicePixelRatio || 1) * Math.min(state.zoom, MAX_RENDER_ZOOM);
    if (page.renderedScale >= scale * 0.95 || page.task) return;
    var viewport = page.pdfPage.getViewport({ scale: scale });
    var canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    page.task = page.pdfPage.render({ canvasContext: canvas.getContext('2d'), viewport: viewport });
    page.task.promise
      .then(function () {
        // 다 그린 뒤 바꿔 끼워 다시 그리는 동안 빈 화면이 보이지 않게 한다.
        if (page.canvas) page.canvas.remove();
        page.el.appendChild(canvas);
        page.canvas = canvas;
        page.renderedScale = scale;
      })
      .catch(function () {})
      .then(function () {
        page.task = null;
        if (state.visible.has(index)) renderPage(index); // 그리는 동안 배율이 바뀌었으면 다시
      });
  }

  function releasePage(index) {
    var page = state.pages[index];
    if (page.task) page.task.cancel();
    if (page.canvas) {
      page.canvas.width = 0;
      page.canvas.remove();
      page.canvas = null;
    }
    page.renderedScale = 0;
  }

  // 두 손가락 확대가 끝나면 보이는 쪽을 그 배율로 다시 그려 글자가 흐려지지 않게 한다.
  var zoomTimer = null;
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', function () {
      clearTimeout(zoomTimer);
      zoomTimer = setTimeout(function () {
        state.zoom = window.visualViewport.scale || 1;
        state.visible.forEach(renderPage);
      }, 200);
    });
    window.visualViewport.addEventListener('scroll', schedulePageCheck);
  }
  window.addEventListener('scroll', schedulePageCheck, { passive: true });

  var pageCheckQueued = false;
  function schedulePageCheck() {
    if (pageCheckQueued) return;
    pageCheckQueued = true;
    requestAnimationFrame(function () {
      pageCheckQueued = false;
      // 형광펜을 화면 위쪽 1/3에 맞추므로(scrollToBox) 같은 높이에 있는 쪽을 지금 쪽으로 본다.
      var viewport = window.visualViewport;
      var x = viewport ? viewport.offsetLeft + viewport.width / 2 : window.innerWidth / 2;
      var y = viewport ? viewport.offsetTop + viewport.height / 3 : window.innerHeight / 3;
      var hit = document.elementFromPoint(x, y);
      var pageEl = hit && hit.closest ? hit.closest('.page') : null;
      if (!pageEl) return;
      var index = Number(pageEl.dataset.index);
      if (index !== state.currentPage) {
        state.currentPage = index;
        send({ type: 'page', pageIndex: index });
      }
    });
  }

  // isMoving: 이전·다음으로 넘길 때. 화면을 300ms로 부드럽게 옮기고 밝은 부분도 따라 움직인다.
  function focusHighlight(pageIndex, highlight, isMoving) {
    state.highlight = highlight;
    var page = state.pages[pageIndex];
    if (!page) return Promise.resolve();
    if (!highlight || highlight.boxes.length === 0) {
      state.spot = null;
      placeSpot(DIM_TOGGLE_MS);
      state.baseZoom = 1;
      setLayoutZoom(1);
      scrollToBox(page, null, isMoving);
      return Promise.resolve();
    }
    var findText = highlight.focusText ? findTextBoxes(page, highlight.focusText, unionBox(highlight.boxes)) : Promise.resolve([]);
    return findText.then(function (textBoxes) {
      if (state.highlight !== highlight) return; // 그새 다른 근거로 바뀜
      var union = unionBox(textBoxes.length > 0 ? textBoxes : highlight.boxes);
      state.baseZoom = Math.min(MAX_FOCUS_ZOOM, Math.max(1, FOCUS_FILL / Math.max(union[2] - union[0], 0.01)));
      var isZoomChanging = Math.abs(state.layoutZoom - state.baseZoom) >= 0.01;
      state.spot = { page: page, box: union };
      setLayoutZoom(state.baseZoom);
      // 이전·다음에서 배율이 같으면 밝은 부분이 300ms로 따라 움직이고, 배율이 바뀌면 바로 옮긴다.
      placeSpot(DIM_APPEAR_MS, !isMoving || isZoomChanging);
      scrollToBox(page, union, isMoving);
    });
  }

  function unionBox(boxes) {
    return boxes.reduce(function (union, box) {
      return [Math.min(union[0], box[0]), Math.min(union[1], box[1]), Math.max(union[2], box[2]), Math.max(union[3], box[3])];
    }, [1, 1, 0, 0]);
  }

  // 쪽 너비를 배율만큼 넓힌다. 넓힌 만큼 두 손가락으로 다시 줄여 쪽 전체를 볼 수 있게 최소 배율을 낮춘다.
  function setLayoutZoom(zoom) {
    if (Math.abs(state.layoutZoom - zoom) < 0.01) return;
    state.layoutZoom = zoom;
    docEl.style.width = zoom * 100 + '%';
    if (viewportMeta) {
      viewportMeta.setAttribute('content', 'width=device-width, initial-scale=1, minimum-scale=' + (1 / zoom).toFixed(3) + ', maximum-scale=4, user-scalable=yes');
    }
    state.visible.forEach(renderPage); // 넓어진 너비에 맞춰 선명하게 다시 그린다
    placeSpot(0, true);
  }

  // 두 번 탭: 처음 배율이면 누른 자리를 가운데로 2배, 이미 키웠으면 처음 배율로 돌아간다(-813).
  var lastTap = null;
  var lastToggleAt = 0;
  function toggleZoomAt(clientX, clientY) {
    var now = Date.now();
    if (now - lastToggleAt < 500) return; // 터치 뒤 따라오는 dblclick을 한 번 더 받지 않는다
    lastToggleAt = now;
    var isZoomed = state.layoutZoom > state.baseZoom + 0.01;
    var target = isZoomed ? state.baseZoom : Math.min(MAX_TAP_ZOOM, state.baseZoom * 2);
    // 누른 자리(#doc 기준)를 손가락 아래에 둔 채 키우고 줄인다.
    var pointX = window.scrollX + clientX - docEl.offsetLeft;
    var pointY = window.scrollY + clientY - docEl.offsetTop;
    var fx = pointX / docEl.offsetWidth;
    var fy = pointY / docEl.offsetHeight;
    function commit() {
      docEl.style.transition = '';
      docEl.style.transform = '';
      setLayoutZoom(target);
      window.scrollTo(
        Math.max(0, fx * docEl.offsetWidth + docEl.offsetLeft - clientX),
        Math.max(0, fy * docEl.offsetHeight + docEl.offsetTop - clientY),
      );
      schedulePageCheck();
    }
    if (isMotionReduced()) {
      commit();
      return;
    }
    // 200ms 동안은 그림을 키우기만 하고(transform), 끝나면 실제 너비로 바꿔 다시 선명하게 그린다.
    docEl.style.transformOrigin = pointX + 'px ' + pointY + 'px';
    docEl.style.transition = 'transform ' + TAP_ZOOM_MS + 'ms ease-out';
    docEl.style.transform = 'scale(' + target / state.layoutZoom + ')';
    setTimeout(commit, TAP_ZOOM_MS);
  }
  document.addEventListener('touchend', function (event) {
    if (event.touches.length > 0 || event.changedTouches.length !== 1) return;
    var touch = event.changedTouches[0];
    var now = Date.now();
    if (lastTap && now - lastTap.at < 300 && Math.abs(touch.clientX - lastTap.x) < 30 && Math.abs(touch.clientY - lastTap.y) < 30) {
      lastTap = null;
      event.preventDefault();
      toggleZoomAt(touch.clientX, touch.clientY);
      return;
    }
    lastTap = { at: now, x: touch.clientX, y: touch.clientY };
  }, { passive: false });
  document.addEventListener('dblclick', function (event) {
    toggleZoomAt(event.clientX, event.clientY);
  });

  // 형광펜이 시트에 가리지 않게 화면 위쪽 1/3쯤, 가로로는 가운데 오도록 스크롤한다.
  function scrollToBox(page, box, isSmooth) {
    var top = page.el.offsetTop + (box ? box[1] * page.el.offsetHeight : 0);
    var left = box ? page.el.offsetLeft + ((box[0] + box[2]) / 2) * page.el.offsetWidth - window.innerWidth / 2 : 0;
    window.scrollTo({
      left: Math.max(0, left),
      top: Math.max(0, top - (box ? window.innerHeight / 3 : 8)),
      behavior: isSmooth && !isMotionReduced() ? 'smooth' : 'auto',
    });
    schedulePageCheck();
  }

  // 문구를 글자 조각에서 찾아, 조항 상자 안에 있는 것만 줄마다 하나의 상자로 합친다.
  function findTextBoxes(page, text, within) {
    return page.pdfPage.getTextContent().then(function (content) {
      var items = content.items.filter(function (item) { return item.str && item.str.trim(); });
      var target = normalize(text);
      for (var i = 0; i < items.length; i++) {
        var joined = '';
        for (var j = i; j < items.length; j++) {
          joined += normalize(items[j].str);
          if (!(joined.indexOf(target) === 0 || target.indexOf(joined) === 0)) break;
          if (joined.length >= target.length) {
            var boxes = items.slice(i, j + 1).map(function (item) { return toBox(page, item); });
            if (boxes.every(function (box) { return isInside(box, within); })) return mergeByLine(boxes);
            break;
          }
        }
      }
      return [];
    });
  }

  function normalize(value) { return value.replace(/\\s+/g, ''); }

  function toBox(page, item) {
    var x = item.transform[4];
    var y = item.transform[5];
    var height = item.height || Math.abs(item.transform[3]);
    return [x / page.width, (page.height - y - height) / page.height, (x + item.width) / page.width, (page.height - y) / page.height];
  }

  function isInside(box, within) {
    var margin = 0.01;
    return box[0] >= within[0] - margin && box[1] >= within[1] - margin && box[2] <= within[2] + margin && box[3] <= within[3] + margin;
  }

  function mergeByLine(boxes) {
    var lines = [];
    boxes.forEach(function (box) {
      var line = lines.find(function (candidate) { return Math.abs(candidate[1] - box[1]) < (box[3] - box[1]) / 2; });
      if (line) {
        line[0] = Math.min(line[0], box[0]); line[1] = Math.min(line[1], box[1]);
        line[2] = Math.max(line[2], box[2]); line[3] = Math.max(line[3], box[3]);
      } else {
        lines.push(box.slice());
      }
    });
    return lines;
  }

  loadLibrary().catch(function () {}); // 실패는 열 때 다시 부르며 알린다
  send({ type: 'ready' });
})();
</script>
</body>
</html>`;
}
