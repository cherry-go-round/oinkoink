import { router, Tabs, type Href } from 'expo-router';

import { BottomNavigation, type BottomNavigationTab } from '@/components/BottomNavigation';

// 탭 라우트 이름(이 폴더 안 파일 경로) → 하단 탭
const ROUTE_TABS: Record<string, BottomNavigationTab> = {
  index: 'home',
  'announcements/index': 'announcement',
  'applications/index': 'application',
  profile: 'profile',
};

// 하단 탭 → 주소. 주소로 이동해야 공고 상세(`announcements/[id]`)와 헷갈리지 않는다.
const TAB_HREFS: Record<BottomNavigationTab, Href> = {
  home: '/',
  announcement: '/announcements',
  application: '/applications',
  profile: '/profile',
};

/**
 * 하단 탭 4개(홈·공고·신청 관리·내 정보). 공고 상세·원문 뷰어처럼 탭 밖 화면은 루트 Stack에 있어
 * 들어가면 탭 바가 가려진다.
 */
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={({ state }) => (
        <BottomNavigation
          activeTab={ROUTE_TABS[state.routes[state.index].name] ?? 'home'}
          onTabPress={(tab) => router.navigate(TAB_HREFS[tab])}
        />
      )}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="announcements/index" />
      <Tabs.Screen name="applications/index" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
