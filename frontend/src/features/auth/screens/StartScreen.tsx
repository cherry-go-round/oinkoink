import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MockScenarioSwitcher } from '@/components/MockScenarioSwitcher';
import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getAuthErrorMessage } from '../errorMessages';
import { useAuth } from '../hooks/useAuth';
import { requestKakaoCredential } from '../kakaoAuthorization';
import {
  DEFAULT_MOCK_LOGIN_SCENARIO,
  mockLoginScenarios,
  type MockLoginScenarioKey,
} from '../mocks';

// Figma v3 `H0 시작 · v3`(`1326:5431`). 로고 이미지는 글자 둘레 여백을 잘라 낸 640×169이다.
// Figma의 로고 박스 180×60은 여백 있는 원본(887×296) 기준이라, 여백을 자른 이미지에서는 130px가 같은 글자 크기다.
const LOGO_WIDTH = 130;
const LOGO_HEIGHT = Math.round((LOGO_WIDTH * 169) / 640);
const BRAND_TOP_INSET = 150;
// 한 줄 소개와 로고 사이. 로고 여백을 잘라 내기 전 시안과 같은 거리(약 17px)가 되게 둔다.
const TAGLINE_LOGO_GAP = 16;
// 로고 이미지가 낮아진 만큼(60→34px) 더해 구분선 자리를 시안과 같게 둔다.
const DIVIDER_TOP_GAP = 94;
const BUTTON_ICON_SIZE = 18;

/**
 * H0 시작(-467, Figma v3). 「로그인/회원가입」 아래 두 길만 둔다.
 * - 카카오 로그인 → 기존 회원이면 로그인 상태가 되어 루트 레이아웃이 Home(온보딩 미완료면 온보딩)으로 옮기고,
 *   신규 회원이면 약관 동의(H2)로 보내 카카오를 다시 거치지 않고 가입한다.
 *   레이블은 일반 카카오 로그인 표준 문구 「카카오 로그인」이다(카카오싱크가 아님).
 * - 아이디로 시작하기 → 아이디 로그인(H1). 계정이 없으면 거기서 회원가입으로 간다.
 */
export function StartScreen() {
  const { loginWithKakao } = useAuth();
  const [mockScenario, setMockScenario] = useState<MockLoginScenarioKey>(
    DEFAULT_MOCK_LOGIN_SCENARIO,
  );
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleKakaoLoginPress() {
    setIsLoggingIn(true);
    setErrorMessage(null);
    try {
      const credential = await requestKakaoCredential(mockScenario);
      if (!credential) {
        return;
      }
      const status = await loginWithKakao(credential);
      if (status === 'SIGNUP_REQUIRED') {
        router.push('/signup');
      }
    } catch (error) {
      setErrorMessage(
        getAuthErrorMessage(error, '로그인하지 못했어요. 잠시 후 다시 시도해 주세요.'),
      );
    } finally {
      setIsLoggingIn(false);
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.brand}>
        <Text style={styles.tagline}>
          <Text style={styles.taglineAccent}>내 조건</Text>대로 찾는 공공임대
        </Text>
        <Image
          source={require('@/assets/images/brand/logo-wordmark.png')}
          contentFit="contain"
          style={styles.logo}
          accessibilityLabel="어디살까"
        />
      </View>
      <View style={styles.divider}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerLabel}>로그인/회원가입</Text>
        <View style={styles.dividerLine} />
      </View>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: isLoggingIn }}
          disabled={isLoggingIn}
          onPress={handleKakaoLoginPress}
          style={[styles.button, styles.kakaoButton]}
        >
          {isLoggingIn ? (
            <ActivityIndicator color={colors.kakaoLabel} />
          ) : (
            <>
              <Image
                source={require('@/assets/icons/kakao-symbol.svg')}
                style={styles.buttonIcon}
              />
              <Text style={[styles.buttonLabel, styles.kakaoLabel]}>카카오 로그인</Text>
            </>
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: isLoggingIn }}
          disabled={isLoggingIn}
          onPress={() => router.push('/login')}
          style={[styles.button, styles.idButton]}
        >
          <Image source={require('@/assets/icons/person.svg')} style={styles.buttonIcon} />
          <Text style={[styles.buttonLabel, styles.idLabel]}>아이디로 시작하기</Text>
        </Pressable>
        {errorMessage ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {errorMessage}
          </Text>
        ) : null}
        <MockScenarioSwitcher
          title="개발용 · 카카오 로그인 결과"
          scenarios={mockLoginScenarios}
          activeScenario={mockScenario}
          onScenarioChange={setMockScenario}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: spacing[20],
    backgroundColor: colors.surface,
  },
  brand: {
    alignItems: 'center',
    gap: TAGLINE_LOGO_GAP,
    paddingTop: BRAND_TOP_INSET,
  },
  tagline: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  taglineAccent: {
    fontFamily: textStyles.body14Bold.fontFamily,
    color: colors.textAccent,
  },
  logo: {
    width: LOGO_WIDTH,
    height: LOGO_HEIGHT,
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    paddingTop: DIVIDER_TOP_GAP,
    paddingBottom: spacing[20],
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  dividerLabel: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  actions: {
    gap: spacing[12],
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[8],
    // 카카오 로그인 표준 버튼(높이 45px·모서리 12px)에 맞춰 기본 버튼(56px)보다 낮게 둔다. 아이디 버튼도 같은 크기.
    height: sizes.buttonMedium,
    borderRadius: radius[12],
  },
  kakaoButton: {
    backgroundColor: colors.kakaoContainer,
  },
  idButton: {
    backgroundColor: colors.bgInfo,
  },
  buttonIcon: {
    width: BUTTON_ICON_SIZE,
    height: BUTTON_ICON_SIZE,
  },
  buttonLabel: {
    ...textStyles.button16Bold,
  },
  kakaoLabel: {
    color: colors.kakaoLabel,
  },
  idLabel: {
    color: colors.textAccent,
  },
  error: {
    ...textStyles.caption12Medium,
    textAlign: 'center',
    color: colors.statusError,
  },
});
