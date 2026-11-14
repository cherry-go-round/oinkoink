import { useFonts } from 'expo-font';
import { router, Stack, usePathname, type Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { queryClient } from '@/api/queryClient';
import { LaunchSplash } from '@/components/LaunchSplash';
import {
  getNoticePath,
  getPendingSharedNoticeId,
  setPendingSharedNoticeId,
} from '@/features/noticeDetail/sharedNoticeLink';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { KAKAO_CALLBACK_PATH } from '@/features/auth/kakaoAuthorization';
import { useNotificationOpen } from '@/features/notification/hooks/useNotificationOpen';
import { usePushRegistration } from '@/features/notification/hooks/usePushRegistration';
import { useReceivedNotificationCollector } from '@/features/notification/hooks/useReceivedNotifications';
import { showNotificationsInForeground } from '@/features/notification/push/pushNotificationEvents';
import { useAppStateFocus } from '@/hooks/useAppStateFocus';
import { fontFamilies } from '@/theme/typography';

// OS 스플래시(흰 화면)는 앱 안 스플래시(LaunchSplash)가 처음 그려질 때 내린다. 둘 다 흰 바탕이라
// 이음매가 보이지 않는다. 폰트와 저장된 로그인 정보를 다 불러올 때까지는 앱 안 스플래시가 화면을 덮어
// 시스템 글꼴·엉뚱한 첫 화면이 한 번 그려지는 것을 막는다.
SplashScreen.preventAutoHideAsync();
// 앱을 쓰는 중에 온 알림도 화면 위 배너로 보인다(-558).
showNotificationsInForeground();

export default function RootLayout() {
  useAppStateFocus();

  return (
    // 키보드 위치를 시트(SheetModal avoidsKeyboard)에 알려 준다(-735). Modal 창의 키보드까지 따라가려면
    // 앱 시작부터 켜 둬야 한다. 시트를 열 때 켜면 Modal이 뜨는 순간을 놓쳐 Android에서 시트가 올라오지 않았다.
    <KeyboardProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <RootNavigator />
          <StatusBar style="auto" />
        </AuthProvider>
      </QueryClientProvider>
    </KeyboardProvider>
  );
}

/**
 * 로그인 상태로 열 수 있는 화면을 나눈다. 상태가 바뀌어 지금 화면이 닫히면 열 수 있는 첫 화면으로 옮긴다.
 * - 로그인 전: 시작·로그인·가입(H0~H2)
 * - 로그인 직후 온보딩 대기: 온보딩 첫 화면 → '홈으로'를 누르면 Home
 * - 로그인: 탭과 공고 상세·원문 뷰어
 * 카카오 로그인 콜백(웹)은 로그인과 상관없이 연다.
 */
function RootNavigator() {
  const { status, isOnboardingPending } = useAuth();
  const [isFontLoaded, fontError] = useFonts({
    [fontFamilies.regular]: require('@/assets/fonts/Pretendard-Regular.otf'),
    [fontFamilies.medium]: require('@/assets/fonts/Pretendard-Medium.otf'),
    [fontFamilies.bold]: require('@/assets/fonts/Pretendard-Bold.otf'),
  });
  const isFontReady = isFontLoaded || fontError !== null;
  const isReady = isFontReady && status !== 'checking';
  const isSignedIn = status === 'signedIn';
  // 앱 안 스플래시는 등장 움직임과 준비가 모두 끝나 걷어 낼 때까지 화면 위에 둔다.
  // 카카오 로그인 콜백(웹)은 앱으로 결과를 넘기려고 Custom Tab 안에서 잠깐 거치는 페이지라 띄우지 않는다.
  const pathname = usePathname();
  const [isLaunchSplashVisible, setIsLaunchSplashVisible] = useState(
    () => pathname !== `/${KAKAO_CALLBACK_PATH}`,
  );

  // 로그아웃·세션 만료로 로그인 전이 되면 이전 회원의 서버 데이터를 지운다.
  useEffect(() => {
    if (status === 'signedOut') {
      queryClient.clear();
    }
  }, [status]);

  // 카카오톡 공유 링크로 들어온 공고(+native-intent.tsx)는 로그인·온보딩을 마친 뒤 연다(-564).
  // 이미 로그인돼 있으면 링크가 바로 그 화면을 열었으므로 기억만 지운다.
  useEffect(() => {
    const noticeId = getPendingSharedNoticeId();
    if (!isReady || !isSignedIn || isOnboardingPending || !noticeId) {
      return;
    }
    setPendingSharedNoticeId(null);
    const path = getNoticePath(noticeId);
    if (pathname !== path) {
      router.push(path as Href);
    }
  }, [isReady, isSignedIn, isOnboardingPending, pathname]);

  // 받은 알림을 기기에 모은다(알림 목록, -732). 누른 알림을 놓치지 않게 화면 열기보다 먼저 붙인다.
  useReceivedNotificationCollector(status === 'signedOut');
  // 푸시 기기 등록과, 누른 알림의 화면 열기(-558). 알림도 로그인·온보딩을 마친 뒤 연다.
  usePushRegistration(isSignedIn);
  useNotificationOpen(isReady && isSignedIn && !isOnboardingPending);

  return (
    <>
      {isReady ? (
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Protected guard={!isSignedIn}>
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
          <Stack.Protected guard={isSignedIn && isOnboardingPending}>
            <Stack.Screen name="onboarding/index" />
          </Stack.Protected>
          <Stack.Protected guard={isSignedIn}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="announcements/search" />
            <Stack.Screen name="announcements/[id]" />
            <Stack.Screen name="announcements/[id]/houses/[unitId]" />
            <Stack.Screen name="announcements/[id]/world-cup" />
            {/* 생활환경 비교는 오른쪽에서 밀고 들어온다(Figma 확정 메모 ⑫, -796) */}
            <Stack.Screen
              name="announcements/[id]/lifestyle-compare"
              options={{ animation: 'slide_from_right' }}
            />
            <Stack.Screen name="documents/[documentId]" />
            <Stack.Screen name="applications/new" />
            <Stack.Screen name="applications/[applicationId]" />
            <Stack.Screen name="applications/[applicationId]/documents" />
            <Stack.Screen name="applications/[applicationId]/documents/[requirementId]" />
            <Stack.Screen name="my-info/index" />
            <Stack.Screen name="my-info/notifications" />
            <Stack.Screen name="my-info/search" />
            <Stack.Screen name="my-info/edit/[step]" />
            <Stack.Screen name="my-info/terms/[termId]" />
            <Stack.Screen name="my-info/credits" />
            <Stack.Screen name="notifications" />
          </Stack.Protected>
          <Stack.Screen name="auth/kakao/callback" />
        </Stack>
      ) : null}
      {isLaunchSplashVisible ? (
        <LaunchSplash
          isFontReady={isFontReady}
          isAppReady={isReady}
          onLayout={() => SplashScreen.hideAsync()}
          onFinish={() => setIsLaunchSplashVisible(false)}
        />
      ) : null}
    </>
  );
}
