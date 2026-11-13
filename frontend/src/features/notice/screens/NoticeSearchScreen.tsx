import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  FlatList,
  Keyboard,
  LayoutAnimation,
  Pressable,
  StyleSheet,
  Text,
  type TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { FadeInView } from '@/components/FadeInView';
import { Icon } from '@/components/Icon';
import { SearchField } from '@/components/SearchField';
import { Toast } from '@/components/Toast';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { NoticeCard } from '../components/NoticeCard';
import { StatusTabs } from '../components/StatusTabs';
import { useNoticeBookmark } from '../hooks/useNoticeBookmark';
import { useNoticeSearch, useNoticeSearchCounts } from '../hooks/useNoticeSearch';
import { useRecentSearches } from '../hooks/useRecentSearches';
import { getCardEntrance } from '../motion';
import { getDefaultSearchTab, isSearchEmpty } from '../noticeSearch';
import { getAsOfDate } from '@/utils/date';
import type { NoticeStatusTab } from '../types';

// Figma 주석 `2057:1801`: 지운 줄은 페이드아웃(150ms), 아래 줄들이 올라와 채운다(200ms).
const RECENT_FADE_OUT_DURATION = 150;
const RECENT_COLLAPSE_DURATION = 200;

/**
 * 공고 검색(Figma 「공고 검색」 `1284:5210` 외). 목록 상단 돋보기로 들어온다.
 * 키보드의 「검색」을 누르면 접수 전·접수 중·접수 마감을 모두 찾고(필터·관심 지역은 적용하지 않음),
 * 목록처럼 접수 상태 탭으로 나눠 보인다. 제출 전에는 기기에 저장한 최근 검색어를 보인다.
 */
export function NoticeSearchScreen() {
  const insets = useSafeAreaInsets();
  const inputRef = useRef<TextInput>(null);
  const [input, setInput] = useState('');
  // 스크랩 저장·해제 실패 안내(-778)
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const hideToast = useCallback(() => setToastMessage(null), []);
  const bookmark = useNoticeBookmark(setToastMessage);
  // 제출한 검색어. 제출 전에는 null이라 요청하지 않는다.
  const [keyword, setKeyword] = useState<string | null>(null);
  // 사용자가 직접 고른 탭. 고르기 전에는 건수를 보고 정한다.
  const [chosenTab, setChosenTab] = useState<NoticeStatusTab | null>(null);
  const recentSearches = useRecentSearches();
  const searchCounts = useNoticeSearchCounts(keyword);
  const statusTab = chosenTab ?? getDefaultSearchTab(searchCounts.counts);
  const result = useNoticeSearch(statusTab, keyword);

  function handleSubmit(value: string) {
    const trimmed = value.trim();
    if (trimmed === '') {
      return;
    }
    setInput(trimmed);
    setKeyword(trimmed);
    setChosenTab(null);
    recentSearches.addSearch(trimmed);
    Keyboard.dismiss();
  }

  function handleClear() {
    setInput('');
    setKeyword(null);
    setChosenTab(null);
    inputRef.current?.focus();
  }

  function handleRetry() {
    searchCounts.reload();
    result.reload();
  }

  function handleNoticePress(noticeId: string) {
    router.push({ pathname: '/announcements/[id]', params: { id: noticeId } });
  }

  let content;
  if (keyword === null) {
    content = (
      <RecentSearches
        searches={recentSearches.searches}
        onSearchPress={handleSubmit}
        onRemovePress={recentSearches.removeSearch}
        onClearPress={recentSearches.clearSearches}
      />
    );
  } else if (searchCounts.isDone && isSearchEmpty(searchCounts.counts)) {
    content = (
      // 검색어가 바뀌면 다시 페이드인한다(Figma 주석 `2059:766`).
      <FadeInView key={keyword}>
        <EmptyState
          message={`‘${keyword}’에 맞는 공고가 없어요.`}
          description="검색어를 줄이거나 다른 말로 찾아보세요."
        />
      </FadeInView>
    );
  } else if (result.items.length === 0 && (result.error ?? searchCounts.error)) {
    content = (
      <FadeInView isLifted={false}>
        <ErrorState error={(result.error ?? searchCounts.error)!} onRetryPress={handleRetry} />
      </FadeInView>
    );
  } else {
    const totalCount = searchCounts.counts[statusTab] ?? result.response?.totalCount ?? null;
    content = (
      <>
        <StatusTabs activeTab={statusTab} onTabChange={setChosenTab} counts={searchCounts.counts} />
        <FlatList
          style={styles.results}
          contentContainerStyle={styles.resultBody}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          data={result.items}
          keyExtractor={(notice) => notice.noticeId}
          renderItem={({ item, index }) => (
            // 공고 목록과 같은 카드 등장(Figma 주석 ④·`2057:1832`)
            <FadeInView {...getCardEntrance(index)}>
              <NoticeCard
                notice={item}
                today={getAsOfDate(result.response?.asOf ?? '')}
                onPress={handleNoticePress}
                highlightKeyword={keyword}
                onScrapPress={bookmark.toggleBookmark}
                isScrapPending={bookmark.isPending(item.noticeId)}
              />
            </FadeInView>
          )}
          onEndReached={result.loadMore}
          onEndReachedThreshold={0.5}
          ListHeaderComponent={
            totalCount !== null ? (
              <Text style={styles.count}>{`${totalCount}건의 검색 결과`}</Text>
            ) : null
          }
          ListEmptyComponent={
            result.isLoading ? (
              <ActivityIndicator color={colors.textAccent} style={styles.loading} />
            ) : (
              <EmptyState
                message={`‘${keyword}’에 맞는 공고가 없어요.`}
                description="다른 접수 상태 탭을 확인해 보세요."
                size="inline"
              />
            )
          }
          ListFooterComponent={
            result.items.length === 0 ? null : result.isLoading ? (
              <ActivityIndicator color={colors.textAccent} style={styles.loading} />
            ) : result.error ? (
              <ErrorState error={result.error} onRetryPress={result.reload} size="inline" />
            ) : null
          }
        />
      </>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="뒤로 가기"
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Icon name="chevron-left" size={24} />
        </Pressable>
        <SearchField
          inputRef={inputRef}
          value={input}
          onChangeText={setInput}
          onSubmit={() => handleSubmit(input)}
          onClear={handleClear}
          placeholder="공고명, 지역, 단지명으로 검색"
          autoFocus
        />
      </View>
      {content}
      {toastMessage !== null ? (
        <Toast
          message={toastMessage}
          bottomOffset={spacing[16] + insets.bottom}
          onHide={hideToast}
        />
      ) : null}
    </View>
  );
}

interface RecentSearchesProps {
  searches: string[];
  onSearchPress: (keyword: string) => void;
  onRemovePress: (keyword: string) => void;
  onClearPress: () => void;
}

/**
 * 최근 검색어 목록(Figma 03-1 입력 전 `2057:1790`). 한 줄에 하나, 새 검색어가 맨 위. 없으면 아무것도 보이지 않는다.
 * ×를 누르면 그 줄이 페이드아웃한 뒤 지워지고 아래 줄들이 올라온다. 「전체 삭제」는 전부 함께 페이드아웃한다.
 * 「동작 줄이기」면 올라오는 움직임 없이 페이드만 한다.
 */
function RecentSearches({
  searches,
  onSearchPress,
  onRemovePress,
  onClearPress,
}: RecentSearchesProps) {
  const isReduceMotion = useReduceMotion();
  const [listOpacity] = useState(() => new Animated.Value(1));

  function handleRemove(search: string) {
    if (!isReduceMotion) {
      LayoutAnimation.configureNext({
        duration: RECENT_COLLAPSE_DURATION,
        update: { type: LayoutAnimation.Types.easeInEaseOut },
      });
    }
    onRemovePress(search);
  }

  function handleClear() {
    Animated.timing(listOpacity, {
      toValue: 0,
      duration: RECENT_FADE_OUT_DURATION,
      useNativeDriver: true,
    }).start(() => {
      onClearPress();
      // 목록이 빠진 뒤 다음 검색어가 생기면 다시 보이게 되돌려 둔다.
      listOpacity.setValue(1);
    });
  }

  if (searches.length === 0) {
    return null;
  }
  return (
    <Animated.View style={[styles.recent, { opacity: listOpacity }]}>
      <View style={styles.recentHeader}>
        <Text style={styles.recentTitle}>최근 검색어</Text>
        <Pressable accessibilityRole="button" hitSlop={spacing[8]} onPress={handleClear}>
          <Text style={styles.recentClear}>전체 삭제</Text>
        </Pressable>
      </View>
      <View>
        {searches.map((search) => (
          <RecentSearchRow
            key={search}
            search={search}
            onSearchPress={onSearchPress}
            onRemovePress={handleRemove}
          />
        ))}
      </View>
    </Animated.View>
  );
}

interface RecentSearchRowProps {
  search: string;
  onSearchPress: (keyword: string) => void;
  onRemovePress: (keyword: string) => void;
}

/** 최근 검색어 한 줄. 줄과 지우기를 형제 버튼으로 둔다(웹에서 버튼 안에 버튼을 넣지 않기 위해). */
function RecentSearchRow({ search, onSearchPress, onRemovePress }: RecentSearchRowProps) {
  const [opacity] = useState(() => new Animated.Value(1));
  const [isRemoving, setIsRemoving] = useState(false);

  function handleRemovePress() {
    if (isRemoving) {
      return;
    }
    setIsRemoving(true);
    Animated.timing(opacity, {
      toValue: 0,
      duration: RECENT_FADE_OUT_DURATION,
      useNativeDriver: true,
    }).start(() => onRemovePress(search));
  }

  return (
    <Animated.View style={[styles.recentRow, { opacity }]}>
      <Pressable
        accessibilityRole="button"
        onPress={() => onSearchPress(search)}
        style={styles.recentSearch}
      >
        <Text numberOfLines={1} style={styles.recentLabel}>
          {search}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${search} 지우기`}
        onPress={handleRemovePress}
        style={styles.recentRemove}
      >
        <Icon name="x" size={18} color={colors.textMuted} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    paddingHorizontal: spacing[16],
    paddingVertical: spacing[8],
  },
  backButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.iconButton,
    height: sizes.iconButton,
    borderRadius: radius.full,
  },
  results: {
    flex: 1,
    backgroundColor: colors.bgSubtle,
  },
  resultBody: {
    gap: spacing[12],
    paddingTop: spacing[12],
    paddingBottom: spacing[24],
    paddingHorizontal: spacing[20],
  },
  count: {
    ...textStyles.caption12Regular,
    color: colors.iconInactive,
  },
  loading: {
    marginTop: spacing[24],
  },
  recent: {
    gap: spacing[8],
    paddingTop: spacing[16],
    paddingHorizontal: spacing[20],
  },
  recentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  recentTitle: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  recentClear: {
    ...textStyles.caption12Regular,
    color: colors.iconInactive,
  },
  // 줄: 위아래 12 + Body/16(줄 높이 25) = 49, 구분선·바탕 없음
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  recentSearch: {
    flex: 1,
    paddingVertical: spacing[12],
  },
  recentLabel: {
    ...textStyles.body16Regular,
    color: colors.textPrimary,
  },
  // X 18은 줄 오른쪽 끝에 붙이고, 누르는 자리는 40 × 줄 높이로 넓힌다.
  recentRemove: {
    alignSelf: 'stretch',
    alignItems: 'flex-end',
    justifyContent: 'center',
    width: sizes.recentSearchRemoveWidth,
  },
});
