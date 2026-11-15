import { router, useNavigation, useScrollToTop } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { FadeInView } from '@/components/FadeInView';
import { Icon } from '@/components/Icon';
import { InterestRegionSheet } from '@/components/InterestRegionSheet';
import { Toast } from '@/components/Toast';
import { toFilterContextParams } from '@/features/noticeDetail/filterContext';
import { useBottomNavigationInset } from '@/hooks/useBottomNavigationInset';
import { useCrossfadeText } from '@/hooks/useCrossfadeText';
import { useInterestRegions } from '@/hooks/useInterestRegions';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import { regionOptions } from '@/utils/region/regionData';
import type { InterestRegion } from '@/utils/region/types';

import { NoticeCard } from '../components/NoticeCard';
import { FilterChips, type FilterChipKind } from '../components/FilterChips';
import { FilterGroupSheet } from '../components/FilterGroupSheet';
import { FilterSheet } from '../components/FilterSheet';
import { NoticeCardSkeletons } from '../components/NoticeCardSkeleton';
import { ScrapOnlyToggle } from '../components/ScrapOnlyToggle';
import { StatusTabs } from '../components/StatusTabs';
import { hasDetailFilters, type FilterGroupKey } from '../filters';
import { useNoticeBookmark } from '../hooks/useNoticeBookmark';
import { useNoticeList } from '../hooks/useNoticeList';
import {
  NOTICE_EMPTY_MESSAGES,
  SCRAP_ONLY_COUNT_PREFIX,
  SCRAP_ONLY_EMPTY,
  STATUS_TAB_LABELS,
} from '../labels';
import { initialFilters } from '../mocks';
import { getCardEntrance } from '../motion';
import { getAsOfDate } from '@/utils/date';
import type { NoticeFilters, NoticeStatusTab, NoticeListItem } from '../types';

/** 탭·필터가 바뀔 때 목록 크로스페이드. Figma 주석 ① `2047:511` */
const LIST_CROSSFADE_DURATION = 150;

interface NoticeListScreenProps {
  /** 지금 탭. 라우트 파라미터가 원본이라 홈에서 다른 칸을 눌러 들어와도 그 탭이 된다. */
  statusTab: NoticeStatusTab;
  onStatusTabChange: (tab: NoticeStatusTab) => void;
}

/**
 * 공고 목록(01). Figma '06 최종 Wireframes' 공고 목록 모음(`349:109`).
 * A11로 20건씩 불러오고, 목록 끝에 닿으면 다음 쪽을 붙인다.
 * 모션(-710, Figma 주석 ⓪~⑦): 처음 불러오는 동안 카드 모양 자리 3장, 카드는 위부터 차례로 떠오르고,
 * 탭·필터가 바뀌면 목록이 크로스페이드되며 맨 위로 간다. 건수 숫자는 크로스페이드, 빈 화면 문구는 페이드인.
 */
export function NoticeListScreen({ statusTab, onStatusTabChange }: NoticeListScreenProps) {
  const insets = useSafeAreaInsets();
  const bottomNavigationInset = useBottomNavigationInset();
  // 지역은 홈과 같은 기기 저장 관심 지역을 쓰고, 나머지 필터는 이 화면 안에서만 바뀐다.
  // TODO: 상세 필터를 기기에 저장해 앱을 다시 켜도 유지한다.
  const [detailFilters, setDetailFilters] = useState<NoticeFilters>(initialFilters);
  const interestRegions = useInterestRegions();
  const filters: NoticeFilters = { ...detailFilters, regions: interestRegions.regions ?? [] };
  const [isFilterSheetOpen, setIsFilterSheetOpen] = useState(false);
  // 칩 하나로 연 항목 시트(-708). 열려 있지 않으면 null
  const [openGroup, setOpenGroup] = useState<FilterGroupKey | null>(null);
  const [isRegionSheetOpen, setIsRegionSheetOpen] = useState(false);
  // 「스크랩만 보기」(-797). 화면에만 들고 있어 앱을 다시 켜면 꺼진 채로 시작한다
  const [isScrapOnly, setIsScrapOnly] = useState(false);
  // 스크랩 저장·해제 실패 안내(-778)
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const hideToast = useCallback(() => setToastMessage(null), []);
  const bookmark = useNoticeBookmark(setToastMessage);

  // 저장된 관심 지역을 읽기 전·읽지 못했을 때는 부르지 않는다.
  const noticeList = useNoticeList(
    statusTab,
    interestRegions.regions === null ? null : filters,
    isScrapOnly ? 'bookmarked' : 'all',
  );
  const { response, refresh } = noticeList;
  const isReduceMotion = useReduceMotion();
  const countText = useCrossfadeText(
    response ? response.totalCount.toLocaleString() : '',
    isReduceMotion,
  );
  // 스크랩만 보기를 켜면 상태 탭 이름을 떼고 「스크랩한 공고 n건」으로 센다
  const countPrefix = isScrapOnly
    ? SCRAP_ONLY_COUNT_PREFIX
    : `${STATUS_TAB_LABELS[statusTab]} 공고 `;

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

  // 탭·필터가 바뀌면 목록을 맨 위로 올리고 크로스페이드한다. 그리기 전에 투명하게 해서 깜빡이지 않게 한다.
  const listKey = `${statusTab}|${JSON.stringify(filters)}`;
  const [listOpacity] = useState(() => new Animated.Value(1));
  const lastListKeyRef = useRef(listKey);
  useLayoutEffect(() => {
    if (lastListKeyRef.current === listKey) {
      return;
    }
    lastListKeyRef.current = listKey;
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
    listOpacity.setValue(0);
    const animation = Animated.timing(listOpacity, {
      toValue: 1,
      duration: LIST_CROSSFADE_DURATION,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [listKey, listOpacity]);

  function handleFilterApply(nextFilters: NoticeFilters) {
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

  function handleNoticePress(noticeId: string) {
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

  const emptyMessages = NOTICE_EMPTY_MESSAGES[statusTab];
  const isFiltered = hasDetailFilters(filters);
  const emptyMessage = isScrapOnly
    ? isFiltered
      ? SCRAP_ONLY_EMPTY.filtered
      : SCRAP_ONLY_EMPTY.message
    : isFiltered
      ? emptyMessages.filtered
      : emptyMessages.default;
  // 스크랩이 하나도 없을 때만 무엇을 하면 되는지 두 줄로 덧붙인다(설계 5-4)
  const emptyDescription = isScrapOnly && !isFiltered ? SCRAP_ONLY_EMPTY.description : undefined;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* 상단바(Figma 공고 목록 11/12 `2047:503`). 알림은 홈 상단바에만 두고 여기엔 검색만(11/12 결정).
          오른쪽 여백은 홈과 같이 아이콘 끝을 화면 여백 20에 맞춘다. */}
      <View style={styles.topBar}>
        <Text style={styles.appTitle} accessibilityRole="header">
          공고
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="검색"
          onPress={() => router.push('/announcements/search')}
          style={styles.iconButton}
        >
          <Icon name="search" size={sizes.iconLarge} color={colors.textPrimary} />
        </Pressable>
      </View>
      <StatusTabs activeTab={statusTab} onTabChange={onStatusTabChange} />
      {/* 필터 칩은 목록과 함께 올라가지 않도록 상단바·탭 아래에 고정한다. */}
      <View style={styles.filterBar}>
        <FilterChips filters={filters} onChipPress={handleFilterChipPress} />
      </View>

      <Animated.FlatList
        ref={listRef}
        style={[styles.scroll, { opacity: listOpacity }]}
        // 탭바가 목록 위에 겹쳐 있어 그만큼 아래를 띄운다(-704).
        contentContainerStyle={[
          styles.listBody,
          { paddingBottom: spacing[24] + bottomNavigationInset },
        ]}
        data={noticeList.items}
        keyExtractor={(notice) => notice.noticeId}
        renderItem={({ item, index }) => (
          // 첫 화면 6장은 위부터 40ms 간격으로 떠오르고, 그 뒤는 페이드만(Figma 주석 ④).
          <FadeInView {...getCardEntrance(index)}>
            <NoticeCard
              notice={item}
              today={getAsOfDate(response?.asOf ?? '')}
              onPress={handleNoticePress}
              onScrapPress={bookmark.toggleBookmark}
              isScrapPending={bookmark.isPending(item.noticeId)}
            />
          </FadeInView>
        )}
        onEndReached={noticeList.loadMore}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={
          response && (
            <View style={styles.countRow}>
              {/* 숫자만 크로스페이드(Figma 주석 ③). 낭독은 한 줄로 읽는다 */}
              <View
                accessible
                accessibilityLabel={`${countPrefix}${response.totalCount}건`}
                style={styles.countTitle}
              >
                <Text style={styles.count}>{countPrefix}</Text>
                <Animated.Text style={[styles.count, { opacity: countText.opacity }]}>
                  {countText.text}
                </Animated.Text>
                <Text style={styles.count}>건</Text>
              </View>
              {/* 정렬 안내 글자가 있던 자리다. 탭별 정렬은 그대로지만 글자로는 알리지 않는다(-797) */}
              <ScrapOnlyToggle isOn={isScrapOnly} onChange={setIsScrapOnly} />
            </View>
          )
        }
        ListEmptyComponent={
          interestRegions.loadError ? (
            <FadeInView>
              <EmptyState
                message={interestRegions.loadError}
                actions={[{ label: '지역 선택', onPress: handleRegionSheetOpen }]}
              />
            </FadeInView>
          ) : noticeList.isLoading ? (
            <NoticeCardSkeletons />
          ) : noticeList.error ? (
            <FadeInView>
              <ErrorState error={noticeList.error} onRetryPress={noticeList.reload} />
            </FadeInView>
          ) : (
            // 문구가 바뀌면(탭·필터) 다시 페이드인한다.
            <FadeInView key={emptyMessage} style={styles.emptyFill}>
              <EmptyState
                message={emptyMessage}
                description={emptyDescription}
                size={emptyDescription ? 'screen' : 'center'}
              />
            </FadeInView>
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
      {toastMessage !== null ? (
        <Toast
          message={toastMessage}
          bottomOffset={spacing[16] + bottomNavigationInset}
          onHide={hideToast}
        />
      ) : null}
    </View>
  );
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
    // 빈 화면 글자가 남은 목록 자리 가운데에 오도록 본문이 남은 높이를 채운다(-707).
    flexGrow: 1,
    gap: spacing[12],
    paddingBottom: spacing[24],
    paddingHorizontal: spacing[20],
  },
  countTitle: {
    flexDirection: 'row',
  },
  emptyFill: {
    flex: 1,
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
});
