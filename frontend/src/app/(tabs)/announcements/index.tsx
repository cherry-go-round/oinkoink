import { router, useLocalSearchParams } from 'expo-router';

import { AnnouncementListScreen } from '@/features/announcements/screens/AnnouncementListScreen';
import type { AnnouncementStatusTab } from '@/features/announcements/types';

const STATUS_TABS: string[] = [
  'beforeReceipt',
  'receiving',
  'closed',
] satisfies AnnouncementStatusTab[];

function isStatusTab(value: string | undefined): value is AnnouncementStatusTab {
  return value !== undefined && STATUS_TABS.includes(value);
}

// 공고 목록(01). 홈의 세 칸(접수 전·접수 중·접수 마감)에서 `status` 파라미터로 들어온다. 없으면 접수 중 탭.
// 탭을 파라미터에 두어, 목록이 이미 열려 있어도 홈에서 누른 칸의 탭으로 바뀐다.
export default function AnnouncementListRoute() {
  const { status } = useLocalSearchParams<{ status?: string }>();

  function handleStatusTabChange(tab: AnnouncementStatusTab) {
    router.setParams({ status: tab });
  }

  return (
    <AnnouncementListScreen
      statusTab={isStatusTab(status) ? status : 'receiving'}
      onStatusTabChange={handleStatusTabChange}
    />
  );
}
