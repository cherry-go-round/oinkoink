import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomNavigation } from '@/components/BottomNavigation';
import { EmptyState, type EmptyStateAction } from '@/components/EmptyState';
import { InterestRegionSheet } from '@/features/home/components/InterestRegionSheet';
import { regionOptions } from '@/features/home/mocks';
import type { InterestRegion } from '@/features/home/types';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { AnnouncementCard } from '../components/AnnouncementCard';
import { FilterChips } from '../components/FilterChips';
import { FilterSheet } from '../components/FilterSheet';
import { StatusTabs } from '../components/StatusTabs';
import { clearDetailFilters, filterAnnouncements, hasDetailFilters } from '../filters';
import { SORT_LABELS, STATUS_TAB_LABELS } from '../labels';
import { initialFilters, mockAnnouncements } from '../mocks';
import type { AnnouncementFilters, AnnouncementStatusTab } from '../types';

interface AnnouncementListScreenProps {
  initialTab: AnnouncementStatusTab;
}

/** 공고 목록(01). Figma '06 최종 Wireframes' 공고 목록 모음(`349:109`). */
export function AnnouncementListScreen({ initialTab }: AnnouncementListScreenProps) {
  const insets = useSafeAreaInsets();
  const [statusTab, setStatusTab] = useState(initialTab);
  // TODO: 필터를 기기에 저장해 앱을 다시 켜도 유지한다(관심 지역 저장 위치 확인 후).
  const [filters, setFilters] = useState<AnnouncementFilters>(initialFilters);
  const [isFilterSheetOpen, setIsFilterSheetOpen] = useState(false);
  const [isRegionSheetOpen, setIsRegionSheetOpen] = useState(false);

  // TODO(S15P31A303-170): 공고 목록 API를 연결하면 목 데이터 거르기 대신 응답을 쓴다.
  const announcements = filterAnnouncements(mockAnnouncements, statusTab, filters);

  function handleFilterApply(nextFilters: AnnouncementFilters) {
    setFilters(nextFilters);
    setIsFilterSheetOpen(false);
  }

  function handleRegionApply(regions: InterestRegion[]) {
    // TODO: 관심 지역 저장 API가 생기면 저장한다. 지금은 이 화면 안에서만 바뀐다.
    setFilters((previous) => ({ ...previous, regions }));
    setIsRegionSheetOpen(false);
  }

  function handleRegionChangePress() {
    setIsFilterSheetOpen(false);
    setIsRegionSheetOpen(true);
  }

  function handleAnnouncementPress(announcementId: string) {
    router.push({ pathname: '/announcements/[id]', params: { id: announcementId } });
  }

  function countAnnouncements(draftFilters: AnnouncementFilters): number {
    return filterAnnouncements(mockAnnouncements, statusTab, draftFilters).length;
  }

  const emptyState = getEmptyState({
    statusTab,
    hasDetailFilter: hasDetailFilters(filters),
    onTabChange: setStatusTab,
    onRegionChangePress: () => setIsRegionSheetOpen(true),
    onFilterReset: () => setFilters((previous) => clearDetailFilters(previous)),
  });

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Text style={styles.appTitle}>어디살까</Text>
        {/* TODO: 검색 화면이 생기면 연결한다. */}
        <Pressable accessibilityRole="button" accessibilityLabel="검색" style={styles.iconButton}>
          <Image source={require('@/assets/icons/search.svg')} style={styles.icon} />
        </Pressable>
      </View>
      <StatusTabs activeTab={statusTab} onTabChange={setStatusTab} />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.listBody}>
        <FilterChips filters={filters} onFilterPress={() => setIsFilterSheetOpen(true)} />
        <View style={styles.countRow}>
          <Text style={styles.count}>
            {`${STATUS_TAB_LABELS[statusTab]} 공고 ${announcements.length}건`}
          </Text>
          {announcements.length > 0 && (
            <Text style={styles.sortLabel}>{SORT_LABELS[statusTab]}</Text>
          )}
        </View>
        {announcements.length === 0 ? (
          <EmptyState message={emptyState.message} actions={emptyState.actions} />
        ) : (
          announcements.map((announcement) => (
            <AnnouncementCard
              key={announcement.id}
              announcement={announcement}
              onPress={handleAnnouncementPress}
            />
          ))
        )}
      </ScrollView>
      <BottomNavigation activeTab="announcement" />

      {isFilterSheetOpen && (
        <FilterSheet
          initialFilters={filters}
          countAnnouncements={countAnnouncements}
          onApply={handleFilterApply}
          onRegionChangePress={handleRegionChangePress}
          onClose={() => setIsFilterSheetOpen(false)}
        />
      )}
      {isRegionSheetOpen && (
        <InterestRegionSheet
          regionOptions={regionOptions}
          initialRegions={filters.regions}
          onApply={handleRegionApply}
          onClose={() => setIsRegionSheetOpen(false)}
        />
      )}
    </View>
  );
}

interface EmptyStateOptions {
  statusTab: AnnouncementStatusTab;
  hasDetailFilter: boolean;
  onTabChange: (tab: AnnouncementStatusTab) => void;
  onRegionChangePress: () => void;
  onFilterReset: () => void;
}

/**
 * 빈 화면 문구와 버튼. 신청대상·공급유형·공급주체를 골랐으면 '필터 초기화'(Figma `355:386`),
 * 아니면 관심 지역에 공고가 없다는 안내(Figma `355:109`·`355:247`)를 보여 준다.
 * 마감 탭의 지역 안내는 Figma에 없어 같은 형식으로 맞췄다.
 */
function getEmptyState({
  statusTab,
  hasDetailFilter,
  onTabChange,
  onRegionChangePress,
  onFilterReset,
}: EmptyStateOptions): { message: string; actions: EmptyStateAction[] } {
  if (hasDetailFilter) {
    return {
      message: `현재 조건에 해당하는\n${STATUS_TAB_LABELS[statusTab]} 공고가 없어요.`,
      actions: [{ label: '필터 초기화', onPress: onFilterReset }],
    };
  }
  const regionAction: EmptyStateAction = {
    label: '지역 변경',
    onPress: onRegionChangePress,
    variant: 'secondary',
  };
  switch (statusTab) {
    case 'beforeReceipt':
      return {
        message: '현재 관심 지역에\n접수 예정인 공고가 없어요.',
        actions: [
          { label: '접수 중 공고 보기', onPress: () => onTabChange('receiving') },
          regionAction,
        ],
      };
    case 'receiving':
      return {
        message: '현재 관심 지역에\n접수 중인 공고가 없어요.',
        actions: [
          { label: '접수 전 공고 보기', onPress: () => onTabChange('beforeReceipt') },
          regionAction,
        ],
      };
    case 'closed':
      return {
        message: '현재 관심 지역에\n마감된 공고가 없어요.',
        actions: [{ ...regionAction, variant: 'primary' }],
      };
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: sizes.topAppBarHeight,
    paddingHorizontal: spacing[20],
  },
  appTitle: {
    ...textStyles.title18Bold,
    color: colors.textAccent,
  },
  iconButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.iconButton,
    height: sizes.iconButton,
    borderRadius: radius.full,
  },
  icon: {
    width: sizes.iconLarge,
    height: sizes.iconLarge,
  },
  scroll: {
    flex: 1,
  },
  listBody: {
    gap: spacing[12],
    paddingTop: spacing[12],
    paddingBottom: spacing[24],
    paddingHorizontal: spacing[20],
  },
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[8],
  },
  count: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  sortLabel: {
    ...textStyles.caption12Medium,
    paddingVertical: fineSpacing[6],
    color: colors.textSecondary,
  },
});
