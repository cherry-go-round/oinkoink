import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

// Figma 카드 사이 간격(19px). 4/8 그리드 밖 값이다.
const CARD_GAP = 19;
// 선택 체크 표시의 카드 안 위치(Figma 오른쪽 위 9px)
const CHECK_INSET = 9;

interface YesNoCardsProps {
  yesLabel: string;
  noLabel: string;
  value: boolean | null;
  onChange: (value: boolean) => void;
}

/** 예/아니요 Choice Card 두 장(Figma `5:22` + Answer Mascot `217:50`). 누르면 고르기만 한다. */
export function YesNoCards({ yesLabel, noLabel, value, onChange }: YesNoCardsProps) {
  return (
    <View style={styles.container}>
      <ChoiceCard
        label={yesLabel}
        mascot={require('@/assets/images/mascot/pig-yes-o.png')}
        isSelected={value === true}
        onPress={() => onChange(true)}
      />
      <ChoiceCard
        label={noLabel}
        mascot={require('@/assets/images/mascot/pig-no-x.png')}
        isSelected={value === false}
        onPress={() => onChange(false)}
      />
    </View>
  );
}

interface ChoiceCardProps {
  label: string;
  mascot: number;
  isSelected: boolean;
  onPress: () => void;
}

function ChoiceCard({ label, mascot, isSelected, onPress }: ChoiceCardProps) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: isSelected }}
      onPress={onPress}
      style={[styles.card, isSelected && styles.selectedCard]}
    >
      <Image source={mascot} style={styles.mascot} contentFit="contain" />
      <Text style={styles.label}>{label}</Text>
      {isSelected && (
        <Image source={require('@/assets/icons/choice-card-check.svg')} style={styles.check} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: CARD_GAP,
  },
  card: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[8],
    height: sizes.choiceCardHeight,
    paddingHorizontal: fineSpacing[6],
    borderWidth: 1,
    borderColor: colors.bgSubtle,
    borderRadius: radius[16],
    backgroundColor: colors.bgSubtle,
  },
  selectedCard: {
    borderColor: colors.borderChoice,
    backgroundColor: colors.bgInfo,
  },
  mascot: {
    width: sizes.answerMascot,
    height: sizes.answerMascot,
  },
  label: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  check: {
    position: 'absolute',
    top: CHECK_INSET,
    right: CHECK_INSET,
    width: sizes.choiceCardCheck,
    height: sizes.choiceCardCheck,
  },
});
