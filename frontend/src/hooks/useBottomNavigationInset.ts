import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { sizes } from '@/theme/spacing';

/** 하단 탭바 아래 여백. Figma 24, 폰의 아래 안전 영역(제스처 바 등)이 더 크면 그만큼. */
export function getBottomNavigationBottomPadding(insetBottom: number): number {
  return Math.max(sizes.bottomNavigationBottomPadding, insetBottom);
}

/**
 * 하단 탭바가 화면 내용 위에 겹쳐 있어(-704), 탭 화면이 스크롤 끝 여백에 더해야 하는 높이(탭바 전체 높이).
 * 마지막 내용과 토스트가 탭바에 가리지 않게 쓴다. 탭 아이콘을 불러오지 않도록 탭바 컴포넌트와 파일을 나눴다.
 */
export function useBottomNavigationInset(): number {
  const insets = useSafeAreaInsets();
  return (
    sizes.bottomNavigationTopPadding +
    sizes.bottomNavigationItemHeight +
    getBottomNavigationBottomPadding(insets.bottom)
  );
}
