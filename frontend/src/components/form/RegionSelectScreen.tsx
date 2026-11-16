import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { colors } from '@/theme/colors';
import { sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { RegionPicker } from './RegionPicker';

interface RegionSelectScreenProps {
  /** 고른 시·군·구 코드(5자리). 아직 안 골랐으면 null */
  value: string | null;
  /** 시·군·구를 누르면 부른다. 화면은 이어서 onClose로 닫힌다 */
  onSelect: (code: string) => void;
  onClose: () => void;
}

/**
 * 시·군·구 하나를 고르는 전체 화면(-843). 관심 지역 선택(Figma `2012:1301`)과 같은 틀에 `RegionPicker`를 넣는다.
 * 온보딩·내 정보의 지역 칸(`RegionField`)이 연다. 바텀시트 목록은 세로 800 폰에서 넘쳐 시트 안이 스크롤돼서 바꿨다.
 * 누르면 바로 고르고 닫힌다.
 */
export function RegionSelectScreen({ value, onSelect, onClose }: RegionSelectScreenProps) {
  const insets = useSafeAreaInsets();

  return (
    <Modal animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.appBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="닫기"
            hitSlop={spacing[8]}
            onPress={onClose}
            style={styles.appBarSide}
          >
            <Icon name="x" size={24} color={colors.textPrimary} />
          </Pressable>
          <Text accessibilityRole="header" style={styles.title}>
            지역 선택
          </Text>
          <View style={styles.appBarSide} />
        </View>

        <View style={styles.body}>
          <RegionPicker
            value={value}
            onChange={(code) => {
              onSelect(code);
              onClose();
            }}
          />
        </View>
      </View>
    </Modal>
  );
}

// 관심 지역 선택 전체 화면(`InterestRegionSheet`)과 같은 앱 바·여백
const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  appBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: sizes.topAppBarHeight,
    paddingHorizontal: spacing[16],
  },
  appBarSide: {
    width: spacing[24],
    height: spacing[24],
  },
  title: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  body: {
    flex: 1,
    paddingTop: spacing[8],
    paddingBottom: spacing[16],
    paddingHorizontal: spacing[20],
  },
});
