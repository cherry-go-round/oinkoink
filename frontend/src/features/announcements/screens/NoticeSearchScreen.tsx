import { router } from 'expo-router';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  type TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Icon } from '@/components/Icon';
import { SearchField } from '@/components/SearchField';
import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { AnnouncementCard } from '../components/AnnouncementCard';
import { StatusTabs } from '../components/StatusTabs';
import { useNoticeSearch, useNoticeSearchCounts } from '../hooks/useNoticeSearch';
import { useRecentSearches } from '../hooks/useRecentSearches';
import { getDefaultSearchTab, isSearchEmpty } from '../noticeSearch';
import { getAsOfDate } from '../receipt';
import type { AnnouncementStatusTab } from '../types';

/**
 * 공고 검색(Figma 「공고 검색」 `1284:5210` 외). 목록 상단 돋보기로 들어온다.
 * 키보드의 「검색」을 누르면 접수 전·접수 중·접수 마감을 모두 찾고(필터·관심 지역은 적용하지 않음),
 * 목록처럼 접수 상태 탭으로 나눠 보인다. 제출 전에는 기기에 저장한 최근 검색어를 보인다.
 */
export function NoticeSearchScreen() {
  const insets = useSafeAreaInsets();
  const inputRef = useRef<TextInput>(null);
  const [input, setInput] = useState('');
  // 제출한 검색어. 제출 전에는 null이라 요청하지 않는다.
  const [keyword, setKeyword] = useState<string | null>(null);
  // 사용자가 직접 고른 탭. 고르기 전에는 건수를 보고 정한다.
  const [chosenTab, setChosenTab] = useState<AnnouncementStatusTab | null>(null);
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

  function handleAnnouncementPress(noticeId: string) {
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
      <EmptyState
        message={`‘${keyword}’에 맞는 공고가 없어요.`}
        description="검색어를 줄이거나 다른 말로 찾아보세요."
      />
    );
  } else if (result.items.length === 0 && (result.error ?? searchCounts.error)) {
    content = (
      <ErrorState error={(result.error ?? searchCounts.error)!} onRetryPress={handleRetry} />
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
          renderItem={({ item }) => (
            <AnnouncementCard
              notice={item}
              today={getAsOfDate(result.response?.asOf ?? '')}
              onPress={handleAnnouncementPress}
              highlightKeyword={keyword}
            />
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
    </View>
  );
}

interface RecentSearchesProps {
  searches: string[];
  onSearchPress: (keyword: string) => void;
  onRemovePress: (keyword: string) => void;
  onClearPress: () => void;
}

/** 최근 검색어 목록(Figma 03-1 입력 전 `2057:1790`). 한 줄에 하나, 새 검색어가 맨 위. 없으면 아무것도 보이지 않는다. */
function RecentSearches({
  searches,
  onSearchPress,
  onRemovePress,
  onClearPress,
}: RecentSearchesProps) {
  if (searches.length === 0) {
    return null;
  }
  return (
    <View style={styles.recent}>
      <View style={styles.recentHeader}>
        <Text style={styles.recentTitle}>최근 검색어</Text>
        <Pressable accessibilityRole="button" hitSlop={spacing[8]} onPress={onClearPress}>
          <Text style={styles.recentClear}>전체 삭제</Text>
        </Pressable>
      </View>
      <View>
        {searches.map((search) => (
          // 줄과 지우기를 형제 버튼으로 둔다(웹에서 버튼 안에 버튼을 넣지 않기 위해).
          <View key={search} style={styles.recentRow}>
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
              onPress={() => onRemovePress(search)}
              style={styles.recentRemove}
            >
              <Icon name="x" size={18} color={colors.textMuted} />
            </Pressable>
          </View>
        ))}
      </View>
    </View>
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
