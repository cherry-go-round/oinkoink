import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { colors } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { NoticeFileTarget } from '../../labels';

export interface FileFormatOption {
  /** 버튼 글자. 예: 'PDF', 'HWPX' */
  label: string;
  target: NoticeFileTarget;
}

interface FileFormatDialogProps {
  /** 받을 문서 이름. 제목은 「{이름} 받기」 */
  title: string;
  options: readonly FileFormatOption[];
  onSelect: (target: NoticeFileTarget) => void;
  onClose: () => void;
}

/**
 * 받을 형식을 고르는 창(Figma 05-4 확정 `2268:2754`, -758). 형식이 둘인 첨부(공고문 PDF + 원본 HWP·HWPX)를 누르면 뜬다.
 * 모양은 확인 창(`DeleteConfirmDialog`, 로그아웃 확인)과 같고, 두 형식이 대등해 버튼을 둘 다 연한 색으로 둔다.
 * 바깥이나 뒤로 가기를 누르면 닫힌다.
 */
export function FileFormatDialog({ title, options, onSelect, onClose }: FileFormatDialogProps) {
  return (
    <Modal transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable accessibilityLabel="닫기" style={styles.overlay} onPress={onClose} />
      <View style={styles.centered} pointerEvents="box-none">
        <View style={styles.dialog}>
          <Text accessibilityRole="header" style={styles.title}>{`${title} 받기`}</Text>
          <View style={styles.buttons}>
            {options.map((option) => (
              <Pressable
                key={option.target.fileId}
                accessibilityRole="button"
                accessibilityLabel={`${title} ${option.label} 받기`}
                onPress={() => onSelect(option.target)}
                style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
              >
                <Icon name="download" size={18} color={colors.textSecondary} />
                <Text style={styles.buttonLabel}>{option.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.overlay,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing[32],
  },
  dialog: {
    alignSelf: 'stretch',
    gap: spacing[12],
    padding: spacing[24],
    borderRadius: radius[20],
    backgroundColor: colors.surface,
  },
  title: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  buttons: {
    flexDirection: 'row',
    gap: spacing[8],
    marginTop: spacing[4],
  },
  // 확인 창의 연한 버튼(`Button` light·medium)과 같은 높이·모서리·글자에 내려받기 아이콘을 더한다.
  button: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[4],
    height: sizes.buttonSheet,
    borderRadius: radius[16],
    backgroundColor: colors.bgSubtle,
  },
  buttonPressed: {
    opacity: 0.6,
  },
  buttonLabel: {
    ...textStyles.button16Bold,
    color: colors.textAccent,
  },
});
