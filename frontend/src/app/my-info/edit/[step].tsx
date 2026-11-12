import { useLocalSearchParams } from 'expo-router';

import { PlaceholderScreen } from '@/components/PlaceholderScreen';
import { parseEditStep } from '@/features/profile/editStep';
import { ProfileEditScreen } from '@/features/profile/screens/ProfileEditScreen';

// 영역 수정. 모르는 단계로 들어오면 자리 화면을 둔다.
export default function MyInfoEditRoute() {
  const { step, focus } = useLocalSearchParams<{ step: string; focus?: string }>();
  const stepNumber = parseEditStep(step);

  if (stepNumber === null) {
    return <PlaceholderScreen title="내 정보 수정" />;
  }
  return <ProfileEditScreen step={stepNumber} focusId={focus} />;
}
