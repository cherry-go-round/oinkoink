import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';

import { colors } from '@/theme/colors';
import { textStyles } from '@/theme/typography';

// Figma `S0 스플래시 · v3`(`1326:5426`). 로고 이미지는 글자 둘레 여백을 잘라 낸 640×169이다.
// Figma의 로고 박스 210px은 여백 있는 원본(887×296) 기준이라, 여백을 자른 이미지에서는 152px가 같은 글자 크기다(-467).
const LOGO_WIDTH = 152;
const LOGO_HEIGHT = Math.round((LOGO_WIDTH * 169) / 640);
const TAGLINE_GAP = 8;

// 움직임(-468): 로고가 0.6배·투명에서 1.08배로 커지며 나타나고(0~450ms) 1.0배로 자리 잡는다(450~700ms).
// 한 줄 소개는 450ms부터 흐리게 나타난다. 글꼴이 늦게 오면 온 뒤에 나타난다(웹은 글꼴 불러오기가 느리다).
// 둘 다 끝나고 잠깐 멈춘 뒤(약 1.2초) 첫 화면 준비도 끝났으면 걷어 낸다.
const LOGO_START_SCALE = 0.6;
const LOGO_OVERSHOOT_SCALE = 1.08;
const LOGO_GROW_DURATION = 450;
const LOGO_SETTLE_DURATION = 250;
const TAGLINE_FADE_DURATION = 400;
const HOLD_DURATION = 300;
const EXIT_DURATION = 250;

interface LaunchSplashProps {
  /** 글꼴을 다 불러왔는지. 그 전에는 한 줄 소개를 그리지 않아 시스템 글꼴이 먼저 보이지 않게 한다 */
  isFontReady: boolean;
  /** 첫 화면을 보여 줄 준비(글꼴·저장된 로그인 정보)가 끝났는지. 끝나야 스플래시를 걷어 낸다 */
  isAppReady: boolean;
  /** 처음 그려졌을 때. OS 스플래시를 내리는 데 쓴다 */
  onLayout?: (event: LayoutChangeEvent) => void;
  /** 등장 움직임과 걷어 내기가 모두 끝났을 때 */
  onFinish: () => void;
}

/**
 * 앱을 켤 때 OS 스플래시(흰 화면)에 이어 보이는 흰 화면. 로고가 커지며 나타나고 한 줄 소개가 뒤따른다.
 * 기기에서 「동작 줄이기」를 켰으면 움직이지 않고 최종 모습을 바로 보인다.
 */
export function LaunchSplash({ isFontReady, isAppReady, onLayout, onFinish }: LaunchSplashProps) {
  // 한 번 만든 값을 계속 쓴다(SheetModal과 같은 방식).
  const [logoOpacity] = useState(() => new Animated.Value(0));
  const [logoScale] = useState(() => new Animated.Value(LOGO_START_SCALE));
  const [taglineOpacity] = useState(() => new Animated.Value(0));
  const [splashOpacity] = useState(() => new Animated.Value(1));
  // 「동작 줄이기」 확인 결과. 확인 전(null)에는 아무것도 움직이지 않는다.
  const [isReduceMotion, setIsReduceMotion] = useState<boolean | null>(null);
  // 등장 움직임이 끝났는지. 「동작 줄이기」면 움직이지 않으므로 처음부터 끝난 것으로 본다.
  const [isLogoAnimationDone, setIsLogoAnimationDone] = useState(false);
  const [isTaglineAnimationDone, setIsTaglineAnimationDone] = useState(false);
  const isLogoDone = isReduceMotion === true || isLogoAnimationDone;
  const isTaglineDone = isReduceMotion === true ? isFontReady : isTaglineAnimationDone;
  // 한 줄 소개를 로고 등장 450ms 뒤에 맞추려고 로고가 움직이기 시작한 시각을 둔다.
  const logoStartedAtRef = useRef<number | null>(null);

  useEffect(() => {
    let isCancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((isEnabled) => {
        if (!isCancelled) {
          setIsReduceMotion(isEnabled);
        }
      });
    return () => {
      isCancelled = true;
    };
  }, []);

  useEffect(() => {
    if (isReduceMotion === null) {
      return;
    }
    if (isReduceMotion) {
      logoOpacity.setValue(1);
      logoScale.setValue(1);
      return;
    }
    logoStartedAtRef.current = Date.now();
    Animated.parallel([
      Animated.timing(logoOpacity, {
        toValue: 1,
        duration: LOGO_GROW_DURATION,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.timing(logoScale, {
          toValue: LOGO_OVERSHOOT_SCALE,
          duration: LOGO_GROW_DURATION,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(logoScale, {
          toValue: 1,
          duration: LOGO_SETTLE_DURATION,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    ]).start(() => setIsLogoAnimationDone(true));
  }, [isReduceMotion, logoOpacity, logoScale]);

  // 글꼴이 준비되면 한 줄 소개를 나타낸다. 로고가 다 커지기(450ms) 전이면 그때까지 기다린다.
  useEffect(() => {
    if (!isFontReady || isReduceMotion === null) {
      return;
    }
    if (isReduceMotion) {
      taglineOpacity.setValue(1);
      return;
    }
    const elapsed = Date.now() - (logoStartedAtRef.current ?? Date.now());
    Animated.sequence([
      Animated.delay(Math.max(0, LOGO_GROW_DURATION - elapsed)),
      Animated.timing(taglineOpacity, {
        toValue: 1,
        duration: TAGLINE_FADE_DURATION,
        useNativeDriver: true,
      }),
    ]).start(() => setIsTaglineAnimationDone(true));
  }, [isFontReady, isReduceMotion, taglineOpacity]);

  // 로고·한 줄 소개가 다 나타나고 첫 화면도 준비됐으면, 잠깐 멈춘 뒤 흐리게 걷어 낸다.
  // 준비가 늦으면 다 될 때까지 최종 모습으로 기다린다.
  useEffect(() => {
    if (!isLogoDone || !isTaglineDone || !isAppReady) {
      return;
    }
    Animated.sequence([
      Animated.delay(isReduceMotion ? 0 : HOLD_DURATION),
      Animated.timing(splashOpacity, {
        toValue: 0,
        duration: EXIT_DURATION,
        useNativeDriver: true,
      }),
    ]).start(() => onFinish());
  }, [isLogoDone, isTaglineDone, isAppReady, isReduceMotion, splashOpacity, onFinish]);

  return (
    <Animated.View
      style={[styles.container, { opacity: splashOpacity }]}
      onLayout={onLayout}
      accessibilityLabel="어디살까"
    >
      <View style={styles.taglineSlot}>
        {isFontReady ? (
          <Animated.Text style={[styles.tagline, { opacity: taglineOpacity }]}>
            <Text style={styles.taglineAccent}>내 조건</Text>대로 찾는 공공임대
          </Animated.Text>
        ) : null}
      </View>
      <Animated.Image
        source={require('@/assets/images/brand/logo-wordmark.png')}
        resizeMode="contain"
        style={[styles.logo, { opacity: logoOpacity, transform: [{ scale: logoScale }] }]}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: TAGLINE_GAP,
    backgroundColor: colors.surface,
  },
  // 글꼴을 불러오기 전에도 자리를 잡아 두어, 한 줄 소개가 나타날 때 로고가 밀려나지 않게 한다.
  taglineSlot: {
    height: textStyles.body18Medium.lineHeight,
    justifyContent: 'center',
  },
  tagline: {
    ...textStyles.body18Medium,
    textAlign: 'center',
    color: colors.textSecondary,
  },
  taglineAccent: {
    fontFamily: textStyles.title18Bold.fontFamily,
    color: colors.textAccent,
  },
  logo: {
    width: LOGO_WIDTH,
    height: LOGO_HEIGHT,
  },
});
