import { StyleSheet, Switch, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

// 기기 알림이 꺼져 있을 때 흐리게(Figma 04)
const DISABLED_OPACITY = 0.4;
// react-native-web은 켜진 손잡이를 thumbColor가 아니라 activeThumbColor(기본 청록)로 칠한다. RN 타입에 없어 따로 넘긴다.
const WEB_SWITCH_PROPS = { activeThumbColor: colors.surface } as object;

interface NotificationToggleRowProps {
  title: string;
  description: string;
  isOn: boolean;
  isDisabled?: boolean;
  onToggle: (isOn: boolean) => void;
}

/** 알림 항목 한 줄. 제목·시각 설명 + 켜기·끄기. 동의 시트와 알림 설정 화면이 같이 쓴다. */
export function NotificationToggleRow({
  title,
  description,
  isOn,
  isDisabled = false,
  onToggle,
}: NotificationToggleRowProps) {
  return (
    <View style={[styles.row, isDisabled && styles.disabled]}>
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.description} lineBreakStrategyIOS="hangul-word">
          {description}
        </Text>
      </View>
      <Switch
        {...WEB_SWITCH_PROPS}
        accessibilityLabel={`${title} 알림`}
        value={isOn}
        disabled={isDisabled}
        onValueChange={onToggle}
        trackColor={{ false: colors.border, true: colors.textAccent }}
        thumbColor={colors.surface}
        ios_backgroundColor={colors.border}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    paddingVertical: fineSpacing[14],
  },
  disabled: {
    opacity: DISABLED_OPACITY,
  },
  text: {
    flex: 1,
    gap: fineSpacing[2],
  },
  title: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});
