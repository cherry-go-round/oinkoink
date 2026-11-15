import { useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DeleteConfirmDialog } from '@/components/DeleteConfirmDialog';
import { ErrorState } from '@/components/ErrorState';
import { Icon } from '@/components/Icon';
import { MockScenarioSwitcher } from '@/components/MockScenarioSwitcher';
import { Toast } from '@/components/Toast';
import { useBottomNavigationInset } from '@/hooks/useBottomNavigationInset';
import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';
import { colors } from '@/theme/colors';
import { sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import type { NoticeBar } from '@/features/multipleApplication/cardBar';
import { MultipleApplicationNoticeSheet } from '@/features/multipleApplication/components/MultipleApplicationNoticeSheet';
import { useMultipleApplicationEvidenceSheet } from '@/features/multipleApplication/hooks/useMultipleApplicationEvidenceSheet';
import { useApplicationNoticeBars } from '@/features/multipleApplication/hooks/useMultipleApplicationNotices';
import { NotificationConsentSheet } from '@/features/notification/components/NotificationConsentSheet';
import { useNotificationConsentSheet } from '@/features/notification/hooks/useNotificationConsentSheet';
import { NOTIFICATION_SAVE_FAILED_MESSAGE } from '@/features/notification/labels';
import { houseLikeKeys } from '@/features/houseLike/queryKeys';
import type { SavedHouseItem } from '@/features/houseLike/types';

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
import { useSavedHouseRemoval, useSavedHouses } from '../hooks/useSavedHouses';
import { getDefaultListTab, parseListTab } from '../listTab';
import {
  getMockApplicationScenario,
  mockApplicationScenarios,
  setMockApplicationScenario,
  type MockApplicationScenarioKey,
} from '../mocks';
import { applicationKeys } from '../queryKeys';
import type { ApplicationListTab } from '../types';

/**
 * 신청 관리 탭(Figma 08 세 탭 확정 `2478:2638`, -795). 신청 전(F6 신청할 주택) · 진행 중 · 종료(B2 scope).
 * 홈 내 공고의 「전체 보기」와 하단 탭으로 들어온다. `?tab=`으로 탭을 정해 들어올 수 있고,
 * 정하지 않으면 진행 중 기록이 있으면 진행 중, 없고 신청 전이 있으면 신청 전을 연다.
 */
export function ApplicationListScreen() {
  const insets = useSafeAreaInsets();
  const bottomNavigationInset = useBottomNavigationInset();
  const queryClient = useQueryClient();
  // 과거 신청 상세에서 종료·삭제하면 `?scope=CLOSED`로 돌아와 종료 탭을 보인다.
  const {
    tab: tabParam,
    scope: scopeParam,
    deleted: deletedParam,
  } = useLocalSearchParams<{ tab?: string; scope?: string; deleted?: string }>();
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const hideToast = useCallback(() => setToastMessage(null), []);
  const [chosenTab, setChosenTab] = useState<ApplicationListTab | null>(() =>
    parseListTab(tabParam, scopeParam),
  );
  const [celebratedTitle, setCelebratedTitle] = useState<string | null>(null);
  const [removingItem, setRemovingItem] = useState<SavedHouseItem | null>(null);
  const [sheetBar, setSheetBar] = useState<NoticeBar | null>(null);
  // 신청 기록을 처음 등록하고 돌아오면 알림 동의 시트를 한 번 띄운다(FUT-01).
  const consentSheet = useNotificationConsentSheet(() =>
    setToastMessage(NOTIFICATION_SAVE_FAILED_MESSAGE),
  );
  const [scenario, setScenario] = useState<MockApplicationScenarioKey>(getMockApplicationScenario);
  // 진행 중과 신청 전은 처음 열 탭을 고르는 데도 쓰여 늘 받는다. 종료는 그 탭에서만 받는다.
  const activeQuery = useHousingApplications('ACTIVE');
  const savedQuery = useSavedHouses();
  const closedQuery = useHousingApplications('CLOSED', chosenTab === 'CLOSED');
  // 중복신청 안내(B15). 목록과 따로 불러 실패해도 카드는 그대로다.
  const noticeBars = useApplicationNoticeBars();
  const noticeEvidence = useMultipleApplicationEvidenceSheet();
  const savedHouseRemoval = useSavedHouseRemoval(() =>
    setToastMessage('삭제하지 못했어요. 잠시 후 다시 시도해 주세요.'),
  );
  const { changeStatus, terminate, hasSaveError } = useApplicationStatusEditor({
    onContractCompleted: (applicationId) => {
      const application = activeQuery.data?.find((item) => item.id === applicationId);
      setCelebratedTitle(application?.title ?? '이 공고');
    },
  });

  // 처음 열 탭: 사용자가 고르거나 주소로 받기 전까지는 진행 중·신청 전 건수로 정한다. 신청 전을 못 받으면 0건으로 본다.
  const activeCount = activeQuery.data?.length;
  const beforeCount = savedQuery.isPending ? undefined : (savedQuery.data?.items.length ?? 0);
  let defaultTab: ApplicationListTab | null = null;
  if (activeCount !== undefined && beforeCount !== undefined) {
    defaultTab = getDefaultListTab(activeCount, beforeCount);
  } else if (activeQuery.isError) {
    defaultTab = 'ACTIVE';
  }
  const isDecidingTab = chosenTab === null && defaultTab === null;
  const tab = chosenTab ?? defaultTab ?? 'ACTIVE';

  // 다른 화면에서 받은 탭을 한 번만 쓰고 지운다. 다시 들어와도 사용자가 고른 탭을 유지한다.
  useFocusEffect(
    useCallback(() => {
      const paramTab = parseListTab(tabParam, scopeParam);
      if (paramTab) {
        setChosenTab(paramTab);
        router.setParams({ tab: undefined, scope: undefined });
      }
      // 과거 신청 상세에서 기록을 지우고 돌아왔다(명세 B7: 종료 목록으로 돌아가 토스트).
      if (deletedParam === '1') {
        setToastMessage('앱 기록을 삭제했어요.');
        router.setParams({ deleted: undefined });
      }
    }, [tabParam, scopeParam, deletedParam]),
  );

  // 탭에 다시 들어오면 새로 받는다. 진행 단계 수정은 아직 캐시만 고치므로 다시 받으면 mock 원래 값으로 돌아간다.
  useRefetchOnFocus(applicationKeys.all);
  useRefetchOnFocus(houseLikeKeys.savedList());

  function handleScenarioChange(nextScenario: MockApplicationScenarioKey) {
    setMockApplicationScenario(nextScenario);
    setScenario(nextScenario);
    queryClient.resetQueries({ queryKey: applicationKeys.all });
  }

  function handleRemoveConfirm() {
    if (removingItem) {
      savedHouseRemoval.mutate(removingItem.noticeId);
    }
    setRemovingItem(null);
  }

  let content;
  if (isDecidingTab) {
    content = <Loading />;
  } else if (tab === 'BEFORE') {
    if (savedQuery.isPending) {
      content = <Loading />;
    } else if (savedQuery.isLoadingError) {
      content = <ErrorState error={savedQuery.error} onRetryPress={savedQuery.refetch} />;
    } else if (savedQuery.data.items.length === 0) {
      content = <ApplicationListEmpty key={tab} tab={tab} />;
    } else {
      const { asOf, items } = savedQuery.data;
      content = (
        <View style={styles.list}>
          {items.map((item) => (
            <SavedHouseCard
              key={item.noticeId}
              item={item}
              asOf={asOf}
              onRemovePress={setRemovingItem}
              onOpenError={setToastMessage}
            />
          ))}
        </View>
      );
    }
  } else {
    const listQuery = tab === 'ACTIVE' ? activeQuery : closedQuery;
    if (listQuery.isPending) {
      content = <Loading />;
    } else if (listQuery.isLoadingError) {
      // 받아 둔 목록이 없을 때만 오류 화면이다. 다시 받다 실패하면 받아 둔 목록을 그대로 보인다(-717).
      content = <ErrorState error={listQuery.error} onRetryPress={listQuery.refetch} />;
    } else if (listQuery.data.length === 0) {
      content = <ApplicationListEmpty key={tab} tab={tab} />;
    } else {
      content = (
        <View style={styles.list}>
          {hasSaveError && (
            <Text style={styles.saveError}>저장하지 못했어요. 잠시 후 다시 시도해 주세요.</Text>
          )}
          {listQuery.data.map((application) =>
            tab === 'ACTIVE' ? (
              <ActiveApplicationCard
                key={application.id}
                application={application}
                noticeBar={noticeBars.get(application.id) ?? null}
                onStatusChange={changeStatus}
                onTerminate={terminate}
                onNoticeWarningPress={setSheetBar}
              />
            ) : (
              <ClosedApplicationCard key={application.id} application={application} />
            ),
          )}
        </View>
      );
    }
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
          <Icon name="plus" size={24} />
        </Pressable>
      </View>
      <ApplicationTabs activeTab={tab} onTabChange={setChosenTab} />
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
      {sheetBar !== null && (
        <MultipleApplicationNoticeSheet
          bar={sheetBar}
          status={activeQuery.data?.find((item) => item.id === sheetBar.applicationId)?.status}
          onSourcePress={(bar) => {
            setSheetBar(null);
            void noticeEvidence.openDocumentFor(bar.notice);
          }}
          onClose={() => setSheetBar(null)}
        />
      )}
      {removingItem !== null && (
        <DeleteConfirmDialog
          title="신청 전 목록에서 삭제할까요?"
          onConfirm={handleRemoveConfirm}
          onCancel={() => setRemovingItem(null)}
        />
      )}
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
            setChosenTab('CLOSED');
          }}
        />
      )}
    </View>
  );
}

function Loading() {
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={colors.textAccent} />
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
});
