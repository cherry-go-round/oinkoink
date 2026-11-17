import { useLocalSearchParams } from 'expo-router';

import type { DetailTabKey } from '@/features/noticeDetail/components/DetailTabs';
import { parseFilterContext } from '@/features/noticeDetail/filterContext';
import { NoticeDetailScreen } from '@/features/noticeDetail/screens/NoticeDetailScreen';

// 처음 열 수 있는 탭(-795). 신청 관리 「공고 일정 보기」는 schedule, 「신청할 주택 변경」은 houses로 연다.
const INITIAL_TABS: DetailTabKey[] = ['analysis', 'houses', 'schedule', 'notice'];

// 공고 상세(02). 공고 목록 카드·홈 공고 일정·검색 결과에서 공고 id로 들어온다.
// 공고 목록에서 들어오면 고른 신청대상·지역(applicantTypes·regions, 쉼표로 이음)도 함께 온다.
export default function NoticeDetailRoute() {
  const { id, applicantTypes, regions, tab } = useLocalSearchParams<{
    id: string;
    applicantTypes?: string;
    regions?: string;
    tab?: string;
  }>();
  const filterContext = parseFilterContext(applicantTypes, regions);
  const initialTab = INITIAL_TABS.find((candidate) => candidate === tab);

  return <NoticeDetailScreen noticeId={id} filterContext={filterContext} initialTab={initialTab} />;
}
