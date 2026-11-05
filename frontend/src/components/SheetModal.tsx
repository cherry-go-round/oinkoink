import { useEffect, useState, type ReactNode } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { colors } from '@/theme/colors';

/** 열 때·닫을 때 걸리는 시간(ms). */
const OPEN_DURATION = 250;
const CLOSE_DURATION = 200;

interface SheetModalProps {
  /** 닫힘 애니메이션이 끝난 뒤 부른다. 화면은 여기서 시트를 없앤다. */
  onClose: () => void;
  /** 뒤 어두운 막을 눌렀을 때 읽어 줄 이름. 예: '근거 시트 닫기' */
  backdropLabel: string;
  /** 바닥에 붙는 시트의 모양(위치·모서리·여백 등). */
  sheetStyle: StyleProp<ViewStyle>;
  /** 시트 안 닫기 버튼은 넘겨받은 close를 불러야 닫힘 애니메이션이 보인다. */
  children: ReactNode | ((close: () => void) => ReactNode);
}

/**
 * 바텀시트 틀. 뒤 막은 서서히 어두워지고(fade) 시트만 아래에서 올라온다(slide).
 * `Modal animationType="slide"`는 막까지 같이 올라와서 쓰지 않는다.
 * 막을 누르거나 뒤로 가기·닫기 버튼을 누르면 반대로 움직인 뒤 onClose를 부른다.
 */
export function SheetModal({ onClose, backdropLabel, sheetStyle, children }: SheetModalProps) {
  const { height: windowHeight } = useWindowDimensions();
  // 0 = 닫힘(막 투명·시트 화면 아래), 1 = 열림. 한 번 만든 값을 계속 쓴다.
  const [progress] = useState(() => new Animated.Value(0));
  // 닫히는 중에 또 누르면 한 번만 닫는다.
  const [isClosing, setIsClosing] = useState(false);

  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: OPEN_DURATION,
      useNativeDriver: true,
    }).start();
  }, [progress]);

  function close() {
    if (isClosing) {
      return;
    }
    setIsClosing(true);
    Animated.timing(progress, {
      toValue: 0,
      duration: CLOSE_DURATION,
      useNativeDriver: true,
    }).start(() => onClose());
  }

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [windowHeight, 0],
  });

  return (
    <Modal
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={close}
    >
      <Animated.View style={[styles.backdrop, { opacity: progress }]}>
        <Pressable accessibilityLabel={backdropLabel} style={styles.fill} onPress={close} />
      </Animated.View>
      <Animated.View style={[sheetStyle, { transform: [{ translateY }] }]}>
        {typeof children === 'function' ? children(close) : children}
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.overlay,
  },
  fill: {
    flex: 1,
  },
});
