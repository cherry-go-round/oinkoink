import { router, Tabs, type Href } from 'expo-router';

import { BottomNavigation, type BottomNavigationTab } from '@/components/BottomNavigation';

// 탭 라우트 이름(이 폴더 안 파일 경로) → 하단 탭
const ROUTE_TABS: Record<string, BottomNavigationTab> = {
  index: 'home',
  'announcements/index': 'announcement',
  schedule: 'schedule',
  'applications/index': 'application',
  profile: 'profile',
};

// 하단 탭 → 주소. 주소로 이동해야 공고 상세(`announcements/[id]`)와 헷갈리지 않는다.
const TAB_HREFS: Record<BottomNavigationTab, Href> = {
  home: '/',
  announcement: '/announcements',
  schedule: '/schedule',
  application: '/applications',
  profile: '/profile',
};

/**
 * 하단 탭 5개(홈·공고·일정·신청 관리·내 정보, 11/09 결정 ⑰). 공고 상세·원문 뷰어처럼 탭 밖 화면은 루트 Stack에 있어
 * 들어가면 탭 바가 가려진다.
 * 직접 만든 탭 바라서 React Navigation 기본 탭 바처럼 `tabPress`를 직접 보낸다. 화면은 이 이벤트로
 * 「보고 있는 탭을 다시 눌렀다」를 알고 맨 위로 올리거나 새로 받는다(공고 목록).
 */
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={({ state, navigation }) => (
        <BottomNavigation
          activeTab={ROUTE_TABS[state.routes[state.index].name] ?? 'home'}
          onTabPress={(tab) => {
            const route = state.routes.find((item) => ROUTE_TABS[item.name] === tab);
            const event =
              route &&
              navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (event?.defaultPrevented) {
              return;
            }
            // 탭이 가진 파라미터(공고 목록의 `status` 등)를 그대로 넘겨, 다른 탭에서 돌아와도 보던 상태로 연다.
            if (route?.params) {
              navigation.navigate(route.name, route.params);
            } else {
              router.navigate(TAB_HREFS[tab]);
            }
          }}
        />
      )}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="announcements/index" />
      <Tabs.Screen name="schedule" />
      <Tabs.Screen name="applications/index" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
