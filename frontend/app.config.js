module.exports = ({ config }) => {
  const owner = process.env.EXPO_OWNER?.trim();
  const projectId = process.env.EXPO_PROJECT_ID?.trim();
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON?.trim();
  const kakaoNativeAppKey = process.env.KAKAO_NATIVE_APP_KEY?.trim();
  const plugins = [...(config.plugins ?? [])];

  if (kakaoNativeAppKey) {
    plugins.push([
      '@react-native-kakao/core',
      {
        nativeAppKey: kakaoNativeAppKey,
        android: {
          authCodeHandlerActivity: true,
          forwardKakaoLinkIntentFilterToMainActivity: true,
        },
      },
    ]);
  }

  return {
    ...config,
    ...(owner && { owner }),
    android: {
      ...config.android,
      ...(googleServicesFile && { googleServicesFile }),
    },
    plugins,
    extra: {
      ...config.extra,
      ...(kakaoNativeAppKey && { kakaoNativeAppKey }),
      ...(projectId && { eas: { projectId } }),
      firebaseConfigured: Boolean(googleServicesFile),
    },
    updates: projectId ? { url: `https://u.expo.dev/${projectId}` } : { enabled: false },
  };
};
