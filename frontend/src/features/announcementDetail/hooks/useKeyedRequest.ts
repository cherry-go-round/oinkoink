import { useEffect, useState } from 'react';

/**
 * 요청 키가 바뀔 때마다 `load`를 부르고 결과를 돌려준다. 지금 키의 결과가 오기 전에는 null이다.
 * 키가 null이면 부르지 않는다. A3·A4·A5 훅이 같이 쓴다.
 */
export function useKeyedRequest<T>(requestKey: string | null, load: () => Promise<T>): T | null {
  const [loaded, setLoaded] = useState<{ key: string; data: T } | null>(null);

  useEffect(() => {
    if (requestKey === null) {
      return;
    }
    let isCancelled = false;
    load()
      .then((data) => {
        if (!isCancelled) {
          setLoaded({ key: requestKey, data });
        }
      })
      // TODO(S15P31A303-179): 실패하면 해당 영역에 다시 시도를 보여 준다. 지금은 그 영역을 비워 둔다.
      .catch(() => undefined);
    return () => {
      isCancelled = true;
    };
    // load는 매 렌더 새로 만들어지므로 요청 키가 바뀔 때만 다시 부른다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey]);

  return loaded && loaded.key === requestKey ? loaded.data : null;
}
