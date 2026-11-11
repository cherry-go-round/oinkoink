import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/theme/colors';
import { fineSpacing, sizes, spacing } from '@/theme/spacing';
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
// 기본 회색은 Figma 아이콘 값 #C3C8D0이 파일에 들어 있고, 라벨 회색은 `colors.textMuted`다.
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

/** 하단 탭 바. `app/(tabs)/_layout.tsx`의 탭 내비게이터가 그리고 누르면 탭을 바꾼다. */
export function BottomNavigation({ activeTab, onTabPress }: BottomNavigationProps) {
  const insets = useSafeAreaInsets();

  return (
    <View
      accessibilityRole="tablist"
      style={[styles.container, { paddingBottom: fineSpacing[10] + insets.bottom }]}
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: sizes.bottomNavigationHeight,
    // 5칸(72×5)이 375 폭에 들어가도록 양옆 8(Figma `Bottom Navigation · 5탭`).
    paddingHorizontal: spacing[8],
    paddingTop: fineSpacing[10],
    borderTopWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  item: {
    alignItems: 'center',
    gap: fineSpacing[3],
    flex: 1,
    maxWidth: sizes.bottomNavigationItemWidth,
    height: sizes.bottomNavigationItemHeight,
    paddingTop: fineSpacing[5],
  },
  icon: {
    width: sizes.tabIcon,
    height: sizes.tabIcon,
  },
  label: {
    ...textStyles.caption11Medium,
    color: colors.textMuted,
  },
  activeLabel: {
    ...textStyles.caption11Bold,
    color: colors.textAccent,
  },
});
