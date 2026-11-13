import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { colors } from '@/theme/colors';
import { LinkLabel } from '@/components/LinkLabel';
import { spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { ApplicationHouse } from '../types';

interface HouseViewLinkProps {
  noticeId: string;
  house: ApplicationHouse;
}

/**
 * 「주택 바로보기 ›」(-538 11/09 결정, B2·B3·F6 `house`). 고른 주택의 주택 상세(02)를 연다.
 * 고른 주택 이름 줄은 두지 않는다. 신청 구분은 몰라 주택 상세가 공고 전체 행을 보인다.
 */
export function HouseViewLink({ noticeId, house }: HouseViewLinkProps) {
  return (
    <Pressable
      accessibilityRole="link"
      hitSlop={spacing[8]}
      onPress={() =>
        router.push({
          pathname: '/announcements/[id]/houses/[unitId]',
          params: { id: noticeId, unitId: house.recruitUnitId },
        })
      }
      style={styles.container}
    >
      <LinkLabel label="주택 바로보기" style={styles.label} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'flex-start',
  },
  label: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
});
