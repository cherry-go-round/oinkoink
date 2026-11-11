import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Button } from '@/components/Button';
import { FieldBox, fieldTextStyle } from '@/features/onboarding/components/FieldBox';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { searchApplicationNotices } from '../api';
import { getNoticeSubtitle } from '../labels';
import { applicationRecordKeys } from '../queryKeys';
import type { ApplicationNoticeItem } from '../types';
import { StepLayout } from './StepLayout';

/** 「검색」 버튼 폭(Figma). */
const SEARCH_BUTTON_WIDTH = 64;

interface NoticeSearchStepProps {
  input: string;
  onInputChange: (input: string) => void;
  /** 제출한 검색어. 제출 전에는 요청하지 않는다. */
  keyword: string | null;
  onKeywordChange: (keyword: string) => void;
  pickedNotice: ApplicationNoticeItem | null;
  onNoticePick: (notice: ApplicationNoticeItem | null) => void;
  onManualPress: () => void;
  onNextPress: () => void;
}

/** ① 공고 검색(Figma `971:1509` 외). 결과·0건·기록함·조회 실패를 같은 자리에 보인다. */
export function NoticeSearchStep({
  input,
  onInputChange,
  keyword,
  onKeywordChange,
  pickedNotice,
  onNoticePick,
  onManualPress,
  onNextPress,
}: NoticeSearchStepProps) {
  const [isFocused, setIsFocused] = useState(false);

  const searchQuery = useQuery({
    queryKey: applicationRecordKeys.noticeSearch(keyword ?? ''),
    queryFn: () => searchApplicationNotices(keyword ?? ''),
    enabled: keyword !== null,
    retry: false,
  });

  function handleSearchPress() {
    const trimmed = input.trim();
    if (trimmed === '') {
      return;
    }
    onKeywordChange(trimmed);
    onNoticePick(null);
    Keyboard.dismiss();
  }

  return (
    <StepLayout
      title="신청한 공고를 찾아주세요"
      description="공고명이나 기관으로 검색할 수 있어요."
      buttonLabel="다음"
      isButtonDisabled={pickedNotice === null}
      onButtonPress={onNextPress}
    >
      <View style={styles.searchRow}>
        <View style={styles.searchField}>
          <FieldBox label="공고 검색" isFocused={isFocused}>
            <TextInput
              value={input}
              onChangeText={onInputChange}
              onSubmitEditing={handleSearchPress}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              placeholder="공고명이나 기관"
              placeholderTextColor={colors.iconInactive}
              returnKeyType="search"
              accessibilityLabel="공고 검색어"
              style={styles.input}
            />
          </FieldBox>
        </View>
        <View style={styles.searchButton}>
          <Button label="검색" size="medium" onPress={handleSearchPress} />
        </View>
      </View>

      {keyword !== null ? (
        <SearchResults
          isLoading={searchQuery.isLoading}
          isFailed={searchQuery.isError}
          totalCount={searchQuery.data?.totalCount ?? null}
          items={searchQuery.data?.items ?? []}
          pickedNoticeId={pickedNotice?.noticeId ?? null}
          onNoticePick={onNoticePick}
          onRetryPress={searchQuery.refetch}
        />
      ) : null}

      <Pressable accessibilityRole="button" onPress={onManualPress} style={styles.manualCard}>
        <Text style={styles.manualTitle}>공고를 찾지 못했나요?</Text>
        <Text style={styles.manualLink}>직접 입력하기</Text>
      </Pressable>
    </StepLayout>
  );
}

interface SearchResultsProps {
  isLoading: boolean;
  isFailed: boolean;
  totalCount: number | null;
  items: ApplicationNoticeItem[];
  pickedNoticeId: string | null;
  onNoticePick: (notice: ApplicationNoticeItem) => void;
  onRetryPress: () => void;
}

function SearchResults({
  isLoading,
  isFailed,
  totalCount,
  items,
  pickedNoticeId,
  onNoticePick,
  onRetryPress,
}: SearchResultsProps) {
  if (isLoading) {
    return <ActivityIndicator color={colors.textAccent} style={styles.loading} />;
  }

  return (
    <View style={styles.results}>
      <Text style={styles.resultHeading}>
        검색 결과
        {totalCount !== null ? <Text style={styles.resultCount}> {totalCount}건</Text> : null}
      </Text>
      {isFailed ? (
        <View style={styles.failedCard}>
          <Text style={styles.failedMessage}>공고를 불러오지 못했어요.</Text>
          <Button label="다시 시도" variant="light" size="small" onPress={onRetryPress} />
        </View>
      ) : null}
      {totalCount === 0 ? <Text style={styles.emptyMessage}>검색 결과가 없어요.</Text> : null}
      {items.map((notice) => (
        <NoticeResultCard
          key={notice.noticeId}
          notice={notice}
          isPicked={notice.noticeId === pickedNoticeId}
          onPress={() => onNoticePick(notice)}
        />
      ))}
    </View>
  );
}

interface NoticeResultCardProps {
  notice: ApplicationNoticeItem;
  isPicked: boolean;
  onPress: () => void;
}

function NoticeResultCard({ notice, isPicked, onPress }: NoticeResultCardProps) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: isPicked }}
      onPress={onPress}
      style={[styles.noticeCard, isPicked && styles.pickedCard]}
    >
      {notice.recordedCount > 0 || notice.canceled ? (
        <View style={styles.badges}>
          {notice.recordedCount > 0 ? <NoticeBadge label="기록함" /> : null}
          {notice.canceled ? <NoticeBadge label="공고 취소" /> : null}
        </View>
      ) : null}
      <Text style={styles.noticeTitle}>{notice.title}</Text>
      <Text style={styles.noticeSubtitle}>{getNoticeSubtitle(notice)}</Text>
    </Pressable>
  );
}

function NoticeBadge({ label }: { label: string }) {
  return (
    <View style={styles.badge}>
      <Text style={styles.badgeLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  searchRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing[8],
  },
  searchField: {
    flex: 1,
  },
  searchButton: {
    width: SEARCH_BUTTON_WIDTH,
    paddingBottom: 1,
  },
  input: {
    ...fieldTextStyle,
    flex: 1,
    alignSelf: 'stretch',
  },
  loading: {
    paddingVertical: spacing[24],
  },
  results: {
    gap: spacing[8],
  },
  resultHeading: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  resultCount: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  emptyMessage: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  failedCard: {
    gap: spacing[12],
    padding: spacing[16],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[12],
  },
  failedMessage: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  noticeCard: {
    gap: spacing[4],
    padding: spacing[16],
    borderWidth: 1,
    borderColor: colors.bgSubtle,
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  pickedCard: {
    borderColor: colors.borderChoice,
    backgroundColor: colors.surfaceSelected,
  },
  badges: {
    flexDirection: 'row',
    gap: spacing[4],
  },
  badge: {
    paddingHorizontal: fineSpacing[6],
    paddingVertical: fineSpacing[2],
    borderRadius: radius[6],
    backgroundColor: colors.surface,
  },
  badgeLabel: {
    ...textStyles.caption11Medium,
    color: colors.textSecondary,
  },
  noticeTitle: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  noticeSubtitle: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  manualCard: {
    gap: spacing[4],
    padding: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgInfo,
  },
  manualTitle: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  manualLink: {
    ...textStyles.caption12Medium,
    color: colors.textAccent,
  },
});
