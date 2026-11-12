import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { ErrorState } from '@/components/ErrorState';
import { Toast } from '@/components/Toast';
import { TopBar } from '@/components/TopBar';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { NotificationToggleRow } from '../components/NotificationToggleRow';
import {
  useNotificationPreferences,
  useNotificationPreferencesSaver,
} from '../hooks/useNotificationPreferences';
import { useNotificationPermission } from '../hooks/useNotificationPermission';
import { registerPushDeviceQuietly } from '../hooks/usePushRegistration';
import {
  getNotificationToggleMessage,
  NOTIFICATION_FIRST_ON_MESSAGE,
  NOTIFICATION_SAVE_FAILED_MESSAGE,
  NOTIFICATION_TOPIC_LABELS,
  NOTIFICATION_TOPICS,
} from '../labels';
import {
  openNotificationSettings,
  requestNotificationPermission,
} from '../permission/notificationPermission';
import type { NotificationTopic } from '../types';

/**
 * 알림 설정(Figma 09 내 정보 확정 `2149:372`, -733). 내 정보 탭 MY 판 「알림 설정」에서 들어온다.
 * 메뉴에서 열리는 끝 화면이라 흰 바탕에 판 없이 두 줄만 둔다.
 * 토글을 바꿀 때마다 두 항목을 함께 저장한다. 기기 알림이 꺼져 있으면 위에 안내를 두고 토글을 흐리게 한다.
 */
export function NotificationSettingsScreen() {
  const insets = useSafeAreaInsets();
  const preferencesQuery = useNotificationPreferences();
  const saver = useNotificationPreferencesSaver();
  const { permission, setPermission } = useNotificationPermission();
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const hideToast = useCallback(() => setToastMessage(null), []);

  const preferences = preferencesQuery.data;
  const isDeviceOff = permission === 'denied';

  async function handleToggle(topic: NotificationTopic, isOn: boolean) {
    if (!preferences) {
      return;
    }
    // 아직 묻지 않았으면 켤 때 함께 묻는다(Figma 03 메모). 거절하면 저장하지 않고 위 안내가 나타난다.
    let isFirstGranted = false;
    if (isOn && permission !== 'granted') {
      const requested = await requestNotificationPermission().catch(() => 'undetermined' as const);
      setPermission(requested);
      if (requested !== 'granted') {
        return;
      }
      isFirstGranted = true;
      registerPushDeviceQuietly();
    }
    saver.mutate(
      {
        applicationSchedule: preferences.applicationSchedule,
        documentDeadline: preferences.documentDeadline,
        [topic]: isOn,
      },
      {
        onSuccess: () =>
          setToastMessage(
            isFirstGranted
              ? NOTIFICATION_FIRST_ON_MESSAGE
              : getNotificationToggleMessage(topic, isOn),
          ),
        onError: () => setToastMessage(NOTIFICATION_SAVE_FAILED_MESSAGE),
      },
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <TopBar variant="page" title="알림 설정" onBackPress={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content}>
        {isDeviceOff && (
          <View style={styles.deviceOff}>
            <Text style={styles.deviceOffTitle}>기기 알림이 꺼져 있어요</Text>
            <Text style={styles.deviceOffBody} lineBreakStrategyIOS="hangul-word">
              푸시를 받으려면 기기 알림 허용이 필요해요.
            </Text>
            <View style={styles.deviceOffAction}>
              <Button
                label="설정 열기"
                size="small"
                onPress={() => {
                  void openNotificationSettings();
                }}
              />
            </View>
          </View>
        )}
        {preferences ? (
          <View style={styles.list}>
            {NOTIFICATION_TOPICS.map((topic) => (
              <NotificationToggleRow
                key={topic}
                title={NOTIFICATION_TOPIC_LABELS[topic].title}
                description={NOTIFICATION_TOPIC_LABELS[topic].settingsDescription}
                isOn={preferences[topic]}
                isDisabled={isDeviceOff}
                onToggle={(isOn) => {
                  void handleToggle(topic, isOn);
                }}
              />
            ))}
          </View>
        ) : preferencesQuery.error ? (
          <ErrorState error={preferencesQuery.error} onRetryPress={preferencesQuery.refetch} />
        ) : (
          <ActivityIndicator color={colors.textAccent} style={styles.loading} />
        )}
      </ScrollView>
      {toastMessage !== null && (
        <Toast
          message={toastMessage}
          bottomOffset={spacing[16] + insets.bottom}
          onHide={hideToast}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  content: {
    gap: spacing[12],
    paddingTop: spacing[8],
    paddingBottom: spacing[32],
    paddingHorizontal: spacing[20],
  },
  deviceOff: {
    gap: spacing[8],
    padding: spacing[16],
    borderRadius: radius[20],
    backgroundColor: colors.bgInfo,
  },
  deviceOffTitle: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  deviceOffBody: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  deviceOffAction: {
    alignSelf: 'flex-start',
    marginTop: spacing[4],
  },
  // Figma 판 · 알림: 판 없이 위아래 6만 띄운다.
  list: {
    paddingVertical: fineSpacing[6],
  },
  loading: {
    paddingVertical: spacing[32],
  },
});
