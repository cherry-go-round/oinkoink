import { useLocalSearchParams } from 'expo-router';

import { AnnouncementDetailScreen } from '@/features/announcementDetail/screens/AnnouncementDetailScreen';

// 공고 상세(02). 공고 목록 카드·홈 공고 일정에서 공고 id로 들어온다.
export default function AnnouncementDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();

  return <AnnouncementDetailScreen noticeId={id} />;
}
