import { StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing } from '@/theme/spacing';

import { Icon } from './Icon';

interface LinkLabelProps {
  label: string;
  /** 글자 스타일. 화살표는 이 글자색을 따른다 */
  style?: StyleProp<TextStyle>;
  /** forward: 글자 뒤 `›`, back: 글자 앞 `‹` */
  direction?: 'forward' | 'back';
  /** 「닫기」처럼 화살표 없이 보일 때 false */
  hasArrow?: boolean;
}

/**
 * 「공고문에서 확인하기 ›」 같은 글자 링크. 화살표를 글자(›)로 쓰지 않고 Lucide 아이콘(14, 선 2.5)으로 붙인다.
 * 누르는 영역(Pressable)과 접근성 역할은 쓰는 쪽이 정한다.
 */
export function LinkLabel({
  label,
  style,
  direction = 'forward',
  hasArrow = true,
}: LinkLabelProps) {
  const color = (StyleSheet.flatten(style)?.color as string | undefined) ?? colors.textAccent;
  const arrow = hasArrow ? (
    <Icon
      name={direction === 'back' ? 'chevron-left-bold' : 'chevron-right-bold'}
      size={14}
      color={color}
    />
  ) : null;

  return (
    <View style={styles.row}>
      {direction === 'back' && arrow}
      <Text style={[style, styles.label]}>{label}</Text>
      {direction === 'forward' && arrow}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[2],
  },
  label: {
    flexShrink: 1,
  },
});
