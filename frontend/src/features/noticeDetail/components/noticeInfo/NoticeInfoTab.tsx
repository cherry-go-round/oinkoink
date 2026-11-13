import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { colors } from '@/theme/colors';
import { fineSpacing, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  getAgencyInfo,
  getNoticeFileSections,
  type NoticeFileRowCopy,
  type NoticeFileTarget,
} from '../../labels';
import type { NoticeFileFormat, NoticeInfo } from '../../types';
import { FileFormatDialog, type FileFormatOption } from './FileFormatDialog';

interface NoticeInfoTabProps {
  info: NoticeInfo;
  /** 첨부를 받는다. 뷰어로 여는 PDF도 파일 그대로 받는다. 기관 원문뿐이면 기관 원문을 연다 */
  onFileDownload: (file: NoticeFileTarget) => void;
  /** 외부 브라우저로 연다(기관 페이지) */
  onLinkOpen: (url: string) => void;
}

/** 줄 오른쪽 표시. 다른 화면·사이트로 가면 ›, 파일을 받으면 내려받기 */
type RowMark = 'move' | 'download';

interface LinkRowProps {
  title: string;
  description: string | null;
  mark: RowMark;
  onPress: () => void;
}

function LinkRow({ title, description, mark, onPress }: LinkRowProps) {
  return (
    <Pressable
      accessibilityRole={mark === 'download' ? 'button' : 'link'}
      accessibilityLabel={mark === 'download' ? `${title} 받기` : title}
      onPress={onPress}
      style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}
    >
      <View style={styles.linkText}>
        <Text style={styles.linkTitle}>{title}</Text>
        {description ? <Text style={styles.linkDescription}>{description}</Text> : null}
      </View>
      <Icon
        name={mark === 'download' ? 'download' : 'chevron-right'}
        size={16}
        color={colors.textSecondary}
      />
    </Pressable>
  );
}

/** 받기 버튼 글자. 형식 코드를 모르면(`OTHER`) 「원본」 */
function getFormatButtonLabel(format: NoticeFileFormat): string {
  return format === 'OTHER' ? '원본' : format;
}

interface FormatChoice {
  title: string;
  options: FileFormatOption[];
}

/**
 * 공고 정보 탭(Figma 05-4 확정 `2268:2454`, -758): 공고 정보(A14·A10) → 원문·첨부파일 → 제출 양식(A10).
 * 카드·구분선 없이 흰 바탕에 줄만 둔다. 읽고 내는 문서만 보이고 기관이 「기타」로 붙인 첨부는 뺀다(`getNoticeFileSections`).
 * - 파일 줄은 모두 오른쪽 내려받기 아이콘이고 누르면 받는다. 형식이 둘이면(공고문 PDF + 원본 HWP·HWPX)
 *   「공고문 받기」 창(`FileFormatDialog`)에서 고른다. 기관 원문으로만 가는 첨부는 ›.
 * - 앱 안에서 공고문 보기는 화면 아래 「공고 원문 보기」가 맡아 이 탭에는 보기 줄이 없다.
 * - 「기관 공고 페이지」는 기관 게시글 주소(`applyUrl`)라 신청 페이지라 부르지 않는다. 주소가 없으면 줄을 뺀다.
 * 모집지역·문의처·유의사항은 API에 칸이 없어 두지 않는다(-347). 정정 요약은 -214에서 다룬다.
 */
export function NoticeInfoTab({ info, onFileDownload, onLinkOpen }: NoticeInfoTabProps) {
  const [formatChoice, setFormatChoice] = useState<FormatChoice | null>(null);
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
  const { documents, forms } = getNoticeFileSections(files.files);

  function handleDocumentPress({ file, title }: NoticeFileRowCopy) {
    const { originalFile } = file;
    if (originalFile && file.openAction !== 'EXTERNAL_LINK') {
      setFormatChoice({
        title,
        options: [
          { label: getFormatButtonLabel(file.format), target: file },
          { label: getFormatButtonLabel(originalFile.format), target: originalFile },
        ],
      });
      return;
    }
    onFileDownload(file);
  }

  function handleFormatSelect(target: NoticeFileTarget) {
    setFormatChoice(null);
    onFileDownload(target);
  }

  function renderDocument(copy: NoticeFileRowCopy) {
    return (
      <LinkRow
        key={copy.file.fileId}
        title={copy.title}
        description={copy.description}
        mark={copy.file.openAction === 'EXTERNAL_LINK' ? 'move' : 'download'}
        onPress={() => handleDocumentPress(copy)}
      />
    );
  }

  return (
    <View>
      <View style={styles.infoSection}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          공고 정보
        </Text>
        <View style={styles.infoRows}>
          {infoRows.map((row) => (
            <View key={row.label} style={styles.infoRow}>
              <Text style={styles.infoLabel}>{row.label}</Text>
              <Text style={styles.infoValue}>{row.value}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.linkSection}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          원문·첨부파일
        </Text>
        {documents.map(renderDocument)}
        {applyUrl ? (
          <LinkRow
            title="기관 공고 페이지"
            description={null}
            mark="move"
            onPress={() => onLinkOpen(applyUrl)}
          />
        ) : null}
        <LinkRow
          title="공급기관 홈페이지"
          description={`${summary.agency} ${agencyInfo.fullName}`}
          mark="move"
          onPress={() => onLinkOpen(agencyInfo.homepageUrl)}
        />
      </View>

      {forms.length > 0 ? (
        <View style={styles.formSection}>
          <View style={styles.sectionTitleLine}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              제출 양식
            </Text>
            <Text style={styles.sectionCount}>{`${forms.length}개`}</Text>
          </View>
          {forms.map(({ file, title, description, target }) => {
            const mark: RowMark = target.openAction === 'EXTERNAL_LINK' ? 'move' : 'download';
            return (
              <LinkRow
                key={file.fileId}
                title={title}
                description={description}
                mark={mark}
                onPress={() => onFileDownload(target)}
              />
            );
          })}
        </View>
      ) : null}

      {formatChoice ? (
        <FileFormatDialog
          title={formatChoice.title}
          options={formatChoice.options}
          onSelect={handleFormatSelect}
          onClose={() => setFormatChoice(null)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // 묶음 사이 40: 앞 묶음 마지막 줄 아래 여백(링크 줄 14)을 뺀 값을 위쪽에 둔다.
  infoSection: {
    gap: fineSpacing[14],
  },
  linkSection: {
    paddingTop: spacing[40],
  },
  formSection: {
    paddingTop: spacing[40] - fineSpacing[14],
  },
  sectionTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  sectionTitle: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  sectionCount: {
    ...textStyles.body14Medium,
    color: colors.textSecondary,
  },
  infoRows: {
    gap: spacing[12],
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
  // 값은 Components `147/KV Row`와 같은 14 Bold
  infoValue: {
    ...textStyles.body14Bold,
    flexShrink: 1,
    color: colors.textPrimary,
    textAlign: 'right',
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
    paddingVertical: fineSpacing[14],
  },
  linkText: {
    flex: 1,
    gap: fineSpacing[2],
  },
  // 같은 공고 상세의 다른 탭 목록(서류·주택 카드)과 같은 14
  linkTitle: {
    ...textStyles.body14Medium,
    color: colors.textPrimary,
  },
  linkDescription: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  pressed: {
    opacity: 0.6,
  },
});
