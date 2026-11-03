import { NotoSansKR_400Regular } from '@expo-google-fonts/noto-sans-kr/400Regular';
import { NotoSansKR_500Medium } from '@expo-google-fonts/noto-sans-kr/500Medium';
import { NotoSansKR_700Bold } from '@expo-google-fonts/noto-sans-kr/700Bold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { AuthProvider } from '@/features/auth/AuthProvider';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { fontFamilies } from '@/theme/typography';

// 폰트와 저장된 로그인 정보를 다 불러올 때까지 스플래시를 유지해 시스템 글꼴·엉뚱한 첫 화면이
// 한 번 그려지는 것을 막는다.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <AuthProvider>
      <RootNavigator />
      <StatusBar style="auto" />
    </AuthProvider>
  );
}

/**
 * 로그인 상태로 열 수 있는 화면을 나눈다. 상태가 바뀌어 지금 화면이 닫히면 열 수 있는 첫 화면으로 옮긴다.
 * - 로그인 전: 시작·로그인·가입(H0~H2)
 * - 로그인 직후 온보딩 대기: 온보딩 첫 화면 → '홈으로'를 누르면 Home
 * - 로그인: 탭과 공고 상세·원문 뷰어
 * 개발용 화면(dev/)과 카카오 로그인 콜백(웹)은 로그인과 상관없이 연다.
 */
function RootNavigator() {
  const { status, isOnboardingPending } = useAuth();
  const [isFontLoaded, fontError] = useFonts({
    [fontFamilies.regular]: NotoSansKR_400Regular,
    [fontFamilies.medium]: NotoSansKR_500Medium,
    [fontFamilies.bold]: NotoSansKR_700Bold,
  });
  const isFontReady = isFontLoaded || fontError !== null;
  const isReady = isFontReady && status !== 'checking';
  const isSignedIn = status === 'signedIn';

  useEffect(() => {
    if (isReady) {
      SplashScreen.hideAsync();
    }
  }, [isReady]);

  if (!isReady) {
    return null;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!isSignedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={isSignedIn && isOnboardingPending}>
        <Stack.Screen name="onboarding/index" />
      </Stack.Protected>
      <Stack.Protected guard={isSignedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="announcements/[id]" />
        <Stack.Screen name="announcements/[id]/houses/[unitId]" />
        <Stack.Screen name="documents/[documentId]" />
      </Stack.Protected>
      <Stack.Screen name="auth/kakao/callback" />
      <Stack.Screen name="dev/evidence" />
    </Stack>
  );
}
