import { useCallback, useEffect, useState } from 'react';

export interface KeyedRequestState<T> {
  /** 지금 키의 결과. 불러오는 중이거나 실패했으면 null */
  data: T | null;
  /** 지금 키의 요청이 실패했으면 그 오류 */
  error: Error | null;
  /** 같은 키로 다시 부른다 */
  reload: () => void;
}

/**
 * 요청 키가 바뀔 때마다 `load`를 부르고 결과를 돌려준다. 지금 키의 결과가 오기 전에는 data가 null이다.
 * 키가 null이면 부르지 않는다. 공고 상세·공고 목록·근거 조회 훅이 같이 쓴다.
 */
export function useKeyedRequest<T>(
  requestKey: string | null,
  load: () => Promise<T>,
): KeyedRequestState<T> {
  const [reloadCount, setReloadCount] = useState(0);
  const [loaded, setLoaded] = useState<{
    key: string;
    data: T | null;
    error: Error | null;
  } | null>(null);
  const loadKey = requestKey === null ? null : `${requestKey}|${reloadCount}`;

  useEffect(() => {
    if (loadKey === null) {
      return;
    }
    let isCancelled = false;
    load()
      .then((data) => {
        if (!isCancelled) {
          setLoaded({ key: loadKey, data, error: null });
        }
      })
      .catch((error: Error) => {
        if (!isCancelled) {
          setLoaded({ key: loadKey, data: null, error });
        }
      });
    return () => {
      isCancelled = true;
    };
    // load는 매 렌더 새로 만들어지므로 요청 키가 바뀔 때만 다시 부른다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadKey]);

  const reload = useCallback(() => setReloadCount((count) => count + 1), []);
  const current = loaded && loaded.key === loadKey ? loaded : null;
  return { data: current?.data ?? null, error: current?.error ?? null, reload };
}
