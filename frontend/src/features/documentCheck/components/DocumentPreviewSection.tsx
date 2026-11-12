import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getGroupLabel } from '../checklist';
import { DOCUMENT_STAGE_LABELS } from '../labels';
import type { ApplicationDocument, ApplicationDocumentsResponse } from '../types';

interface DocumentPreviewSectionProps {
  /** B20을 `nextStage`로 부른 응답(`preview: true`) */
  preview: ApplicationDocumentsResponse;
  onDetailPress: (document: ApplicationDocument) => void;
}

/**
 * 다음 단계 서류 미리 보기(10-3, Figma 07 `1642:1480`). 체크하지 않는다.
 * 어차피 준비할 서류라 기본은 펼쳐 두고 접을 수 있게 한다(11/11 결정, Figma 메모의 「접어 둔다」와 다름).
 * 상태가 바뀌어 그 단계가 지금 단계가 되면 B20이 체크 목록으로 내린다.
 */
export function DocumentPreviewSection({ preview, onDetailPress }: DocumentPreviewSectionProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const stageLabel = DOCUMENT_STAGE_LABELS[preview.stage];

  if (preview.totalCount === 0) {
    return null;
  }

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: isExpanded }}
        hitSlop={spacing[8]}
        onPress={() => setIsExpanded((value) => !value)}
        style={styles.head}
      >
        <Text style={styles.title}>{`다음 단계 서류 미리 보기 · ${stageLabel}`}</Text>
        <View style={styles.toggle}>
          <Text style={styles.toggleLabel}>{isExpanded ? '접기' : '펼치기'}</Text>
          <Icon
            name={isExpanded ? 'chevron-up' : 'chevron-down'}
            size={14}
            color={colors.textPrimary}
          />
        </View>
      </Pressable>

      {isExpanded && (
        <>
          {/* 발급 기한이 붙은 서류(예: 계약일 기준 3개월 이내)를 미리 떼지 않도록 함께 알린다 */}
          <Text style={styles.note}>
            {`${stageLabel} 단계가 되면 체크할 수 있어요. 발급 기한이 있는 서류는 그때 떼세요.`}
          </Text>
          {preview.groups.map((group) => (
            <View key={group.acquireType} style={styles.group}>
              <Text style={styles.groupTitle}>{getGroupLabel(group.acquireType)}</Text>
              <View style={styles.list}>
                {group.documents.map((document, index) => (
                  <View
                    key={document.requirementId}
                    style={[styles.row, index > 0 && styles.rowDivider]}
                  >
                    {/* 미리 보기는 체크하지 않는다. 칸만 흐리게 보인다 */}
                    <View
                      accessibilityElementsHidden
                      importantForAccessibility="no-hide-descendants"
                      style={styles.checkbox}
                    />
                    <View style={styles.rowTexts}>
                      <Text
                        accessibilityRole="link"
                        accessibilityHint="서류 상세로 이동"
                        onPress={() => onDetailPress(document)}
                        style={styles.rowName}
                      >
                        {document.name}
                      </Text>
                      {document.reasonText && (
                        <Text style={styles.rowSub}>{document.reasonText}</Text>
                      )}
                    </View>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[8],
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  title: {
    ...textStyles.body14Bold,
    flex: 1,
    color: colors.textPrimary,
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[2],
  },
  toggleLabel: {
    ...textStyles.caption12Bold,
    color: colors.textPrimary,
  },
  note: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  group: {
    gap: spacing[8],
    marginTop: spacing[4],
  },
  groupTitle: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  list: {
    paddingHorizontal: spacing[16],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[16],
    backgroundColor: colors.surface,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[12],
    paddingVertical: fineSpacing[14],
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  // 체크할 수 없는 칸(Figma 미리 보기의 흐린 칸)
  checkbox: {
    width: sizes.checkbox,
    height: sizes.checkbox,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius[6],
    backgroundColor: colors.bgSubtle,
  },
  rowTexts: {
    flex: 1,
    gap: fineSpacing[3],
  },
  // 아직 체크할 단계가 아니라 이름을 낮춘다
  rowName: {
    ...textStyles.body16Bold,
    color: colors.textSecondary,
  },
  rowSub: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});
