import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getBottomNavigationBottomPadding } from '@/hooks/useBottomNavigationInset';
import { bottomNavigationShadow, colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

export type BottomNavigationTab = 'home' | 'announcement' | 'schedule' | 'application' | 'profile';

const TABS: { key: BottomNavigationTab; label: string }[] = [
  { key: 'home', label: '홈' },
  { key: 'announcement', label: '공고' },
  { key: 'schedule', label: '일정' },
  { key: 'application', label: '신청 관리' },
  { key: 'profile', label: '내 정보' },
];

// 선택·기본 아이콘(Figma `Bottom Navigation · 5탭` `1659:623`의 꽉 찬 아이콘, 22px).
// 기본 회색은 Figma 아이콘 값 #C3C8D0이 파일에 들어 있고, 라벨 회색은 `colors.tabInactive`다.
// 둘 다 글자 대비 기준에 못 미치지만, 진하게 올려 보니 탭 바가 무거워 Figma 값 그대로 둔다(11/17, -848).
const TAB_ICONS = {
  home: {
    active: require('@/assets/icons/tab-home-active.svg'),
    inactive: require('@/assets/icons/tab-home.svg'),
  },
  announcement: {
    active: require('@/assets/icons/tab-announcement-active.svg'),
    inactive: require('@/assets/icons/tab-announcement.svg'),
  },
  schedule: {
    active: require('@/assets/icons/tab-schedule-active.svg'),
    inactive: require('@/assets/icons/tab-schedule.svg'),
  },
  application: {
    active: require('@/assets/icons/tab-application-active.svg'),
    inactive: require('@/assets/icons/tab-application.svg'),
  },
  profile: {
    active: require('@/assets/icons/tab-profile-active.svg'),
    inactive: require('@/assets/icons/tab-profile.svg'),
  },
};

interface BottomNavigationProps {
  activeTab: BottomNavigationTab;
  onTabPress: (tab: BottomNavigationTab) => void;
}

/**
 * 하단 탭 바(Figma `Bottom Navigation · 5탭` `1659:623`). 위가 둥근 흰 바에 위로 번지는 그림자.
 * 둥근 귀퉁이 뒤로 화면 내용이 보이도록 내용 위에 겹쳐 띄운다(-704). 탭 화면은 `useBottomNavigationInset`만큼 아래를 띄운다.
 * `app/(tabs)/_layout.tsx`의 탭 내비게이터가 그리고 누르면 탭을 바꾼다.
 */
export function BottomNavigation({ activeTab, onTabPress }: BottomNavigationProps) {
  const insets = useSafeAreaInsets();

  return (
    <View
      accessibilityRole="tablist"
      style={[styles.container, { paddingBottom: getBottomNavigationBottomPadding(insets.bottom) }]}
    >
      {TABS.map((tab) => {
        const isActive = tab.key === activeTab;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            accessibilityLabel={tab.label}
            onPress={() => onTabPress(tab.key)}
            style={styles.item}
          >
            <Image
              source={TAB_ICONS[tab.key][isActive ? 'active' : 'inactive']}
              style={styles.icon}
            />
            <Text style={isActive ? styles.activeLabel : styles.label}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    // 5칸(72×5)이 375 폭에 들어가도록 양옆 8(Figma `Bottom Navigation · 5탭`).
    paddingHorizontal: spacing[8],
    paddingTop: sizes.bottomNavigationTopPadding,
    borderTopLeftRadius: radius[20],
    borderTopRightRadius: radius[20],
    backgroundColor: colors.surface,
    boxShadow: bottomNavigationShadow,
  },
  item: {
    alignItems: 'center',
    gap: spacing[4],
    flex: 1,
    maxWidth: sizes.bottomNavigationItemWidth,
    height: sizes.bottomNavigationItemHeight,
  },
  icon: {
    width: sizes.tabIcon,
    height: sizes.tabIcon,
  },
  label: {
    ...textStyles.caption11Medium,
    color: colors.tabInactive,
  },
  activeLabel: {
    ...textStyles.caption11Bold,
    color: colors.textAccent,
  },
});
