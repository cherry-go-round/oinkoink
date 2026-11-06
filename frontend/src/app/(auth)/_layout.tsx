import { Stack } from 'expo-router';

// 로그인 전 화면 묶음. 로그인하지 않았을 때만 열린다(루트 _layout의 Stack.Protected).
// 다른 주소로 들어오면 첫 화면인 시작 화면(H0)으로 간다.
export default function AuthLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="start" />
      <Stack.Screen name="login" />
      <Stack.Screen name="signup" />
      <Stack.Screen name="id-signup" />
      <Stack.Screen name="terms/[termId]" />
    </Stack>
  );
}
