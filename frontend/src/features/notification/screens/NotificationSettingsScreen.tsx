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
  NOTIFICATION_SCOPE_NOTE,
  NOTIFICATION_TOPIC_LABELS,
  NOTIFICATION_TOPICS,
} from '../labels';
import { openNotificationSettings, requestNotificationPermission } from '../notificationPermission';
import type { NotificationTopic } from '../types';

/**
 * 알림 설정(Figma 03·04·03-1·03-2). 내 정보 탭 MY 카드 「알림 설정」에서 들어온다.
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
      <TopBar title="알림 설정" onBackPress={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content}>
        {isDeviceOff && (
          <View style={styles.deviceOff}>
            <Text style={styles.deviceOffTitle}>기기 알림이 꺼져 있어요</Text>
            <Text style={styles.deviceOffBody} lineBreakStrategyIOS="hangul-word">
              휴대폰 설정에서 어디살까 알림을 켜야 아래 알림을 받을 수 있어요.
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
          <View style={styles.card}>
            <Text style={[styles.cardLabel, isDeviceOff && styles.dimmed]}>받을 알림</Text>
            {NOTIFICATION_TOPICS.map((topic, index) => (
              <View key={topic} style={index > 0 && styles.divided}>
                <NotificationToggleRow
                  title={NOTIFICATION_TOPIC_LABELS[topic].title}
                  description={NOTIFICATION_TOPIC_LABELS[topic].settingsDescription}
                  isOn={preferences[topic]}
                  isDisabled={isDeviceOff}
                  onToggle={(isOn) => {
                    void handleToggle(topic, isOn);
                  }}
                />
              </View>
            ))}
          </View>
        ) : preferencesQuery.error ? (
          <ErrorState error={preferencesQuery.error} onRetryPress={preferencesQuery.refetch} />
        ) : (
          <ActivityIndicator color={colors.textAccent} style={styles.loading} />
        )}
        {preferences && (
          <Text style={styles.note} lineBreakStrategyIOS="hangul-word">
            {NOTIFICATION_SCOPE_NOTE}
          </Text>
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
    backgroundColor: colors.bgSubtle,
  },
  content: {
    gap: spacing[12],
    paddingTop: spacing[16],
    paddingBottom: spacing[32],
    paddingHorizontal: spacing[16],
  },
  deviceOff: {
    gap: spacing[8],
    padding: spacing[20],
    borderRadius: radius[16],
    backgroundColor: colors.bgInfo,
  },
  deviceOffTitle: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  deviceOffBody: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  deviceOffAction: {
    alignSelf: 'flex-start',
    marginTop: spacing[4],
  },
  card: {
    paddingTop: spacing[16],
    paddingBottom: spacing[4],
    paddingHorizontal: spacing[20],
    borderRadius: radius[16],
    backgroundColor: colors.surface,
  },
  cardLabel: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
    marginBottom: fineSpacing[2],
  },
  // 토글 줄과 같은 흐림(NotificationToggleRow)
  dimmed: {
    opacity: 0.4,
  },
  divided: {
    borderTopWidth: 1,
    borderColor: colors.divider,
  },
  loading: {
    paddingVertical: spacing[32],
  },
  note: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
    paddingHorizontal: spacing[4],
  },
});
