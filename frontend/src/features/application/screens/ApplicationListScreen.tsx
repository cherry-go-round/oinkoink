import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isMockApi } from '@/api/config';
import { ErrorState } from '@/components/ErrorState';
import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';
import { colors } from '@/theme/colors';
import { sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { ActiveApplicationCard } from '../components/ActiveApplicationCard';
import { ApplicationListEmpty } from '../components/ApplicationListEmpty';
import { ApplicationTabs } from '../components/ApplicationTabs';
import { ClosedApplicationCard } from '../components/ClosedApplicationCard';
import { MockScenarioSwitcher } from '../components/MockScenarioSwitcher';
import {
  useApplicationStatusEditor,
  useHousingApplications,
} from '../hooks/useHousingApplications';
import {
  getMockApplicationScenario,
  setMockApplicationScenario,
  type MockApplicationScenarioKey,
} from '../mocks';
import { applicationKeys } from '../queryKeys';
import type { ApplicationScope } from '../types';

/**
 * 신청 관리 탭(07, Figma `982:1590`). 진행 중·종료 탭마다 B2를 따로 부른다.
 * 홈 내 공고의 「전체 보기」와 하단 탭으로 들어온다.
 */
export function ApplicationListScreen() {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [scope, setScope] = useState<ApplicationScope>('ACTIVE');
  const [scenario, setScenario] = useState<MockApplicationScenarioKey>(getMockApplicationScenario);
  const listQuery = useHousingApplications(scope);
  const { changeStatus, terminate } = useApplicationStatusEditor();

  // 탭에 다시 들어오면 새로 받는다. 진행 단계 수정은 아직 캐시만 고치므로 다시 받으면 mock 원래 값으로 돌아간다.
  useRefetchOnFocus(applicationKeys.all);

  function handleScenarioChange(nextScenario: MockApplicationScenarioKey) {
    setMockApplicationScenario(nextScenario);
    setScenario(nextScenario);
    queryClient.resetQueries({ queryKey: applicationKeys.all });
  }

  let content;
  if (listQuery.isPending) {
    content = (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.textAccent} />
      </View>
    );
  } else if (listQuery.isError) {
    content = <ErrorState error={listQuery.error} onRetryPress={listQuery.refetch} />;
  } else if (listQuery.data.length === 0) {
    content = <ApplicationListEmpty key={scope} scope={scope} />;
  } else {
    content = (
      <View style={styles.list}>
        {scope === 'CLOSED' && (
          <Text style={styles.closedDescription}>
            계약을 마쳤거나 더 이상 진행하지 않는 신청이에요.
          </Text>
        )}
        {listQuery.data.map((application) =>
          scope === 'ACTIVE' ? (
            <ActiveApplicationCard
              key={application.id}
              application={application}
              onStatusChange={changeStatus}
              onTerminate={terminate}
            />
          ) : (
            <ClosedApplicationCard key={application.id} application={application} />
          ),
        )}
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.appBar}>
        <Text style={styles.appBarTitle}>신청 관리</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="신청 기록 추가"
          hitSlop={spacing[8]}
          onPress={() => router.push('/applications/new')}
        >
          <Text style={styles.addLabel}>＋ 추가</Text>
        </Pressable>
      </View>
      <ApplicationTabs activeScope={scope} onScopeChange={setScope} />
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {content}
        {isMockApi && (
          <MockScenarioSwitcher activeScenario={scenario} onScenarioChange={handleScenarioChange} />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  appBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: sizes.topAppBarHeight,
    paddingHorizontal: spacing[20],
  },
  appBarTitle: {
    ...textStyles.title18Bold,
    color: colors.textAccent,
  },
  addLabel: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing[20],
    paddingVertical: spacing[16],
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: sizes.emptyStateTopInset,
  },
  list: {
    gap: spacing[12],
  },
  closedDescription: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});
