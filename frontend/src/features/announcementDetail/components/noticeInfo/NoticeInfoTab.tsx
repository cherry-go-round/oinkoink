import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getAgencyInfo, getNoticeFileDescription, getNoticeFileName } from '../../labels';
import type { NoticeFile, NoticeInfo } from '../../types';

/** 첨부 하나를 여는 데 필요한 값. 원본 파일 줄도 같은 모양으로 넘긴다. */
export type NoticeFileTarget = Pick<NoticeFile, 'fileId' | 'openAction' | 'sourceUrl'>;

interface NoticeInfoTabProps {
  info: NoticeInfo;
  /** 첨부를 연다. 열기 방식(`openAction`)에 따라 원문 뷰어·내려받기·기관 원문으로 연다 */
  onFileOpen: (file: NoticeFileTarget) => void;
  /** 외부 브라우저로 연다(기관 페이지) */
  onLinkOpen: (url: string) => void;
}

interface LinkRow {
  key: string;
  title: string;
  description: string | null;
  /** 원본 파일 같은 보조 줄이면 들여 쓴다 */
  isSubRow?: boolean;
  /** 누를 수 없으면 null */
  onPress: (() => void) | null;
}

/**
 * 공고 정보 탭(Figma `385:354`): 공고 정보 카드(A14·A10)와 원문·첨부파일 목록(A10).
 * 모집지역·문의처·유의사항은 API에 칸이 없어 두지 않는다(-347). 이전 버전 공고문은 정정 이력(-246)에서 다룬다.
 */
export function NoticeInfoTab({ info, onFileOpen, onLinkOpen }: NoticeInfoTabProps) {
  const { summary, files } = info;
  const agencyInfo = getAgencyInfo(summary.agency);
  const infoRows: { label: string; value: string }[] = [
    { label: '공급기관', value: `${summary.agency} ${agencyInfo.fullName}` },
    { label: '공급유형', value: summary.supplyTypeName ?? '확인 중' },
    {
      label: '공고일',
      value: files.noticeDate ? files.noticeDate.replaceAll('-', '.') : '공고일 미확인',
    },
    {
      label: '전체 모집호수',
      value:
        summary.totalUnits !== null ? `${summary.totalUnits.toLocaleString()}호` : '공고 미기재',
    },
  ];

  const { applyUrl } = summary;
  const fileRows: LinkRow[] = files.files.flatMap((file) => {
    const rows: LinkRow[] = [
      {
        key: file.fileId,
        title: getNoticeFileName(file),
        description: getNoticeFileDescription(file, files.noticeDate),
        onPress: () => onFileOpen(file),
      },
    ];
    const { originalFile } = file;
    if (originalFile) {
      rows.push({
        key: `${file.fileId}-original`,
        title: `원본(${originalFile.format}) 받기`,
        description: null,
        isSubRow: true,
        onPress: () => onFileOpen(originalFile),
      });
    }
    return rows;
  });
  const linkRows: LinkRow[] = [
    {
      key: 'homepage',
      title: '공급기관 홈페이지',
      description: `${summary.agency} ${agencyInfo.fullName}`,
      onPress: () => onLinkOpen(agencyInfo.homepageUrl),
    },
    {
      key: 'apply',
      title: '공식 신청 페이지',
      description: null,
      onPress: applyUrl ? () => onLinkOpen(applyUrl) : null,
    },
    ...fileRows,
    {
      key: 'corrections',
      title: '정정 내역',
      description: summary.corrected ? '정정 있음' : '정정 없음',
      // TODO(S15P31A303-214): 정정 요약(09-1)이 생기면 연다.
      onPress: null,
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
                index > 0 && !row.isSubRow && styles.linkRowDivider,
                row.isSubRow && styles.linkSubRow,
                pressed && styles.linkRowPressed,
              ]}
            >
              <View style={styles.linkText}>
                <Text
                  style={[
                    row.isSubRow ? styles.linkSubTitle : styles.linkTitle,
                    !row.onPress && styles.linkTitleDisabled,
                  ]}
                >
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
  linkSubRow: {
    paddingTop: 0,
    paddingLeft: spacing[24],
  },
  linkSubTitle: {
    ...textStyles.caption12Medium,
    color: colors.textAccent,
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
