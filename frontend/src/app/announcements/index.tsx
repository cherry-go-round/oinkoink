import { useLocalSearchParams } from 'expo-router';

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

// 공고 목록(01). 홈의 접수 전·접수 중 칸에서 `status` 파라미터로 들어온다. 없으면 접수 중 탭.
export default function AnnouncementListRoute() {
  const { status } = useLocalSearchParams<{ status?: string }>();
  return <AnnouncementListScreen initialTab={isStatusTab(status) ? status : 'receiving'} />;
}
