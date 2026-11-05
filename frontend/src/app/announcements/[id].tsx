import { useLocalSearchParams } from 'expo-router';

import { parseFilterContext } from '@/features/announcementDetail/filterContext';
import { AnnouncementDetailScreen } from '@/features/announcementDetail/screens/AnnouncementDetailScreen';

// 공고 상세(02). 공고 목록 카드·홈 공고 일정·검색 결과에서 공고 id로 들어온다.
// 공고 목록에서 들어오면 고른 신청대상·지역(applicantTypes·regions, 쉼표로 이음)도 함께 온다.
export default function AnnouncementDetailRoute() {
  const { id, applicantTypes, regions } = useLocalSearchParams<{
    id: string;
    applicantTypes?: string;
    regions?: string;
  }>();
  const filterContext = parseFilterContext(applicantTypes, regions);

  return <AnnouncementDetailScreen noticeId={id} filterContext={filterContext} />;
}
