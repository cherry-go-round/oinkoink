import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { useHouseLikes } from '../hooks/useHouseLikes';
import { getLikeEntryCopy, getLikeNextStepMessage } from '../likeEntry';

interface HouseLikeEntryProps {
  noticeId: string;
  /** 공고 상세에서 고른 신청 구분. 모르면 null */
  trackId: string | null;
  /** 1개·2개 이상일 때 누르면 띄울 안내. 화면이 토스트로 띄운다 */
  onMessage: (message: string) => void;
}

/**
 * 01-1 주택 탭 머리 아래 월드컵 입구 한 줄(Figma 09 `1776:185`). 문구는 F1 찜 개수로 바뀐다.
 * 0개면 누르지 않는다. 찜 목록을 받지 못했으면 줄을 숨긴다.
 */
export function HouseLikeEntry({ noticeId, trackId, onMessage }: HouseLikeEntryProps) {
  const { data } = useHouseLikes(noticeId, trackId);
  if (!data) {
    return null;
  }
  const { likeCount } = data;
  const copy = getLikeEntryCopy(likeCount);

  const content = (
    <>
      <View style={styles.badge}>
        <Image
          source={
            likeCount > 0
              ? require('@/assets/icons/heart-filled.svg')
              : require('@/assets/icons/heart.svg')
          }
          style={styles.heart}
        />
      </View>
      <Text style={[styles.text, copy.isPressable && styles.pressableText]}>{copy.text}</Text>
      {copy.isPressable ? <Text style={styles.chevron}>›</Text> : null}
    </>
  );

  if (!copy.isPressable) {
    return <View style={styles.container}>{content}</View>;
  }
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => onMessage(getLikeNextStepMessage(likeCount))}
      style={({ pressed }) => [
        styles.container,
        styles.pressableContainer,
        pressed && styles.pressed,
      ]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    paddingVertical: spacing[12],
    paddingHorizontal: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  pressableContainer: {
    backgroundColor: colors.bgInfo,
  },
  pressed: {
    backgroundColor: colors.surfaceSelected,
    opacity: 0.8,
  },
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.likeBadge,
    height: sizes.likeBadge,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  heart: {
    width: sizes.iconMedium,
    height: sizes.iconMedium,
  },
  text: {
    ...textStyles.body14Bold,
    flex: 1,
    color: colors.textPrimary,
  },
  pressableText: {
    color: colors.textAccent,
  },
  chevron: {
    ...textStyles.body16Bold,
    color: colors.textAccent,
  },
});
