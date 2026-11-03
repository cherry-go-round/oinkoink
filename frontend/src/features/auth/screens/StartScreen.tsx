import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { MockScenarioSwitcher } from '../components/MockScenarioSwitcher';
import { getAuthErrorMessage } from '../errorMessages';
import { useAuth } from '../hooks/useAuth';
import { requestKakaoAuthorizationCode } from '../kakaoAuthorization';
import { DEFAULT_MOCK_LOGIN_SCENARIO, type MockLoginScenarioKey } from '../mocks';

const MASCOT_SIZE = 148;
// Figma 초안 H0의 세로 간격(18px). 4/8 그리드 밖 값이다.
const STACK_GAP = 18;

/**
 * H0 시작(Figma 초안 `94:660`).
 * - 시작하기 → 약관 동의(H2) → 카카오 로그인 → 가입
 * - 카카오로 로그인 → 바로 카카오 로그인(누르면 카카오로 넘어가는 것이 드러나게 초안의 '로그인'을 바꿈). 기존 회원이면 로그인 상태가 되어 루트 레이아웃이 Home(온보딩 미완료면
 *   온보딩)으로 옮기고, 신규 회원이면 약관 동의(H2)로 보내 카카오를 다시 거치지 않고 가입한다.
 * 별도 로그인 화면(초안 H1)은 버튼 하나만 누르는 중간 화면이라 두지 않는다(11/02 결정).
 * - 아이디·비밀번호 → 시연용 테스트 계정 로그인(-399). 아이디로 가입하는 기능은 없다.
 */
export function StartScreen() {
  const { loginWithKakao, loginWithPassword } = useAuth();
  const [mockScenario, setMockScenario] = useState<MockLoginScenarioKey>(
    DEFAULT_MOCK_LOGIN_SCENARIO,
  );
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const canSubmitPassword = loginId.trim() !== '' && password !== '' && !isLoggingIn;

  // 시연용 테스트 계정 로그인(-399). 성공하면 로그인 상태가 되어 루트 레이아웃이 Home/온보딩으로 옮긴다.
  async function handlePasswordLoginPress() {
    if (!canSubmitPassword) {
      return;
    }
    setIsLoggingIn(true);
    setErrorMessage(null);
    try {
      await loginWithPassword(loginId.trim(), password);
    } catch (error) {
      setErrorMessage(
        getAuthErrorMessage(error, '로그인하지 못했어요. 잠시 후 다시 시도해 주세요.'),
      );
    } finally {
      setIsLoggingIn(false);
    }
  }

  async function handleLoginPress() {
    setIsLoggingIn(true);
    setErrorMessage(null);
    try {
      const authorizationCode = await requestKakaoAuthorizationCode(mockScenario);
      if (!authorizationCode) {
        return;
      }
      const status = await loginWithKakao(authorizationCode);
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
      <KeyboardAvoidingView
        style={styles.keyboardArea}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.intro}>
          <Image
            source={require('@/assets/images/mascot/pig-welcome.png')}
            contentFit="contain"
            style={styles.mascot}
          />
          <Text style={styles.title}>어디살까</Text>
          <Text style={styles.description}>
            {'내 조건에 맞는 공공임대 공고를\n쉽게 찾고 이해해요.'}
          </Text>
          <MockScenarioSwitcher activeScenario={mockScenario} onScenarioChange={setMockScenario} />
        </View>
        <View style={styles.actions}>
          <View style={styles.loginForm}>
            <TextInput
              value={loginId}
              onChangeText={setLoginId}
              placeholder="아이디"
              placeholderTextColor={colors.textSecondary}
              accessibilityLabel="아이디"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="username"
              returnKeyType="next"
              editable={!isLoggingIn}
              style={styles.input}
            />
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="비밀번호"
              placeholderTextColor={colors.textSecondary}
              accessibilityLabel="비밀번호"
              secureTextEntry
              autoCapitalize="none"
              autoComplete="password"
              returnKeyType="done"
              onSubmitEditing={handlePasswordLoginPress}
              editable={!isLoggingIn}
              style={styles.input}
            />
            <Button
              label="로그인"
              variant="light"
              onPress={handlePasswordLoginPress}
              isDisabled={!canSubmitPassword}
            />
          </View>
          {errorMessage ? <Text style={styles.error}>{errorMessage}</Text> : null}
          <Button
            label="시작하기"
            onPress={() => router.push('/signup')}
            isDisabled={isLoggingIn}
          />
          {isLoggingIn ? (
            <ActivityIndicator color={colors.textAccent} style={styles.loginLoading} />
          ) : (
            <Pressable accessibilityRole="button" hitSlop={spacing[8]} onPress={handleLoginPress}>
              <Text style={styles.loginLink}>이미 계정이 있어요 · 카카오로 로그인</Text>
            </Pressable>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: spacing[20],
    backgroundColor: colors.surface,
  },
  keyboardArea: {
    flex: 1,
  },
  intro: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: STACK_GAP,
  },
  mascot: {
    width: MASCOT_SIZE,
    height: MASCOT_SIZE,
  },
  title: {
    ...textStyles.title28Bold,
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.body16Regular,
    textAlign: 'center',
    color: colors.textSecondary,
  },
  actions: {
    alignItems: 'center',
    gap: STACK_GAP,
    paddingBottom: spacing[32],
  },
  loginForm: {
    alignSelf: 'stretch',
    gap: spacing[8],
  },
  // Android TextInput은 lineHeight를 주면 글자 윗부분이 잘려서 줄 높이를 뺀다(InterestRegionSheet와 같음).
  input: {
    fontFamily: textStyles.body14Regular.fontFamily,
    fontSize: textStyles.body14Regular.fontSize,
    letterSpacing: textStyles.body14Regular.letterSpacing,
    height: sizes.searchBoxHeight,
    paddingHorizontal: spacing[12],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
    color: colors.textPrimary,
  },
  loginLink: {
    ...textStyles.body14Regular,
    color: colors.textAccent,
  },
  // 링크 글자 높이(22px)에 맞춰 로딩 중에도 버튼 아래 자리가 흔들리지 않게 한다.
  loginLoading: {
    height: textStyles.body14Regular.lineHeight,
  },
  error: {
    ...textStyles.caption12Medium,
    textAlign: 'center',
    color: colors.statusError,
  },
});
