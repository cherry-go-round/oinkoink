import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { NoticeAttachment, NoticeInfo } from '../../types';

interface NoticeInfoTabProps {
  info: NoticeInfo;
  /** 앱 원문 화면으로 연다(PDF 계열) */
  onDocumentOpen: (documentId: string) => void;
  /** 외부 브라우저로 연다(기관 페이지·내려받기) */
  onLinkOpen: (url: string) => void;
}

interface LinkRow {
  key: string;
  title: string;
  description: string | null;
  /** 누를 수 없으면 null */
  onPress: (() => void) | null;
}

/** 공고 정보 탭(Figma `385:354`): 공고 정보 카드와 원문·첨부파일 목록. */
export function NoticeInfoTab({ info, onDocumentOpen, onLinkOpen }: NoticeInfoTabProps) {
  const infoRows: { label: string; value: string }[] = [
    { label: '공급기관', value: info.agencyName },
    { label: '공급유형', value: info.supplyTypeName },
    { label: '공고일', value: info.noticeDate },
    { label: '모집지역', value: info.regionSummary },
    {
      label: '전체 모집호수',
      value:
        info.totalHouseCount !== null
          ? `${info.totalHouseCount.toLocaleString()}호`
          : '공고 미기재',
    },
    { label: '문의처', value: info.contactPhone ?? '공고 미기재' },
  ];

  function getAttachmentPress(attachment: NoticeAttachment): (() => void) | null {
    if (attachment.openMode === 'VIEWER' && attachment.documentId) {
      const { documentId } = attachment;
      return () => onDocumentOpen(documentId);
    }
    if (attachment.openMode === 'DOWNLOAD' && attachment.downloadUrl) {
      const { downloadUrl } = attachment;
      return () => onLinkOpen(downloadUrl);
    }
    return null;
  }

  const { agencyHomepageUrl, applyUrl } = info;
  const previousDocumentId = info.previousNoticeDocumentIds[0] ?? null;
  const linkRows: LinkRow[] = [
    {
      key: 'homepage',
      title: '공급기관 홈페이지',
      description: `${info.agencyName} ${info.agencyFullName}`,
      onPress: agencyHomepageUrl ? () => onLinkOpen(agencyHomepageUrl) : null,
    },
    {
      key: 'apply',
      title: '공식 신청 페이지',
      description: null,
      onPress: applyUrl ? () => onLinkOpen(applyUrl) : null,
    },
    ...info.attachments.map((attachment) => ({
      key: attachment.id,
      title: attachment.title,
      description: attachment.description,
      onPress: getAttachmentPress(attachment),
    })),
    {
      key: 'corrections',
      title: '정정 내역',
      description: info.correctionCount > 0 ? `정정 ${info.correctionCount}회` : '정정 없음',
      // TODO(S15P31A303-214): 정정 요약(09-1)이 생기면 연다.
      onPress: null,
    },
    {
      key: 'previous',
      title: '이전 버전 공고문',
      description: previousDocumentId ? null : '이전 버전 없음',
      onPress: previousDocumentId ? () => onDocumentOpen(previousDocumentId) : null,
    },
  ];

  return (
    <View style={styles.container}>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>공고 정보</Text>
        <View style={[styles.card, styles.infoCard]}>
          {infoRows.map((row) => (
            <View key={row.label} style={styles.infoRow}>
              <Text style={styles.infoLabel}>{row.label}</Text>
              <Text style={styles.infoValue}>{row.value}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>원문·첨부파일</Text>
        <View style={styles.card}>
          {linkRows.map((row, index) => (
            <Pressable
              key={row.key}
              accessibilityRole={row.onPress ? 'link' : undefined}
              disabled={!row.onPress}
              onPress={row.onPress ?? undefined}
              style={({ pressed }) => [
                styles.linkRow,
                index > 0 && styles.linkRowDivider,
                pressed && styles.linkRowPressed,
              ]}
            >
              <View style={styles.linkText}>
                <Text style={[styles.linkTitle, !row.onPress && styles.linkTitleDisabled]}>
                  {row.title}
                </Text>
                {row.description ? (
                  <Text style={styles.linkDescription}>{row.description}</Text>
                ) : null}
              </View>
              {row.onPress ? <Text style={styles.chevron}>›</Text> : null}
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[32],
  },
  section: {
    gap: spacing[16],
  },
  sectionTitle: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  card: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[16],
    backgroundColor: colors.surface,
  },
  infoCard: {
    gap: spacing[20],
    paddingHorizontal: spacing[16],
    paddingVertical: spacing[20],
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing[16],
  },
  infoLabel: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  infoValue: {
    ...textStyles.body14Bold,
    flexShrink: 1,
    color: colors.textPrimary,
    textAlign: 'right',
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    paddingHorizontal: spacing[16],
    paddingVertical: spacing[16],
  },
  linkRowDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  linkRowPressed: {
    backgroundColor: colors.bgSubtle,
  },
  linkText: {
    flex: 1,
    gap: fineSpacing[2],
  },
  linkTitle: {
    ...textStyles.body14Medium,
    color: colors.textPrimary,
  },
  linkTitleDisabled: {
    color: colors.textSecondary,
  },
  linkDescription: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  chevron: {
    ...textStyles.body16Regular,
    color: colors.textSecondary,
  },
});
