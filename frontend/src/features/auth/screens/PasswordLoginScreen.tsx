import { router } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { TopBar } from '@/components/TopBar';
import { FieldBox, fieldTextStyle } from '@/features/onboarding/components/FieldBox';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getAuthErrorMessage } from '../errorMessages';
import { useAuth } from '../hooks/useAuth';

type FocusedField = 'loginId' | 'password' | null;

/**
 * H1 아이디 로그인(-467, Figma v3 `H1 아이디 로그인 · v3`). 시작 화면(H0)의 「아이디로 시작하기」로 온다.
 * 성공하면 로그인 상태가 되어 루트 레이아웃이 Home(온보딩 미완료면 온보딩)으로 옮긴다.
 * 계정이 없으면 아래 링크로 아이디 가입(약관 동의 H2 → H3)으로 간다.
 */
export function PasswordLoginScreen() {
  const { loginWithPassword } = useAuth();
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [focusedField, setFocusedField] = useState<FocusedField>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const canSubmit = loginId.trim() !== '' && password !== '' && !isLoggingIn;

  function handleBackPress() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/start');
    }
  }

  async function handleLoginPress() {
    if (!canSubmit) {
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

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <TopBar title="아이디로 로그인" onBackPress={handleBackPress} />
      <KeyboardAvoidingView
        style={styles.keyboardArea}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>{'아이디와 비밀번호를\n입력해 주세요'}</Text>
          <FieldBox label="아이디" isFocused={focusedField === 'loginId'}>
            <TextInput
              value={loginId}
              onChangeText={setLoginId}
              onFocus={() => setFocusedField('loginId')}
              onBlur={() => setFocusedField(null)}
              placeholder="아이디를 입력해 주세요"
              placeholderTextColor={colors.textMuted}
              accessibilityLabel="아이디"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="username"
              returnKeyType="next"
              editable={!isLoggingIn}
              style={styles.input}
            />
          </FieldBox>
          <FieldBox label="비밀번호" isFocused={focusedField === 'password'}>
            <TextInput
              value={password}
              onChangeText={setPassword}
              onFocus={() => setFocusedField('password')}
              onBlur={() => setFocusedField(null)}
              placeholder="비밀번호를 입력해 주세요"
              placeholderTextColor={colors.textMuted}
              accessibilityLabel="비밀번호"
              secureTextEntry
              autoCapitalize="none"
              autoComplete="password"
              returnKeyType="done"
              onSubmitEditing={handleLoginPress}
              editable={!isLoggingIn}
              style={styles.input}
            />
          </FieldBox>
        </ScrollView>
        <View style={styles.footer}>
          {errorMessage ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {errorMessage}
            </Text>
          ) : null}
          <Button label="로그인" onPress={handleLoginPress} isDisabled={!canSubmit} />
          <Pressable
            accessibilityRole="button"
            hitSlop={spacing[8]}
            onPress={() => router.push({ pathname: '/signup', params: { method: 'id' } })}
          >
            <Text style={styles.signupLink}>아직 아이디가 없어요 · 회원가입</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  keyboardArea: {
    flex: 1,
  },
  content: {
    gap: spacing[16],
    paddingTop: spacing[24],
    paddingHorizontal: spacing[20],
  },
  title: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  // 온보딩 DateField와 같은 입력칸 글자. Android TextInput은 lineHeight를 주면 글자 윗부분이 잘려서 뺀다.
  input: {
    fontFamily: fieldTextStyle.fontFamily,
    fontSize: fieldTextStyle.fontSize,
    letterSpacing: fieldTextStyle.letterSpacing,
    color: fieldTextStyle.color,
    flex: 1,
    minWidth: 0,
    height: '100%',
    paddingVertical: 0,
  },
  footer: {
    alignItems: 'center',
    gap: spacing[16],
    paddingHorizontal: spacing[20],
    paddingBottom: spacing[32],
  },
  error: {
    ...textStyles.caption12Medium,
    textAlign: 'center',
    color: colors.statusError,
  },
  signupLink: {
    ...textStyles.body14Regular,
    color: colors.textAccent,
  },
});
