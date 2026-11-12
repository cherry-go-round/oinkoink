import { router, useNavigation, useScrollToTop } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState, type EmptyStateAction } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Icon } from '@/components/Icon';
import { InterestRegionSheet } from '@/components/InterestRegionSheet';
import { toFilterContextParams } from '@/features/announcementDetail/filterContext';
import { useBottomNavigationInset } from '@/hooks/useBottomNavigationInset';
import { useInterestRegions } from '@/hooks/useInterestRegions';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { regionOptions } from '@/utils/region/regionData';
import type { InterestRegion } from '@/utils/region/types';

import { AnnouncementCard } from '../components/AnnouncementCard';
import { FilterChips, type FilterChipKind } from '../components/FilterChips';
import { FilterGroupSheet } from '../components/FilterGroupSheet';
import { FilterSheet } from '../components/FilterSheet';
import { StatusTabs } from '../components/StatusTabs';
import { clearDetailFilters, hasDetailFilters, type FilterGroupKey } from '../filters';
import { useNoticeList } from '../hooks/useNoticeList';
import { SORT_LABELS, STATUS_TAB_LABELS } from '../labels';
import { initialFilters } from '../mocks';
import { getAsOfDate } from '../receipt';
import type { AnnouncementFilters, AnnouncementStatusTab, NoticeListItem } from '../types';

interface AnnouncementListScreenProps {
  /** 지금 탭. 라우트 파라미터가 원본이라 홈에서 다른 칸을 눌러 들어와도 그 탭이 된다. */
  statusTab: AnnouncementStatusTab;
  onStatusTabChange: (tab: AnnouncementStatusTab) => void;
}

/**
 * 공고 목록(01). Figma '06 최종 Wireframes' 공고 목록 모음(`349:109`).
 * A11로 20건씩 불러오고, 목록 끝에 닿으면 다음 쪽을 붙인다.
 */
export function AnnouncementListScreen({
  statusTab,
  onStatusTabChange,
}: AnnouncementListScreenProps) {
  const insets = useSafeAreaInsets();
  const bottomNavigationInset = useBottomNavigationInset();
  // 지역은 홈과 같은 기기 저장 관심 지역을 쓰고, 나머지 필터는 이 화면 안에서만 바뀐다.
  // TODO: 상세 필터를 기기에 저장해 앱을 다시 켜도 유지한다.
  const [detailFilters, setDetailFilters] = useState<AnnouncementFilters>(initialFilters);
  const interestRegions = useInterestRegions();
  const filters: AnnouncementFilters = { ...detailFilters, regions: interestRegions.regions ?? [] };
  const [isFilterSheetOpen, setIsFilterSheetOpen] = useState(false);
  // 칩 하나로 연 항목 시트(-708). 열려 있지 않으면 null
  const [openGroup, setOpenGroup] = useState<FilterGroupKey | null>(null);
  const [isRegionSheetOpen, setIsRegionSheetOpen] = useState(false);

  // 저장된 관심 지역을 읽기 전·읽지 못했을 때는 부르지 않는다.
  const noticeList = useNoticeList(statusTab, interestRegions.regions === null ? null : filters);
  const { response, refresh } = noticeList;

  // 공고 탭에서 하단 「공고」를 다시 누르면 맨 위로 올리고(useScrollToTop) 첫 쪽부터 새로 받는다.
  // 다른 탭에서 돌아올 때는 보던 목록을 그대로 둔다.
  const listRef = useRef<FlatList<NoticeListItem>>(null);
  useScrollToTop(listRef);
  const navigation = useNavigation();
  useEffect(
    () =>
      // 기본 내비게이션 타입에는 탭 이벤트가 없어 이름만 맞춘다. 탭 레이아웃이 tabPress를 보낸다.
      navigation.addListener('tabPress' as never, () => {
        if (navigation.isFocused()) {
          refresh();
        }
      }),
    [navigation, refresh],
  );

  function handleFilterApply(nextFilters: AnnouncementFilters) {
    setDetailFilters(nextFilters);
    setIsFilterSheetOpen(false);
    setOpenGroup(null);
  }

  // 「필터」는 전체 필터, 지역 칩은 관심 지역, 그 밖의 칩은 그 항목만 담은 시트를 연다(-708).
  function handleFilterChipPress(kind: FilterChipKind) {
    if (kind === 'all') {
      setIsFilterSheetOpen(true);
    } else if (kind === 'region') {
      handleRegionSheetOpen();
    } else {
      setOpenGroup(kind);
    }
  }

  // 홈 관심 지역과 같은 저장값에 저장한다.
  async function handleRegionApply(regions: InterestRegion[]) {
    if (await interestRegions.saveRegions(regions)) {
      setIsRegionSheetOpen(false);
    }
  }

  function handleRegionSheetOpen() {
    interestRegions.clearSaveError();
    setIsRegionSheetOpen(true);
  }

  function handleAnnouncementPress(noticeId: string) {
    // 목록에서 고른 신청대상·지역을 넘겨 상세가 그 유형·지역부터 보이게 한다(-327 완료 기준 4).
    router.push({
      pathname: '/announcements/[id]',
      params: {
        id: noticeId,
        ...toFilterContextParams(filters.applicantTypes, filters.regions),
      },
    });
  }

  const regionSheet = isRegionSheetOpen && (
    <InterestRegionSheet
      regionOptions={regionOptions}
      initialRegions={filters.regions}
      onApply={handleRegionApply}
      onClose={() => setIsRegionSheetOpen(false)}
      error={interestRegions.saveError}
    />
  );

  const emptyState = getEmptyState({
    statusTab,
    hasDetailFilter: hasDetailFilters(filters),
    onTabChange: onStatusTabChange,
    onRegionChangePress: handleRegionSheetOpen,
    onFilterReset: () => setDetailFilters((previous) => clearDetailFilters(previous)),
  });

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* 상단바(Figma 공고 목록 11/12 `2047:503`). 오른쪽 여백은 홈과 같이 알림 아이콘 끝을 화면 여백 20에 맞춘다. */}
      <View style={styles.topBar}>
        <Text style={styles.appTitle} accessibilityRole="header">
          공고
        </Text>
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="검색"
            onPress={() => router.push('/announcements/search')}
            style={styles.iconButton}
          >
            <Icon name="search" size={sizes.iconLarge} color={colors.textPrimary} />
          </Pressable>
          {/* TODO: 알림 화면이 생기면 연결한다(홈 알림과 같음). */}
          <Pressable accessibilityRole="button" accessibilityLabel="알림" style={styles.iconButton}>
            <Icon name="bell" size={sizes.iconLarge} color={colors.textPrimary} />
          </Pressable>
        </View>
      </View>
      <StatusTabs activeTab={statusTab} onTabChange={onStatusTabChange} />
      {/* 필터 칩은 목록과 함께 올라가지 않도록 상단바·탭 아래에 고정한다. */}
      <View style={styles.filterBar}>
        <FilterChips filters={filters} onChipPress={handleFilterChipPress} />
      </View>

      <FlatList
        ref={listRef}
        style={styles.scroll}
        // 탭바가 목록 위에 겹쳐 있어 그만큼 아래를 띄운다(-704).
        contentContainerStyle={[
          styles.listBody,
          { paddingBottom: spacing[24] + bottomNavigationInset },
        ]}
        data={noticeList.items}
        keyExtractor={(notice) => notice.noticeId}
        renderItem={({ item }) => (
          <AnnouncementCard
            notice={item}
            today={getAsOfDate(response?.asOf ?? '')}
            onPress={handleAnnouncementPress}
          />
        )}
        onEndReached={noticeList.loadMore}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={
          response && (
            <View style={styles.countRow}>
              <Text style={styles.count}>
                {`${STATUS_TAB_LABELS[statusTab]} 공고 ${response.totalCount}건`}
              </Text>
              {response.totalCount > 0 && (
                <Text style={styles.sortLabel}>{SORT_LABELS[statusTab]}</Text>
              )}
            </View>
          )
        }
        ListEmptyComponent={
          interestRegions.loadError ? (
            <EmptyState
              message={interestRegions.loadError}
              actions={[{ label: '지역 선택', onPress: handleRegionSheetOpen }]}
            />
          ) : noticeList.isLoading ? (
            <ActivityIndicator color={colors.textAccent} style={styles.loading} />
          ) : noticeList.error ? (
            <ErrorState error={noticeList.error} onRetryPress={noticeList.reload} />
          ) : (
            <EmptyState message={emptyState.message} actions={emptyState.actions} />
          )
        }
        ListFooterComponent={
          noticeList.items.length === 0 ? null : noticeList.isLoading ? (
            <ActivityIndicator color={colors.textAccent} style={styles.loading} />
          ) : noticeList.error ? (
            // 다음 쪽 실패: 받은 카드는 두고 아래에 작게 띄운다.
            <ErrorState error={noticeList.error} onRetryPress={noticeList.reload} size="inline" />
          ) : null
        }
      />

      {/* 필터 시트에서 지역을 바꿀 때는 필터 시트를 닫지 않고 그 안에 지역 시트를 띄운다(-647). */}
      {isFilterSheetOpen ? (
        <FilterSheet
          statusTab={statusTab}
          initialFilters={filters}
          onApply={handleFilterApply}
          onRegionChangePress={handleRegionSheetOpen}
          onClose={() => setIsFilterSheetOpen(false)}
        >
          {regionSheet}
        </FilterSheet>
      ) : (
        regionSheet
      )}
      {openGroup !== null ? (
        <FilterGroupSheet
          group={openGroup}
          statusTab={statusTab}
          initialFilters={filters}
          onApply={handleFilterApply}
          onClose={() => setOpenGroup(null)}
        />
      ) : null}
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
 * 접수 마감 탭의 지역 안내는 Figma에 없어 같은 형식으로 맞췄다.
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
        message: '현재 관심 지역에\n접수 마감된 공고가 없어요.',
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
    paddingLeft: spacing[20],
    paddingRight: sizes.homeTopBarRightInset,
  },
  appTitle: {
    ...textStyles.title18Bold,
    color: colors.textAccent,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[6],
  },
  iconButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.iconButton,
    height: sizes.iconButton,
    borderRadius: radius.full,
  },
  filterBar: {
    paddingTop: spacing[12],
    paddingBottom: spacing[12],
    paddingHorizontal: spacing[20],
    backgroundColor: colors.surface,
  },
  scroll: {
    flex: 1,
  },
  listBody: {
    gap: spacing[12],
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
  loading: {
    paddingVertical: spacing[24],
  },
  sortLabel: {
    ...textStyles.caption12Medium,
    paddingVertical: fineSpacing[6],
    color: colors.textSecondary,
  },
});
