import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { SheetModal } from '@/components/SheetModal';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { NOTIFICATION_TOPIC_LABELS, NOTIFICATION_TOPICS } from '../labels';
import { requestNotificationPermission } from '../permission/notificationPermission';
import type { NotificationChoices } from '../types';
import { NotificationToggleRow } from './NotificationToggleRow';

// Figma 시트 아래 여백(28px). 손잡이 색(colors.sheetHandleStatic)과 함께 components/BottomSheet와 같다.
const SHEET_BOTTOM_PADDING = 28;

interface NotificationConsentSheetProps {
  /** 「알림 받기」를 누르고 기기 권한까지 허용했을 때 */
  onAccept: (choices: NotificationChoices) => void;
  /** 시트가 다 닫힌 뒤. 「나중에」·닫기·거절은 아무것도 저장하지 않는다. */
  onClose: () => void;
}

/** 알림 동의 시트(Figma 01). 신청 기록을 처음 등록한 직후 한 번 뜬다. 두 항목은 켜진 채로 보인다. */
export function NotificationConsentSheet({ onAccept, onClose }: NotificationConsentSheetProps) {
  const insets = useSafeAreaInsets();
  const [choices, setChoices] = useState<NotificationChoices>({
    applicationSchedule: true,
    documentDeadline: true,
  });
  const [isRequesting, setIsRequesting] = useState(false);

  async function handleAcceptPress(close: () => void) {
    if (isRequesting) {
      return;
    }
    // 둘 다 끄고 누르면 권한은 묻지 않고 「모두 끔」을 고른 것으로 저장한다.
    if (!choices.applicationSchedule && !choices.documentDeadline) {
      onAccept(choices);
      close();
      return;
    }
    setIsRequesting(true);
    try {
      if ((await requestNotificationPermission()) === 'granted') {
        onAccept(choices);
      }
    } catch {
      // 권한 창을 띄우지 못하면 거절과 같이 아무것도 저장하지 않는다.
    }
    close();
  }

  return (
    <SheetModal
      onClose={onClose}
      backdropLabel="알림 안내 닫기"
      sheetStyle={[styles.sheet, { paddingBottom: SHEET_BOTTOM_PADDING + insets.bottom }]}
    >
      {(close) => (
        <>
          <View style={styles.handle} />
          <View style={styles.heading}>
            <Text style={styles.eyebrow}>신청 기록을 등록했어요</Text>
            <Text style={styles.title}>일정 알림을 받아 볼까요?</Text>
            <Text style={styles.description} lineBreakStrategyIOS="hangul-word">
              신청한 공고의 일정이 다가오면 알려 드려요. 받을 알림은 내 정보 › 알림 설정에서 언제든
              바꿀 수 있어요.
            </Text>
          </View>
          <View style={styles.choices}>
            {NOTIFICATION_TOPICS.map((topic) => (
              <NotificationToggleRow
                key={topic}
                title={NOTIFICATION_TOPIC_LABELS[topic].title}
                description={NOTIFICATION_TOPIC_LABELS[topic].sheetDescription}
                isOn={choices[topic]}
                onToggle={(isOn) => setChoices((current) => ({ ...current, [topic]: isOn }))}
              />
            ))}
          </View>
          <View style={styles.actions}>
            <Button
              label="알림 받기"
              size="medium"
              isDisabled={isRequesting}
              onPress={() => {
                void handleAcceptPress(close);
              }}
            />
            <Pressable
              accessibilityRole="button"
              onPress={close}
              disabled={isRequesting}
              style={styles.laterButton}
            >
              <Text style={styles.laterLabel}>나중에</Text>
            </Pressable>
          </View>
        </>
      )}
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '85%',
    gap: spacing[16],
    paddingTop: spacing[12],
    paddingHorizontal: spacing[20],
    borderTopLeftRadius: radius[20],
    borderTopRightRadius: radius[20],
    backgroundColor: colors.surface,
  },
  handle: {
    alignSelf: 'center',
    width: sizes.sheetHandleWidth,
    height: sizes.sheetHandleHeight,
    borderRadius: radius[2],
    backgroundColor: colors.sheetHandleStatic,
  },
  heading: {
    gap: spacing[8],
  },
  eyebrow: {
    ...textStyles.body14Medium,
    color: colors.textSecondary,
  },
  title: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  choices: {
    paddingHorizontal: spacing[16],
    paddingVertical: fineSpacing[2],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  actions: {
    gap: spacing[4],
  },
  laterButton: {
    alignItems: 'center',
    justifyContent: 'center',
    height: sizes.buttonMedium,
  },
  laterLabel: {
    ...textStyles.body16Medium,
    color: colors.textSecondary,
  },
});
