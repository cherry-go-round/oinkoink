import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors, searchBarShadow } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { getRegionSummary, getRegionTitle } from '@/utils/region/region';
import type { InterestRegion } from '@/utils/region/types';

// Figma 「메모 · 홈 모션」 ②③④
const MASCOT_DROP = 12; // 착지 전 위로 띄운 거리
const MASCOT_DROP_DURATION = 400;
const MASCOT_SHADOW_START_SCALE = 0.6;
const MASCOT_HOP = 6; // 누르면 뛰는 높이
const MASCOT_HOP_DURATION = 300;
const TITLE_CROSSFADE_DURATION = 150;
const SEARCH_PRESSED_SCALE = 0.98;
const SEARCH_PRESS_DURATION = 100;

interface HomeHeroProps {
  /** 관심 지역. 읽기 전(null)에는 제목을 비워 둔다 */
  regions: InterestRegion[] | null;
  /** 지역 제목을 눌렀을 때. 관심 지역 선택 화면을 연다 */
  onRegionPress: () => void;
  /** 앱을 처음 열었을 때만 true. 돼지가 위에서 내려와 검색바에 착지한다 */
  isEntering: boolean;
}

/**
 * 홈 히어로(Figma 홈 확정 `1987:1850`·`1987:1858`). 관심 지역 제목 ⌄ + 설명, 그 아래 공고 검색바.
 * 돼지(Brand/Mascot · pig-gentle-tilt)는 검색바 위에 서 있도록 검색바보다 나중에 그린다.
 * 「동작 줄이기」면 이동·크기 변화 없이 페이드만 쓴다.
 */
export function HomeHero({ regions, onRegionPress, isEntering }: HomeHeroProps) {
  const isReduceMotion = useReduceMotion();
  // 낭독 이름표는 고른 시·도를 모두, 보이는 제목은 3곳부터 「서울 외 2곳」으로 줄인다(-714).
  const summary = regions === null ? '' : getRegionSummary(regions, '·');
  const title = useCrossfadeText(regions === null ? '' : getRegionTitle(regions), isReduceMotion);
  const [searchScale] = useState(() => new Animated.Value(1));
  const mascot = useMascotMotion(isEntering, isReduceMotion);

  function animateSearchScale(toValue: number) {
    if (isReduceMotion) {
      return;
    }
    Animated.timing(searchScale, {
      toValue,
      duration: SEARCH_PRESS_DURATION,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }

  return (
    <View>
      <View style={styles.hero}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`관심 지역 ${summary} 바꾸기`}
          onPress={onRegionPress}
          style={styles.regionRow}
        >
          <Animated.Text style={[styles.region, { opacity: title.opacity }]} numberOfLines={1}>
            {title.text}
          </Animated.Text>
          <Icon name="chevron-down" size={24} color={colors.textAccent} />
        </Pressable>
        <Text style={styles.description}>관심 지역 공고를 모아 봤어요</Text>
      </View>

      {/* 입력칸이 아니라 공고 검색 화면으로 가는 버튼. 누르는 동안 0.98배(100ms). */}
      <Pressable
        accessibilityRole="search"
        accessibilityLabel="공고 검색"
        onPress={() => router.push('/announcements/search')}
        onPressIn={() => animateSearchScale(SEARCH_PRESSED_SCALE)}
        onPressOut={() => animateSearchScale(1)}
      >
        <Animated.View style={[styles.searchBar, { transform: [{ scale: searchScale }] }]}>
          <Icon name="search" size={20} color={colors.iconInactive} />
          <Text style={styles.searchPlaceholder} numberOfLines={1}>
            공고명, 지역, 단지명으로 검색
          </Text>
        </Animated.View>
      </Pressable>

      {/* 발 그림자는 Figma에서 흐림까지 그린 이미지(iOS는 흐림 필터가 없어서). */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.mascotShadow,
          { opacity: mascot.opacity, transform: [{ scale: mascot.shadowScale }] },
        ]}
      >
        <Image
          source={require('@/assets/images/mascot/pig-shadow.png')}
          style={styles.mascotShadowImage}
          accessible={false}
        />
      </Animated.View>
      {/* 장식이라 화면 낭독기에서는 숨기고, 누르면 한 번 콩 뛴다. */}
      <Pressable
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        onPress={mascot.hop}
        style={styles.mascotButton}
      >
        <Animated.View
          style={{ opacity: mascot.opacity, transform: [{ translateY: mascot.translateY }] }}
        >
          <Image
            source={require('@/assets/images/mascot/pig-gentle-tilt.png')}
            contentFit="contain"
            style={styles.mascot}
            accessibilityIgnoresInvertColors
          />
        </Animated.View>
      </Pressable>
    </View>
  );
}

/**
 * 글자가 바뀌면 사라졌다가 새 글자로 나타난다(합쳐서 150ms). 처음 채워질 때와 「동작 줄이기」면 바로 바뀐다.
 * 정리할 때는 아직 끝나지 않은 사라지기만 멈춘다. RN `Animated.timing`의 `stop()`은 값 자체를 멈춰서, 끝난 사라지기를
 * 멈추면 새 글자로 바꾼 뒤 시작한 나타나기까지 멈추고 제목이 투명하게 남는다(-711).
 */
function useCrossfadeText(text: string, isReduceMotion: boolean) {
  const [shownText, setShownText] = useState(text);
  const [opacity] = useState(() => new Animated.Value(1));
  if (shownText !== text && (shownText === '' || isReduceMotion)) {
    setShownText(text);
  }

  useEffect(() => {
    if (isReduceMotion) {
      opacity.setValue(1);
      return;
    }
    if (text === shownText) {
      return;
    }
    const half = TITLE_CROSSFADE_DURATION / 2;
    let isFadeOutDone = false;
    const fadeOut = Animated.timing(opacity, { toValue: 0, duration: half, useNativeDriver: true });
    fadeOut.start(({ finished }) => {
      if (!finished) {
        return;
      }
      isFadeOutDone = true;
      setShownText(text);
      Animated.timing(opacity, { toValue: 1, duration: half, useNativeDriver: true }).start();
    });
    return () => {
      if (!isFadeOutDone) {
        fadeOut.stop();
      }
    };
  }, [isReduceMotion, opacity, shownText, text]);

  return { text: shownText, opacity };
}

/** 돼지 착지(처음 열 때)와 누르면 콩. 「동작 줄이기」면 착지 대신 페이드인만, 콩은 없다. */
function useMascotMotion(isEntering: boolean, isReduceMotion: boolean) {
  const [translateY] = useState(() => new Animated.Value(isEntering ? -MASCOT_DROP : 0));
  const [shadowScale] = useState(
    () => new Animated.Value(isEntering ? MASCOT_SHADOW_START_SCALE : 1),
  );
  const [opacity] = useState(() => new Animated.Value(isEntering ? 0 : 1));

  useEffect(() => {
    if (!isEntering) {
      return;
    }
    const easing = Easing.out(Easing.back(1.5));
    const animation = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: MASCOT_DROP_DURATION / 2,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: MASCOT_DROP_DURATION,
        easing,
        useNativeDriver: true,
      }),
      Animated.timing(shadowScale, {
        toValue: 1,
        duration: MASCOT_DROP_DURATION,
        easing,
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [isEntering, opacity, shadowScale, translateY]);

  // 「동작 줄이기」를 늦게 알게 되면 위치·크기는 바로 제자리로 둔다.
  useEffect(() => {
    if (isReduceMotion) {
      translateY.setValue(0);
      shadowScale.setValue(1);
    }
  }, [isReduceMotion, shadowScale, translateY]);

  function hop() {
    if (isReduceMotion) {
      return;
    }
    const half = MASCOT_HOP_DURATION / 2;
    Animated.sequence([
      Animated.timing(translateY, {
        toValue: -MASCOT_HOP,
        duration: half,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: half,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start();
  }

  return { translateY, shadowScale, opacity, hop };
}

const styles = StyleSheet.create({
  hero: {
    justifyContent: 'flex-end',
    gap: fineSpacing[2],
    height: sizes.heroHeight,
    paddingLeft: spacing[20],
    paddingRight: sizes.heroCopyRightInset,
    paddingBottom: spacing[20],
  },
  regionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing[4],
    maxWidth: '100%',
  },
  region: {
    ...textStyles.title28Bold,
    flexShrink: 1,
    color: colors.textAccent,
  },
  description: {
    ...textStyles.body16Regular,
    color: colors.textSecondary,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
    height: sizes.searchFieldHeight,
    marginHorizontal: spacing[20],
    paddingHorizontal: spacing[16],
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    boxShadow: searchBarShadow,
  },
  searchPlaceholder: {
    ...textStyles.body16Regular,
    flex: 1,
    color: colors.iconInactive,
  },
  mascotShadow: {
    position: 'absolute',
    top: sizes.heroMascotShadowTop,
    right: sizes.heroMascotShadowRight,
  },
  mascotShadowImage: {
    width: sizes.heroMascotShadowWidth,
    height: sizes.heroMascotShadowHeight,
  },
  mascotButton: {
    position: 'absolute',
    top: sizes.heroMascotTop,
    right: sizes.heroMascotRight,
  },
  mascot: {
    width: sizes.heroMascotImage,
    height: sizes.heroMascotImage,
  },
});
