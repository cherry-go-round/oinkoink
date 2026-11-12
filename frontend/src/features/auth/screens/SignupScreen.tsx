import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { MockScenarioSwitcher } from '@/components/MockScenarioSwitcher';
import { TopBar } from '@/components/TopBar';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { TermAgreementList } from '../components/TermAgreementList';
import { getAuthErrorMessage, isSignupTokenInvalid } from '../errorMessages';
import { useAuth } from '../hooks/useAuth';
import { requestKakaoCredential } from '../kakaoAuthorization';
import { mockLoginScenarios, type MockLoginScenarioKey } from '../mocks';
import { hasAgreedRequiredTerms } from '../terms';
import type { TermId } from '../types';

// Figma 초안 본문 위쪽 여백(26px). 4/8 그리드 밖 값이다.
const CONTENT_TOP_PADDING = 26;

/**
 * H2 회원가입 + 약관 동의(Figma 초안 `94:676`). 필수 약관에 모두 동의해야 가입할 수 있다.
 * - 시작 화면 '카카오 로그인'에서 신규 회원으로 왔으면: 카카오 로그인은 끝났으므로 동의 → 바로 가입
 * - 카카오 로그인 없이 열렸으면(웹 주소로 바로 등): 동의 → 카카오 로그인 → 신규면 가입, 이미 회원이면 그냥 로그인
 * - 아이디 로그인(H1)의 '회원가입'으로 왔으면(`method=id`, -467): 동의 → 아이디 만들기(H3)로 간다
 * 버튼은 카카오 로그인 버튼이 아니라 일반 버튼이다(카카오 가이드는 레이블을 '카카오 로그인'으로만 허용).
 */
export function SignupScreen() {
  const { method } = useLocalSearchParams<{ method?: string }>();
  const isIdSignup = method === 'id';
  const { pendingSignupToken, loginWithKakao, signup, cancelSignup } = useAuth();
  const [agreedTermIds, setAgreedTermIds] = useState<TermId[]>([]);
  // 신규 회원 시나리오가 기본이다. 가입 화면은 대부분 처음 쓰는 사람이 들어온다.
  const [mockScenario, setMockScenario] = useState<MockLoginScenarioKey>('newUser');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isKakaoLoginDone = pendingSignupToken !== null;
  const canSubmit = hasAgreedRequiredTerms(agreedTermIds) && !isSubmitting;

  function handleBackPress() {
    cancelSignup();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/start');
    }
  }

  async function handleSubmitPress() {
    if (isIdSignup) {
      router.push({ pathname: '/id-signup', params: { agreedTermIds: agreedTermIds.join(',') } });
      return;
    }
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      if (!isKakaoLoginDone) {
        const credential = await requestKakaoCredential(mockScenario);
        if (!credential) {
          return;
        }
        const status = await loginWithKakao(credential);
        // 이미 회원이면 로그인 상태가 되어 루트 레이아웃이 Home·온보딩으로 옮긴다.
        if (status === 'AUTHENTICATED') {
          return;
        }
      }
      await signup(agreedTermIds);
    } catch (error) {
      // 가입용 토큰이 만료되었으면 버려서 다음에 누를 때 카카오 로그인부터 다시 하게 한다.
      if (isSignupTokenInvalid(error)) {
        cancelSignup();
      }
      setErrorMessage(getAuthErrorMessage(error, '가입하지 못했어요. 잠시 후 다시 시도해 주세요.'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <TopBar title="회원가입" onBackPress={handleBackPress} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>약관에 동의해 주세요</Text>
        <Text style={styles.description}>
          자격 판정에 필요한 개인정보와 소득·자산 정보를 안전하게 사용해요.
        </Text>
        <TermAgreementList agreedTermIds={agreedTermIds} onAgreedTermIdsChange={setAgreedTermIds} />
        {isKakaoLoginDone || isIdSignup ? null : (
          <MockScenarioSwitcher
            title="개발용 · 카카오 로그인 결과"
            scenarios={mockLoginScenarios}
            activeScenario={mockScenario}
            onScenarioChange={setMockScenario}
          />
        )}
      </ScrollView>
      <View style={styles.bottomCta}>
        {errorMessage ? <Text style={styles.error}>{errorMessage}</Text> : null}
        <Button
          label={isIdSignup ? '동의하고 다음' : '동의하고 가입하기'}
          onPress={handleSubmitPress}
          isDisabled={!canSubmit}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  content: {
    gap: spacing[12],
    paddingTop: CONTENT_TOP_PADDING,
    paddingHorizontal: spacing[20],
    paddingBottom: spacing[16],
  },
  title: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  bottomCta: {
    gap: spacing[8],
    paddingTop: spacing[16],
    paddingHorizontal: spacing[20],
    paddingBottom: spacing[20],
  },
  error: {
    ...textStyles.caption12Medium,
    textAlign: 'center',
    color: colors.statusError,
  },
});
