import { useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErrorState } from '@/components/ErrorState';
import { MockScenarioSwitcher } from '@/components/MockScenarioSwitcher';
import { Toast } from '@/components/Toast';
import { useBottomNavigationInset } from '@/hooks/useBottomNavigationInset';
import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';
import { colors } from '@/theme/colors';
import { sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import {
  openApplicationDetail,
  useMultipleApplicationEvidenceSheet,
} from '@/features/multipleApplication/hooks/useMultipleApplicationEvidenceSheet';
import { useApplicationNoticeLines } from '@/features/multipleApplication/hooks/useMultipleApplicationNotices';
import { NotificationConsentSheet } from '@/features/notification/components/NotificationConsentSheet';
import { useNotificationConsentSheet } from '@/features/notification/hooks/useNotificationConsentSheet';
import { NOTIFICATION_SAVE_FAILED_MESSAGE } from '@/features/notification/labels';
import { houseLikeKeys } from '@/features/houseLike/queryKeys';

import { ActiveApplicationCard } from '../components/ActiveApplicationCard';
import { ContractCelebrationSheet } from '../components/ContractCelebrationSheet';
import { ApplicationListEmpty } from '../components/ApplicationListEmpty';
import { ApplicationTabs } from '../components/ApplicationTabs';
import { ClosedApplicationCard } from '../components/ClosedApplicationCard';
import { SavedHouseCard } from '../components/SavedHouseCard';
import {
  useApplicationStatusEditor,
  useHousingApplications,
} from '../hooks/useHousingApplications';
import { useSavedHouses } from '../hooks/useSavedHouses';
import {
  getMockApplicationScenario,
  mockApplicationScenarios,
  setMockApplicationScenario,
  type MockApplicationScenarioKey,
} from '../mocks';
import { applicationKeys } from '../queryKeys';
import type { ApplicationScope } from '../types';

/**
 * 신청 관리 탭(07, Figma `982:1590`). 진행 중·종료 탭마다 B2를 따로 부른다.
 * 홈 내 공고의 「전체 보기」와 하단 탭으로 들어온다. 진행 중 탭 맨 위에는 저장한 주택(F6) 「저장됨」 카드를 둔다(-594).
 */
export function ApplicationListScreen() {
  const insets = useSafeAreaInsets();
  const bottomNavigationInset = useBottomNavigationInset();
  const queryClient = useQueryClient();
  // 상세에서 종료로 옮기면 `?scope=CLOSED`로 돌아와 종료 탭을 보인다.
  const { scope: scopeParam, deleted: deletedParam } = useLocalSearchParams<{
    scope?: string;
    deleted?: string;
  }>();
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const hideToast = useCallback(() => setToastMessage(null), []);
  const [scope, setScope] = useState<ApplicationScope>(
    scopeParam === 'CLOSED' ? 'CLOSED' : 'ACTIVE',
  );
  const [celebratedTitle, setCelebratedTitle] = useState<string | null>(null);
  // 신청 기록을 처음 등록하고 돌아오면 알림 동의 시트를 한 번 띄운다(FUT-01).
  const consentSheet = useNotificationConsentSheet(() =>
    setToastMessage(NOTIFICATION_SAVE_FAILED_MESSAGE),
  );
  const [scenario, setScenario] = useState<MockApplicationScenarioKey>(getMockApplicationScenario);
  const listQuery = useHousingApplications(scope);
  // 저장한 주택(F6, -594). 「진행 중」 탭 맨 위에 「저장됨」 카드로 둔다. B2와 같은 공고는 BE가 걸러 겹치지 않는다.
  const savedHouses = useSavedHouses(scope === 'ACTIVE');
  const savedItems = savedHouses?.items ?? [];
  // 중복신청 안내(B15). 목록과 따로 불러 실패해도 카드는 그대로다. 진행 중 탭에서만 쓴다.
  const noticeLines = useApplicationNoticeLines(scope === 'ACTIVE');
  const noticeEvidence = useMultipleApplicationEvidenceSheet();
  const { changeStatus, terminate, hasSaveError } = useApplicationStatusEditor({
    onContractCompleted: (applicationId) => {
      const application = listQuery.data?.find((item) => item.id === applicationId);
      setCelebratedTitle(application?.title ?? '이 공고');
    },
  });

  // 상세에서 돌아올 때 받은 탭을 한 번만 쓰고 지운다. 다시 들어와도 사용자가 고른 탭을 유지한다.
  useFocusEffect(
    useCallback(() => {
      if (scopeParam === 'CLOSED') {
        setScope('CLOSED');
        router.setParams({ scope: undefined });
      }
      // 과거 신청 상세에서 기록을 지우고 돌아왔다(명세 B7: 종료 목록으로 돌아가 토스트).
      if (deletedParam === '1') {
        setToastMessage('앱 기록을 삭제했어요.');
        router.setParams({ deleted: undefined });
      }
    }, [scopeParam, deletedParam]),
  );

  // 탭에 다시 들어오면 새로 받는다. 진행 단계 수정은 아직 캐시만 고치므로 다시 받으면 mock 원래 값으로 돌아간다.
  useRefetchOnFocus(applicationKeys.all);
  useRefetchOnFocus(houseLikeKeys.savedList());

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
  } else if (listQuery.isLoadingError) {
    // 받아 둔 목록이 없을 때만 오류 화면이다. 다시 받다 실패하면 받아 둔 목록을 그대로 보인다(-717).
    content = <ErrorState error={listQuery.error} onRetryPress={listQuery.refetch} />;
  } else if (listQuery.data.length === 0 && savedItems.length === 0) {
    content = <ApplicationListEmpty key={scope} scope={scope} />;
  } else {
    content = (
      <View style={styles.list}>
        {hasSaveError && (
          <Text style={styles.saveError}>저장하지 못했어요. 잠시 후 다시 시도해 주세요.</Text>
        )}
        {scope === 'CLOSED' && (
          <Text style={styles.closedDescription}>
            계약을 마쳤거나 더 이상 진행하지 않는 신청이에요.
          </Text>
        )}
        {savedHouses &&
          savedItems.map((item) => (
            <SavedHouseCard key={`saved-${item.noticeId}`} item={item} asOf={savedHouses.asOf} />
          ))}
        {listQuery.data.map((application) =>
          scope === 'ACTIVE' ? (
            <ActiveApplicationCard
              key={application.id}
              application={application}
              multipleApplicationNotice={noticeLines.get(application.id) ?? null}
              onStatusChange={changeStatus}
              onTerminate={terminate}
              onNoticeEvidencePress={noticeEvidence.openEvidence}
              onNoticeActionPress={openApplicationDetail}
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
      {/* 탭바가 내용 위에 겹쳐 있어 그만큼 아래를 띄운다(-704). */}
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: spacing[16] + bottomNavigationInset },
        ]}
      >
        {content}
        <MockScenarioSwitcher
          title="개발용 · 목 시나리오"
          scenarios={mockApplicationScenarios}
          activeScenario={scenario}
          onScenarioChange={handleScenarioChange}
        />
      </ScrollView>
      {noticeEvidence.sheet}
      {toastMessage !== null && (
        <Toast
          message={toastMessage}
          bottomOffset={spacing[16] + bottomNavigationInset}
          onHide={hideToast}
        />
      )}
      {consentSheet.isOpen && (
        <NotificationConsentSheet
          onAccept={consentSheet.acceptChoices}
          onClose={consentSheet.close}
        />
      )}
      {celebratedTitle !== null && (
        <ContractCelebrationSheet
          noticeTitle={celebratedTitle}
          onConfirm={() => {
            setCelebratedTitle(null);
            setScope('CLOSED');
          }}
        />
      )}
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
  saveError: {
    ...textStyles.caption12Bold,
    color: colors.statusError,
  },
  closedDescription: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});
