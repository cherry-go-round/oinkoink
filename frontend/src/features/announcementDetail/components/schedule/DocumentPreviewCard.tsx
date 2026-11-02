import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { NoticeDocumentPreview } from '../../types';

interface DocumentPreviewCardProps {
  preview: NoticeDocumentPreview;
}

/**
 * 신청 전 서류 잠김 카드(Figma `385:334`·`413:444`). 서류제출 대상자로 선정되기 전이라 제출할 서류 대신
 * 예상 서류 목록만 보여 준다. 선정 후 체크리스트는 신청 기록이 필요해 S15P31A303-210·211에서 다룬다.
 */
export function DocumentPreviewCard({ preview }: DocumentPreviewCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Image source={require('@/assets/icons/lock.svg')} style={styles.lockIcon} />
        <Text style={styles.title}>서류제출 대상자로 선정되면 준비할 수 있어요</Text>
      </View>
      <Text style={styles.description}>
        지금은 제출하지 않아도 돼요. 선정되면 내 신청 유형에 맞는 서류를 알려드려요.
      </Text>
      {preview.expectedDocuments.length > 0 ? (
        <View style={styles.preview}>
          <Text style={styles.previewTitle}>
            {`예상 서류 ${preview.expectedDocuments.length}가지`}
          </Text>
          {preview.expectedDocuments.map((name) => (
            <Text key={name} style={styles.previewItem}>{`· ${name}`}</Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing[8],
    padding: spacing[16],
    borderRadius: radius[14],
    backgroundColor: colors.bgSubtle,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[6],
  },
  lockIcon: {
    width: sizes.lockIcon,
    height: sizes.lockIcon,
  },
  title: {
    ...textStyles.body14Bold,
    flexShrink: 1,
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  preview: {
    gap: fineSpacing[2],
    marginTop: spacing[4],
    padding: spacing[12],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[10],
    backgroundColor: colors.surface,
  },
  previewTitle: {
    ...textStyles.caption12Medium,
    marginBottom: spacing[4],
    color: colors.textSecondary,
  },
  previewItem: {
    ...textStyles.body14Regular,
    color: colors.textPrimary,
  },
});
