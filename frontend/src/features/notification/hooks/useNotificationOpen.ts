import { router, usePathname, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { getNotificationPath } from '../push/notificationRoute';
import { addNotificationOpenListener } from '../push/pushNotificationEvents';

/**
 * 누른 알림의 화면을 연다. 화면을 열 수 없는 동안(준비 전·로그인 전·온보딩 중)에는 기억했다가
 * 열 수 있게 되면 연다(11/10 결정: 로그인 뒤 원래 대상으로). 카카오 공유 링크(-564)와 같은 방식이다.
 */
export function useNotificationOpen(canOpen: boolean) {
  const pathname = usePathname();
  const pendingPathRef = useRef<string | null>(null);
  // 알림을 누를 때마다 바꿔, 아래 효과가 기억한 주소를 다시 보게 한다.
  const [openRequestCount, setOpenRequestCount] = useState(0);

  useEffect(
    () =>
      addNotificationOpenListener((data) => {
        const path = getNotificationPath(data);
        if (path) {
          pendingPathRef.current = path;
          setOpenRequestCount((count) => count + 1);
        }
      }),
    [],
  );

  useEffect(() => {
    const path = pendingPathRef.current;
    if (!canOpen || !path) {
      return;
    }
    pendingPathRef.current = null;
    if (pathname !== path) {
      router.push(path as Href);
    }
  }, [canOpen, openRequestCount, pathname]);
}
