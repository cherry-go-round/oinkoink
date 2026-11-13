import { useLocalSearchParams } from 'expo-router';

import { readApplicantType, readApplicantTypeLabel } from '@/features/noticeDetail/routeParams';
import { HousingDetailScreen } from '@/features/noticeDetail/screens/HousingDetailScreen';

// 주택 상세. 공고 상세 「주택」 탭 카드에서 공고 id·모집단위 id와 보던 신청 구분(trackId)·신청 유형을 받아 들어온다.
export default function HousingDetailRoute() {
  const { id, unitId, trackId, applicantType } = useLocalSearchParams<{
    id: string;
    unitId: string;
    trackId?: string;
    applicantType?: string;
  }>();

  return (
    <HousingDetailScreen
      noticeId={id}
      recruitUnitId={unitId}
      trackId={trackId ?? null}
      applicantTypeLabel={readApplicantTypeLabel(applicantType)}
      applicantType={readApplicantType(applicantType)}
    />
  );
}
