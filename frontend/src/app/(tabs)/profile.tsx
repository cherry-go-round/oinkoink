import { PlaceholderScreen } from '@/components/PlaceholderScreen';
import { LogoutButton } from '@/features/auth/components/LogoutButton';

// TODO: 내 정보(마이페이지·조건 입력) 화면 티켓에서 채운다. 로그아웃 버튼은 그때 자리를 옮긴다.
export default function ProfileRoute() {
  return (
    <PlaceholderScreen title="내 정보" hasBackButton={false}>
      <LogoutButton />
    </PlaceholderScreen>
  );
}
