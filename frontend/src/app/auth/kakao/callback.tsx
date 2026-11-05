import { Redirect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import {
  getAppReturnUrlFromState,
  isAllowedAppReturnUrl,
} from '@/features/auth/kakaoAuthorization';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

/** 이 페이지가 카카오 결과를 넘길 곳. */
type CallbackTarget =
  { kind: 'app'; url: string } | { kind: 'webPopup' } | { kind: 'invalid' } | { kind: 'native' };

/**
 * 카카오 로그인 Redirect URI(`/auth/kakao/callback`) 웹 페이지. 로그인 상태와 관계없이 열린다.
 * - 앱에서 시작한 로그인: state에 담긴 앱 주소로 code·state를 그대로 넘긴다. 자동 이동이 막히면 버튼으로 넘긴다.
 * - 웹에서 시작한 로그인: 팝업을 연 창에 결과 주소를 넘기고 팝업을 닫는다.
 * 앱에는 이 화면이 뜨지 않는다(+native-intent가 돌아온 딥링크로 화면을 옮기지 않는다).
 */
export default function KakaoCallbackScreen() {
  const [target] = useState(getCallbackTarget);

  useEffect(() => {
    if (target.kind === 'app') {
      window.location.replace(target.url);
    } else if (target.kind === 'webPopup') {
      WebBrowser.maybeCompleteAuthSession();
    }
  }, [target]);

  if (target.kind === 'native') {
    return <Redirect href="/" />;
  }

  return (
    <SafeAreaView style={styles.container}>
      {target.kind === 'app' ? (
        <>
          <Text style={styles.message}>앱으로 돌아가 로그인을 마쳐 주세요.</Text>
          <Button label="앱으로 돌아가기" onPress={() => window.location.replace(target.url)} />
        </>
      ) : null}
      {target.kind === 'webPopup' ? (
        <>
          <ActivityIndicator color={colors.textAccent} />
          <Text style={styles.message}>이 창이 닫히지 않으면 닫고 다시 시도해 주세요.</Text>
        </>
      ) : null}
      {target.kind === 'invalid' ? (
        <Text style={styles.message}>{'로그인 창을 닫고\n처음부터 다시 시도해 주세요.'}</Text>
      ) : null}
    </SafeAreaView>
  );
}

function getCallbackTarget(): CallbackTarget {
  if (Platform.OS !== 'web') {
    return { kind: 'native' };
  }
  const query = window.location.search;
  const state = new URLSearchParams(query).get('state') ?? '';
  const appReturnUrl = getAppReturnUrlFromState(state);
  if (!appReturnUrl) {
    return { kind: 'webPopup' };
  }
  if (!isAllowedAppReturnUrl(appReturnUrl)) {
    return { kind: 'invalid' };
  }
  // 카카오가 붙인 code·state(취소면 error)를 그대로 앱 주소에 붙인다.
  return { kind: 'app', url: `${appReturnUrl}${query}` };
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'stretch',
    justifyContent: 'center',
    gap: spacing[16],
    paddingHorizontal: spacing[20],
    backgroundColor: colors.surface,
  },
  message: {
    ...textStyles.body16Regular,
    textAlign: 'center',
    color: colors.textSecondary,
  },
});
