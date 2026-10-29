import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/theme/colors';
import { fineSpacing, sizes } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

export type BottomNavigationTab = 'home' | 'announcement' | 'application' | 'profile';

const TABS: { key: BottomNavigationTab; label: string }[] = [
  { key: 'home', label: '홈' },
  { key: 'announcement', label: '공고' },
  { key: 'application', label: '신청 관리' },
  { key: 'profile', label: '내 정보' },
];

// Figma는 활성 상태 아이콘을 홈 탭만 그려 두었다. 다른 탭의 활성 아이콘은 그 화면 티켓에서 추가한다.
const TAB_ICONS = {
  home: require('@/assets/icons/tab-home-active.svg'),
  announcement: require('@/assets/icons/tab-announcement.svg'),
  application: require('@/assets/icons/tab-application.svg'),
  profile: require('@/assets/icons/tab-profile.svg'),
};

interface BottomNavigationProps {
  activeTab: BottomNavigationTab;
}

/**
 * 하단 탭 바의 모양만 그린다. 누름 동작이 없다.
 * TODO(S15P31A303-192): 실제 탭 구조(expo-router Tabs)로 옮기고 탭 이동을 연결한다.
 */
export function BottomNavigation({ activeTab }: BottomNavigationProps) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, { paddingBottom: fineSpacing[10] + insets.bottom }]}>
      {TABS.map((tab) => {
        const isActive = tab.key === activeTab;
        return (
          <View key={tab.key} style={styles.item}>
            <Image source={TAB_ICONS[tab.key]} style={styles.icon} />
            <Text style={isActive ? styles.activeLabel : styles.label}>{tab.label}</Text>
          </View>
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
    paddingHorizontal: fineSpacing[14],
    paddingTop: fineSpacing[10],
    borderTopWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  item: {
    alignItems: 'center',
    gap: fineSpacing[3],
    width: sizes.bottomNavigationItemWidth,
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
