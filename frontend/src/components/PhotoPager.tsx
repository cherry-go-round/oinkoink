import { Image } from 'expo-image';
import { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

/** 넘겨 볼 한 장 */
export interface PhotoSlide {
  key: string;
  uri: string;
  /** 화면 낭독기 이름. 예: '단지 사진', '26A 평면도' */
  label: string;
  /** 사진 아래쪽에 겹쳐 적는 한 줄. 예: '26A 평면도 · 출처: LH청약플러스'. 없으면 적지 않는다 */
  caption: string | null;
  /** 사진은 꽉 채우고(cover), 평면도는 잘리지 않게(contain) 보인다 */
  fit: 'cover' | 'contain';
}

interface PhotoPagerProps {
  slides: readonly PhotoSlide[];
  style?: StyleProp<ViewStyle>;
  /** 장이 없을 때 보이는 집 아이콘 크기 */
  iconSize?: number;
}

/**
 * 가로로 한 장씩 넘기는 사진 묶음(-739). 두 장 이상이면 오른쪽 위에 「1/3」을 적는다. 장이 없으면 집 아이콘이다.
 * 높이·모서리는 `style`로 정한다. 감싼 버튼(월드컵 카드)이 있어도 가로 넘기기는 이 묶음이 받는다.
 */
export function PhotoPager({ slides, style, iconSize = sizes.housingIcon }: PhotoPagerProps) {
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);

  function handleLayout(event: LayoutChangeEvent) {
    setWidth(event.nativeEvent.layout.width);
  }

  // 넘기는 도중에도 가까운 장으로 「n/m」을 바꾼다. 웹(react-native-web)은 넘기기 끝 이벤트가 없어 onScroll로 한다.
  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (width > 0) {
      setIndex(Math.round(event.nativeEvent.contentOffset.x / width));
    }
  }

  if (slides.length === 0) {
    return (
      <View style={[styles.container, style]}>
        <Image
          source={require('@/assets/icons/house.svg')}
          style={{ width: iconSize, height: iconSize }}
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, style]} onLayout={handleLayout}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={32}
        style={StyleSheet.absoluteFill}
      >
        {width > 0
          ? slides.map((slide) => (
              <View key={slide.key} style={[styles.slide, { width }]}>
                <Image
                  source={{ uri: slide.uri }}
                  accessibilityLabel={slide.label}
                  contentFit={slide.fit}
                  style={StyleSheet.absoluteFill}
                />
                {slide.caption ? (
                  <Text style={styles.caption} numberOfLines={1}>
                    {slide.caption}
                  </Text>
                ) : null}
              </View>
            ))
          : null}
      </ScrollView>
      {slides.length > 1 ? (
        <View style={styles.counter} pointerEvents="none">
          <Text style={styles.counterText}>
            {`${Math.min(index + 1, slides.length)}/${slides.length}`}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: colors.bgInfo,
  },
  slide: {
    height: '100%',
    backgroundColor: colors.surface,
  },
  caption: {
    ...textStyles.caption12Medium,
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing[12],
    paddingVertical: fineSpacing[6],
    color: colors.textInverse,
    backgroundColor: colors.overlay,
  },
  counter: {
    position: 'absolute',
    top: spacing[8],
    right: spacing[8],
    paddingHorizontal: spacing[8],
    paddingVertical: fineSpacing[2],
    borderRadius: radius[12],
    backgroundColor: colors.overlay,
  },
  counterText: {
    ...textStyles.caption11Medium,
    color: colors.textInverse,
  },
});
