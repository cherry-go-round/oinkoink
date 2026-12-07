// 카카오 로그인 단계. 환경에 따라 로그인 결과를 다르게 받는다.
// - 앱(APK·개발 빌드): 카카오 SDK가 카카오톡(없거나 실패하면 카카오계정)으로 로그인하고 액세스 토큰을 준다(-609).
// - 웹·Expo Go: 서버가 준 인가 주소를 브라우저(웹: 팝업, Expo Go: Custom Tab)로 열고 돌아온 인가 코드를 꺼낸다.
//   카카오는 웹 주소로만 돌려보내므로 웹 콜백 페이지(app/auth/kakao/callback.tsx)가 Expo Go로 다시 넘긴다.
//   SDK 이전에 설치한 APK도 이 콜백 페이지로 돌아오므로 콜백 페이지의 앱 복귀는 남겨 둔다.
// - mock 모드: 아무것도 열지 않고 목 시나리오 이름을 인가 코드로 돌려준다.

import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { isMockApi, kakaoRedirectUri } from '@/api/config';

import { getKakaoAuthorizeUrl } from './api';
import { isKakaoLoginCancelled } from './kakaoLoginError';
import type { MockLoginScenarioKey } from './mocks';

/** 카카오 로그인 결과. 웹은 인가 코드, 앱은 SDK 액세스 토큰이다. 서버의 로그인 API가 다르다. */
export type KakaoCredential =
  | { type: 'authorizationCode'; authorizationCode: string }
  | { type: 'accessToken'; accessToken: string };

/** 콜백 페이지 경로. 앱으로 돌아오는 주소(`eodisalka://auth/kakao/callback`)도 같은 경로를 쓴다. */
export const KAKAO_CALLBACK_PATH = 'auth/kakao/callback';

/** state의 무작위 값과 앱으로 돌아갈 주소를 나누는 문자. 무작위 값(16진수)에는 없다. */
const STATE_SEPARATOR = '.';

/** 카카오가 돌려준 state가 보낸 값과 다르다(다른 로그인 요청의 결과이거나 위조). */
export class KakaoStateMismatchError extends Error {
  constructor() {
    super('카카오 로그인 요청과 결과가 맞지 않아요.');
    this.name = 'KakaoStateMismatchError';
  }
}

/** 카카오 로그인 결과를 받는다. 사용자가 카카오 화면을 닫거나 동의를 취소하면 null. */
export async function requestKakaoCredential(
  mockScenario: MockLoginScenarioKey,
): Promise<KakaoCredential | null> {
  if (isMockApi) {
    return { type: 'authorizationCode', authorizationCode: mockScenario };
  }
  if (canUseKakaoSdk()) {
    const accessToken = await requestKakaoAccessToken();
    return accessToken ? { type: 'accessToken', accessToken } : null;
  }
  const authorizationCode = await requestKakaoAuthorizationCode();
  return authorizationCode ? { type: 'authorizationCode', authorizationCode } : null;
}

/** 카카오 SDK 네이티브 모듈이 들어 있는 앱인지. 웹과 Expo Go에는 없다. 카카오톡 공유(-564)도 쓴다. */
export function canUseKakaoSdk(): boolean {
  return (
    Platform.OS !== 'web' &&
    Constants.executionEnvironment !== ExecutionEnvironment.StoreClient &&
    !!Constants.expoConfig?.extra?.kakaoNativeAppKey
  );
}

/** SDK 초기화는 앱이 켜진 뒤 한 번만 한다. 실패하면 다음 로그인·공유 때 다시 시도한다. */
let kakaoSdkInitialization: Promise<void> | null = null;

/**
 * 카카오 SDK를 초기화한다(앱 전용, `canUseKakaoSdk()`일 때만 부른다). 로그인과 카카오톡 공유가 같이 쓴다.
 * 네이티브 모듈은 불러오는 순간 찾으므로, 모듈이 없는 Expo Go에서 화면이 깨지지 않게 쓸 때만 불러온다.
 */
export async function initializeKakaoSdk(): Promise<void> {
  if (!kakaoSdkInitialization) {
    kakaoSdkInitialization = import('@react-native-kakao/core')
      .then(({ initializeKakaoSDK }) => initializeKakaoSDK(getKakaoNativeAppKey()))
      .catch((error: unknown) => {
        kakaoSdkInitialization = null;
        throw error;
      });
  }
  await kakaoSdkInitialization;
}

/** 카카오 SDK로 로그인하고 액세스 토큰을 받는다. 카카오톡이 없거나 실패하면 SDK가 카카오계정 로그인으로 넘어간다. */
async function requestKakaoAccessToken(): Promise<string | null> {
  await initializeKakaoSdk();
  const { login } = await import('@react-native-kakao/user');
  try {
    const token = await login();
    return token.accessToken;
  } catch (error) {
    if (isKakaoLoginCancelled(error)) {
      return null;
    }
    throw error;
  }
}

/** 앱 설정의 `extra.kakaoNativeAppKey`. 같은 값을 `@react-native-kakao/core` 플러그인 설정에도 쓴다. */
function getKakaoNativeAppKey(): string {
  const key = Constants.expoConfig?.extra?.kakaoNativeAppKey;
  if (typeof key !== 'string' || key === '') {
    throw new Error('카카오 네이티브 앱 키(KAKAO_NATIVE_APP_KEY)가 없어요.');
  }
  return key;
}

/** 카카오 인가 코드를 받는다(웹·Expo Go). 사용자가 카카오 화면을 닫거나 동의를 취소하면 null. */
async function requestKakaoAuthorizationCode(): Promise<string | null> {
  const authorizeUrl = new URL(await getKakaoAuthorizeUrl());
  if (kakaoRedirectUri) {
    authorizeUrl.searchParams.set('redirect_uri', kakaoRedirectUri);
  }
  const nonce = createNonce();
  // 웹은 팝업이 같은 사이트의 콜백 페이지에서 끝나고, 앱은 콜백 페이지가 이 주소로 넘겨준다.
  const isWeb = Platform.OS === 'web';
  const returnUrl = isWeb
    ? (authorizeUrl.searchParams.get('redirect_uri') ?? undefined)
    : Linking.createURL(KAKAO_CALLBACK_PATH);
  const state = isWeb ? nonce : `${nonce}${STATE_SEPARATOR}${returnUrl}`;
  authorizeUrl.searchParams.set('state', state);

  // Android는 로그인 뒤 Custom Tab을 닫지 못한다. 별도 task(기본값)로 열면 탭이 남아 다음 로그인 때
  // 새 주소 대신 지난 콜백 페이지가 다시 떠서 지난 state가 돌아온다. 앱 task에서 열어 앱 복귀 때 함께 닫히게 한다.
  const result = await WebBrowser.openAuthSessionAsync(authorizeUrl.toString(), returnUrl, {
    createTask: false,
  });
  if (result.type !== 'success') {
    return null;
  }
  const resultParams = new URL(result.url).searchParams;
  if (resultParams.get('state') !== state) {
    throw new KakaoStateMismatchError();
  }
  // 동의 화면에서 취소하면 code 대신 error=access_denied가 온다.
  return resultParams.get('code');
}

/** 콜백 페이지에서 state에 담긴 앱 주소를 꺼낸다. 웹 로그인이면(앱 주소 없음) null. */
export function getAppReturnUrlFromState(state: string): string | null {
  const separatorIndex = state.indexOf(STATE_SEPARATOR);
  return separatorIndex === -1 ? null : state.slice(separatorIndex + 1);
}

/**
 * 콜백 페이지가 인가 코드를 넘겨도 되는 앱 주소인지. 설치 앱(`eodisalka://`)만 허용하고,
 * 개발 번들(로컬 Metro)에서만 Expo Go(`exp://`)를 더 허용한다. 배포 웹이 다른 곳으로 코드를 넘기지 않게 한다.
 */
export function isAllowedAppReturnUrl(url: string): boolean {
  return url.startsWith('eodisalka://') || (__DEV__ && url.startsWith('exp://'));
}

/** CSRF 방지용 무작위 값(16진수). 앱(Hermes)에는 crypto가 없어 Math.random으로 대신한다. */
function createNonce(): string {
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    bytes.forEach((_, index) => {
      bytes[index] = Math.floor(Math.random() * 256);
    });
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
