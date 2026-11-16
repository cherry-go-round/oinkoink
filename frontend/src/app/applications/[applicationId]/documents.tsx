import { Redirect, useLocalSearchParams } from 'expo-router';

// 옛 서류 체크(10) 주소. 서류 체크리스트는 할 일 화면 「서류」 탭으로 합쳤다(11/16, -840).
// 이 주소로 들어오는 길(옛 링크·신청 상세)이 남아 있어 서류 탭으로 넘긴다.
export default function DocumentChecklistRoute() {
  const { applicationId } = useLocalSearchParams<{ applicationId: string }>();
  return (
    <Redirect
      href={{
        pathname: '/applications/[applicationId]/tasks',
        params: { applicationId, tab: 'documents' },
      }}
    />
  );
}
