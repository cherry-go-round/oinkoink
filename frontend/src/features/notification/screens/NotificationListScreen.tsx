import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { TopBar } from '@/components/TopBar';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { useReceivedNotifications } from '../hooks/useReceivedNotifications';
import {
  NOTIFICATION_LIST_EMPTY_DESCRIPTION,
  NOTIFICATION_LIST_EMPTY_TITLE,
  NOTIFICATION_LIST_TITLE,
} from '../labels';
import { getNotificationPath } from '../push/notificationRoute';
import { formatReceivedTime, type ReceivedNotification } from '../push/receivedNotifications';

// 빈 화면 종 그림 크기(Figma 02 받은 알림 없음).
const EMPTY_IMAGE_SIZE = 64;
// 빈 화면 묶음을 상단바 아래에서 내리는 거리(Figma 02: 그림 위 200).
const EMPTY_TOP = 200;

/**
 * 받은 알림 목록(FUT-01, Figma 10 알림 「FUT-01 알림 목록 · 확정 (11/12)」, -732). 홈 상단 종 아이콘에서 들어온다.
 * 이 기기에서 받은 알림만 최신순으로 보인다. 줄을 누르면 푸시를 눌렀을 때와 같은 화면(할 일 화면·홈)으로 간다.
 */
export function NotificationListScreen() {
  const insets = useSafeAreaInsets();
  const notifications = useReceivedNotifications();
  const now = new Date();

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <TopBar
        title={NOTIFICATION_LIST_TITLE}
        onBackPress={() => router.back()}
        hasDivider={false}
      />
      <FlatList
        data={notifications}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <NotificationRow item={item} now={now} />}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + spacing[16] }]}
        ListEmptyComponent={<EmptyNotifications />}
      />
    </SafeAreaView>
  );
}

function NotificationRow({ item, now }: { item: ReceivedNotification; now: Date }) {
  const path = getNotificationPath(item.data);
  const time = formatReceivedTime(item.receivedAt, now);
  return (
    <Pressable
      accessibilityRole={path ? 'button' : undefined}
      accessibilityLabel={`${item.title}, ${item.body}, ${time}`}
      disabled={!path}
      onPress={() => {
        if (path) {
          router.push(path as Href);
        }
      }}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <View style={styles.titleLine}>
        <Text style={styles.title} numberOfLines={2}>
          {item.title}
        </Text>
        <Text style={styles.time}>{time}</Text>
      </View>
      {item.body ? <Text style={styles.body}>{item.body}</Text> : null}
    </Pressable>
  );
}

function EmptyNotifications() {
  return (
    <View style={styles.empty}>
      <Image
        source={require('@/assets/images/notification/bell.webp')}
        contentFit="contain"
        style={styles.emptyImage}
        accessible={false}
      />
      <Text style={styles.emptyTitle}>{NOTIFICATION_LIST_EMPTY_TITLE}</Text>
      <Text style={styles.emptyDescription}>{NOTIFICATION_LIST_EMPTY_DESCRIPTION}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  list: {
    flexGrow: 1,
    paddingTop: spacing[8],
  },
  // 줄: 아이콘·구분선·카드 없이 위아래 16, 좌우 20(Figma 01 알림 목록).
  row: {
    gap: spacing[4],
    paddingVertical: spacing[16],
    paddingHorizontal: spacing[20],
  },
  rowPressed: {
    backgroundColor: colors.bgSubtle,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  title: {
    ...textStyles.body16Bold,
    flex: 1,
    color: colors.textPrimary,
  },
  time: {
    ...textStyles.caption12Regular,
    color: colors.iconInactive,
  },
  body: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  empty: {
    alignItems: 'center',
    gap: spacing[8],
    paddingTop: EMPTY_TOP,
    paddingHorizontal: spacing[20],
  },
  emptyImage: {
    width: EMPTY_IMAGE_SIZE,
    height: EMPTY_IMAGE_SIZE,
    marginBottom: spacing[4],
  },
  emptyTitle: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  emptyDescription: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
