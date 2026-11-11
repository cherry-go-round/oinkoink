import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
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
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  getLoginIdError,
  getPasswordConfirmError,
  getPasswordError,
  isCredentialValid,
  LOGIN_ID_RULE_TEXT,
  PASSWORD_RULE_TEXT,
} from '../credentialRules';
import { getAuthErrorMessage } from '../errorMessages';
import { useAuth } from '../hooks/useAuth';
import { useLoginIdAvailability, type LoginIdAvailability } from '../hooks/useLoginIdAvailability';
import { TERMS } from '../terms';
import type { TermId } from '../types';

type FocusedField = 'loginId' | 'password' | 'passwordConfirm' | null;
type HintTone = 'neutral' | 'success' | 'error';

const AVAILABILITY_HINTS: Record<LoginIdAvailability, { text: string; tone: HintTone } | null> = {
  idle: null,
  checking: { text: '쓸 수 있는 아이디인지 확인하고 있어요', tone: 'neutral' },
  available: { text: '사용할 수 있는 아이디예요', tone: 'success' },
  taken: { text: '이미 쓰는 아이디예요. 다른 아이디를 입력해 주세요.', tone: 'error' },
  unknown: null,
};

/** 약관 동의(H2)에서 넘겨받은 약관 id 문자열(`service,privacy`)을 아는 id만 남겨 바꾼다. */
function parseAgreedTermIds(value: string | undefined): TermId[] {
  const ids = (value ?? '').split(',');
  return TERMS.map((term) => term.id).filter((id) => ids.includes(id));
}

/**
 * H3 아이디 가입(-467, Figma v3 `H3 아이디 가입 · v3`). 약관 동의(H2)를 마치고 온다.
 * 규칙(credentialRules)을 모두 맞추고 이미 쓰는 아이디가 아니어야 가입할 수 있다.
 * 가입하면 온보딩 대기 상태로 로그인되어 루트 레이아웃이 온보딩으로 옮긴다.
 * 비밀번호 찾기는 없다(11/05 결정). 그래서 잊으면 찾을 수 없다고 안내한다.
 */
export function IdSignupScreen() {
  const { agreedTermIds: agreedTermIdsParam } = useLocalSearchParams<{ agreedTermIds?: string }>();
  const agreedTermIds = parseAgreedTermIds(agreedTermIdsParam);
  const { signupWithPassword } = useAuth();
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [focusedField, setFocusedField] = useState<FocusedField>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const availability = useLoginIdAvailability(loginId);

  const loginIdError = getLoginIdError(loginId);
  const passwordError = getPasswordError(password, loginId);
  const passwordConfirmError = getPasswordConfirmError(password, passwordConfirm);
  const canSubmit =
    isCredentialValid(loginId, password, passwordConfirm) &&
    availability !== 'taken' &&
    availability !== 'checking' &&
    !isSubmitting;

  function handleBackPress() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace({ pathname: '/signup', params: { method: 'id' } });
    }
  }

  async function handleSignupPress() {
    if (!canSubmit) {
      return;
    }
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await signupWithPassword(loginId, password, agreedTermIds);
    } catch (error) {
      setErrorMessage(getAuthErrorMessage(error, '가입하지 못했어요. 잠시 후 다시 시도해 주세요.'));
    } finally {
      setIsSubmitting(false);
    }
  }

  const loginIdHint = loginIdError
    ? { text: loginIdError, tone: 'error' as const }
    : (AVAILABILITY_HINTS[availability] ?? { text: LOGIN_ID_RULE_TEXT, tone: 'neutral' as const });
  const passwordHint = passwordError
    ? { text: passwordError, tone: 'error' as const }
    : { text: PASSWORD_RULE_TEXT, tone: 'neutral' as const };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <TopBar title="아이디로 가입" onBackPress={handleBackPress} />
      <KeyboardAvoidingView
        style={styles.keyboardArea}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>{'로그인에 쓸 아이디와\n비밀번호를 만들어 주세요'}</Text>
          <View style={styles.field}>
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
                autoComplete="username-new"
                returnKeyType="next"
                editable={!isSubmitting}
                style={styles.input}
              />
            </FieldBox>
            <FieldHint text={loginIdHint.text} tone={loginIdHint.tone} />
          </View>
          <View style={styles.field}>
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
                autoComplete="password-new"
                returnKeyType="next"
                editable={!isSubmitting}
                style={styles.input}
              />
            </FieldBox>
            <FieldHint text={passwordHint.text} tone={passwordHint.tone} />
          </View>
          <View style={styles.field}>
            <FieldBox label="비밀번호 확인" isFocused={focusedField === 'passwordConfirm'}>
              <TextInput
                value={passwordConfirm}
                onChangeText={setPasswordConfirm}
                onFocus={() => setFocusedField('passwordConfirm')}
                onBlur={() => setFocusedField(null)}
                placeholder="비밀번호를 한 번 더 입력해 주세요"
                placeholderTextColor={colors.textMuted}
                accessibilityLabel="비밀번호 확인"
                secureTextEntry
                autoCapitalize="none"
                autoComplete="password-new"
                returnKeyType="done"
                onSubmitEditing={handleSignupPress}
                editable={!isSubmitting}
                style={styles.input}
              />
            </FieldBox>
            {passwordConfirmError ? <FieldHint text={passwordConfirmError} tone="error" /> : null}
          </View>
          <View style={styles.notice}>
            <Text style={styles.noticeTitle}>알아 두세요</Text>
            <Text style={styles.noticeBody}>
              비밀번호를 잊으면 지금은 찾을 수 없어요. 카카오로 시작하면 더 편하게 다시 들어올 수
              있어요.
            </Text>
          </View>
        </ScrollView>
        <View style={styles.footer}>
          {errorMessage ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {errorMessage}
            </Text>
          ) : null}
          <Button label="가입하기" onPress={handleSignupPress} isDisabled={!canSubmit} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** 입력칸 아래 안내·확인·오류 문구. 오류만 화면 읽기 프로그램에 바로 알린다. */
function FieldHint({ text, tone }: { text: string; tone: HintTone }) {
  return (
    <Text
      accessibilityRole={tone === 'error' ? 'alert' : undefined}
      style={[
        styles.hint,
        tone === 'success' && styles.hintSuccess,
        tone === 'error' && styles.hintError,
      ]}
    >
      {text}
    </Text>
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
    paddingBottom: spacing[16],
  },
  title: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  field: {
    gap: fineSpacing[6],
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
  hint: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  hintSuccess: {
    color: colors.statusSuccess,
  },
  hintError: {
    color: colors.statusError,
  },
  notice: {
    gap: spacing[4],
    padding: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgInfo,
  },
  noticeTitle: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  noticeBody: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  footer: {
    gap: spacing[8],
    paddingTop: spacing[8],
    paddingHorizontal: spacing[20],
    paddingBottom: spacing[32],
  },
  error: {
    ...textStyles.caption12Medium,
    textAlign: 'center',
    color: colors.statusError,
  },
});
