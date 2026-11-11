import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Badge } from '@/components/Badge';
import { ErrorState } from '@/components/ErrorState';
import { LinkLabel } from '@/components/LinkLabel';
import { getTodayDateKey } from '@/features/onboarding/dates';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { useMyProfile } from '../hooks/useMyProfile';
import { filterSearchEntries, listSearchEntries, type ProfileSearchEntry } from '../profileSearch';

// 검색창 높이(Figma 검색 결과 시안 40px)
const SEARCH_FIELD_HEIGHT = 40;

/** 내 정보 검색. 칸 이름·영역·묶음·별칭으로 앱 안에서 찾고, 누르면 그 영역 수정 화면의 그 칸으로 간다. */
export function ProfileSearchScreen() {
  const profileRequest = useMyProfile();
  const [today] = useState(() => getTodayDateKey());
  const [query, setQuery] = useState('');
  const entries = profileRequest.data ? listSearchEntries(profileRequest.data, today) : [];
  const results = filterSearchEntries(entries, query);
  const trimmedQuery = query.trim();

  function handleBackPress() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/my-info' as Href);
    }
  }

  function handleResultPress(entry: ProfileSearchEntry) {
    router.push(`/my-info/edit/${entry.step}?focus=${encodeURIComponent(entry.row.id)}` as Href);
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.bar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="뒤로 가기"
          onPress={handleBackPress}
          style={styles.backButton}
        >
          <Image source={require('@/assets/icons/back.svg')} style={styles.backIcon} />
        </Pressable>
        <View style={styles.field}>
          <TextInput
            autoFocus
            value={query}
            onChangeText={setQuery}
            placeholder="찾을 정보를 입력해 주세요 (예: 소득, 보훈)"
            placeholderTextColor={colors.iconInactive}
            returnKeyType="search"
            accessibilityLabel="내 정보 검색어"
            style={styles.input}
          />
          {query.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="검색어 지우기"
              hitSlop={spacing[8]}
              onPress={() => setQuery('')}
            >
              <Image source={require('@/assets/icons/search-clear.svg')} style={styles.clearIcon} />
            </Pressable>
          ) : null}
        </View>
      </View>
      {profileRequest.error ? (
        <ErrorState error={profileRequest.error} onRetryPress={profileRequest.refetch} />
      ) : !profileRequest.data ? (
        // 받기 전에 찾으면 「맞는 정보가 없어요」로 잘못 보이므로 기다린다.
        <View style={styles.loading}>
          <ActivityIndicator color={colors.textAccent} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {trimmedQuery === '' ? (
            <Text style={styles.message}>칸 이름이나 영역으로 찾을 수 있어요.</Text>
          ) : results.length === 0 ? (
            <Text style={styles.message}>{`‘${trimmedQuery}’에 맞는 정보가 없어요.`}</Text>
          ) : (
            <>
              <Text
                style={styles.count}
              >{`‘${trimmedQuery}’에 맞는 정보 ${results.length}개`}</Text>
              <View style={styles.card}>
                {results.map((entry) => (
                  <Pressable
                    key={entry.row.id}
                    accessibilityRole="button"
                    onPress={() => handleResultPress(entry)}
                    style={styles.row}
                  >
                    <View style={styles.rowText}>
                      <Text style={styles.rowLabel}>{entry.row.label}</Text>
                      <Text style={styles.rowPath}>{entry.path}</Text>
                    </View>
                    <ResultValue entry={entry} />
                  </Pressable>
                ))}
              </View>
            </>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function ResultValue({ entry }: { entry: ProfileSearchEntry }) {
  switch (entry.row.status) {
    case 'unknown':
      return <Badge label="모름" tone="neutral" />;
    case 'notAnswered':
      return <Badge label="미입력" tone="info" />;
    case 'empty':
      return <LinkLabel label="입력하기" style={styles.inputLabel} />;
    default:
      return <Text style={styles.rowValue}>{entry.row.value}</Text>;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
    height: sizes.topAppBarHeight,
    paddingLeft: spacing[12],
    paddingRight: spacing[20],
  },
  backButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.iconButton,
    height: sizes.iconButton,
    borderRadius: radius.full,
  },
  backIcon: {
    width: sizes.iconLarge,
    height: sizes.iconLarge,
  },
  field: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
    height: SEARCH_FIELD_HEIGHT,
    paddingHorizontal: spacing[12],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  input: {
    ...textStyles.body14Regular,
    flex: 1,
    color: colors.textPrimary,
  },
  clearIcon: {
    width: sizes.iconMedium,
    height: sizes.iconMedium,
  },
  content: {
    gap: spacing[12],
    paddingTop: spacing[12],
    paddingBottom: spacing[32],
    paddingHorizontal: spacing[20],
  },
  message: {
    ...textStyles.body14Regular,
    paddingTop: spacing[24],
    color: colors.textSecondary,
    textAlign: 'center',
  },
  count: {
    ...textStyles.body14Bold,
    color: colors.textSecondary,
  },
  card: {
    paddingVertical: fineSpacing[6],
    paddingHorizontal: spacing[16],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[16],
    backgroundColor: colors.surface,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
    paddingVertical: fineSpacing[10],
  },
  rowText: {
    flex: 1,
    gap: fineSpacing[2],
  },
  rowLabel: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  rowPath: {
    ...textStyles.caption12Regular,
    color: colors.iconInactive,
  },
  rowValue: {
    ...textStyles.body14Medium,
    flexShrink: 1,
    color: colors.textPrimary,
    textAlign: 'right',
  },
  inputLabel: {
    ...textStyles.body14Bold,
    color: colors.textAccent,
  },
});
