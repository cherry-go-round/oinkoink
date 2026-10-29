import { NotoSansKR_400Regular } from '@expo-google-fonts/noto-sans-kr/400Regular';
import { NotoSansKR_500Medium } from '@expo-google-fonts/noto-sans-kr/500Medium';
import { NotoSansKR_700Bold } from '@expo-google-fonts/noto-sans-kr/700Bold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { fontFamilies } from '@/theme/typography';

// 폰트를 다 불러올 때까지 스플래시를 유지해 시스템 글꼴로 한 번 그려지는 것을 막는다.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [isFontLoaded, fontError] = useFonts({
    [fontFamilies.regular]: NotoSansKR_400Regular,
    [fontFamilies.medium]: NotoSansKR_500Medium,
    [fontFamilies.bold]: NotoSansKR_700Bold,
  });
  const isFontReady = isFontLoaded || fontError !== null;

  useEffect(() => {
    if (isFontReady) {
      SplashScreen.hideAsync();
    }
  }, [isFontReady]);

  if (!isFontReady) {
    return null;
  }

  return (
    <>
      <Stack screenOptions={{ headerShown: false }} />
      <StatusBar style="auto" />
    </>
  );
}
