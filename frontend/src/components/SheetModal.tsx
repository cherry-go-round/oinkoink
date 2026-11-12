import { useEffect, useState, type ReactNode } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardAvoidingView, useKeyboardController } from 'react-native-keyboard-controller';

import { colors } from '@/theme/colors';
import { radius, sizes } from '@/theme/spacing';

/** 열 때·닫을 때 걸리는 시간(ms). */
const OPEN_DURATION = 250;
const CLOSE_DURATION = 200;
/** 끌어서 닫기: 시트 높이의 이 비율보다 많이 내리거나, 이 속도(px/s)보다 빠르게 튕기면 닫는다(-708). */
const DRAG_CLOSE_RATIO = 0.3;
const DRAG_CLOSE_VELOCITY = 1000;
/** 지금 열려 있는 avoidsKeyboard 시트 수. 0이 되면 키보드 처리를 끈다(-735). */
let openKeyboardSheetCount = 0;

interface SheetModalProps {
  /** 닫힘 애니메이션이 끝난 뒤 부른다. 화면은 여기서 시트를 없앤다. */
  onClose: () => void;
  /** 뒤 어두운 막을 눌렀을 때 읽어 줄 이름. 예: '근거 시트 닫기' */
  backdropLabel: string;
  /** 바닥에 붙는 시트의 모양(위치·모서리·여백 등). */
  sheetStyle: StyleProp<ViewStyle>;
  /**
   * 켜면 시트 맨 위에 드래그 핸들 띠를 그리고, 띠를 끌어 내려 닫을 수 있다(-708). 뒤 막은 Figma 11/12 값(#0F1729 45%).
   * 끈 시트는 지금처럼 핸들을 시트가 직접 그리고 뒤 막은 검정 32%다.
   */
  isDraggable?: boolean;
  /**
   * 켜면 키보드가 뜰 때 시트를 키보드 위로 올리고, 시트 최대 높이를 키보드 위 공간 안으로 줄인다(-735).
   * 입력칸이 있는 시트만 켠다. 키보드 처리(react-native-keyboard-controller)는 이 시트가 열려 있는 동안만 켠다.
   */
  avoidsKeyboard?: boolean;
  /** 시트 안 닫기 버튼은 넘겨받은 close를 불러야 닫힘 애니메이션이 보인다. */
  children: ReactNode | ((close: () => void) => ReactNode);
}

/**
 * 바텀시트 틀. 뒤 막은 서서히 어두워지고(fade) 시트만 아래에서 올라온다(slide).
 * `Modal animationType="slide"`는 막까지 같이 올라와서 쓰지 않는다.
 * 막을 누르거나 뒤로 가기·닫기 버튼을 누르면 반대로 움직인 뒤 onClose를 부른다.
 */
export function SheetModal({
  onClose,
  backdropLabel,
  sheetStyle,
  isDraggable = false,
  avoidsKeyboard = false,
  children,
}: SheetModalProps) {
  const { height: windowHeight } = useWindowDimensions();
  // 0 = 닫힘(막 투명·시트 화면 아래), 1 = 열림. 한 번 만든 값을 계속 쓴다.
  const [progress] = useState(() => new Animated.Value(0));
  // 끌어 내린 거리(px). 0이면 제자리.
  const [dragY] = useState(() => new Animated.Value(0));
  // 시트 높이(onLayout). 닫힐지 정하는 기준과 뒤 막이 옅어지는 정도에 쓴다.
  const [sheetHeight, setSheetHeight] = useState(0);
  // 닫히는 중에 또 누르면 한 번만 닫는다.
  const [isClosing, setIsClosing] = useState(false);
  // 키보드 처리는 앱 전체에서 꺼 두고(_layout의 KeyboardProvider), 키보드를 피하는 시트가 열려 있는 동안만 켠다.
  // 켜 두면 Android 전체 화면이 키보드에 맞춰 줄어들지 않기 때문이다.
  // Modal은 켜진 뒤에 띄운다. 라이브러리가 Modal이 뜨는 순간을 보고 Modal 창의 키보드를 따라가기 때문이다.
  const { enabled: isKeyboardControllerEnabled, setEnabled: setKeyboardControllerEnabled } =
    useKeyboardController();
  const isVisible = !avoidsKeyboard || isKeyboardControllerEnabled;

  useEffect(() => {
    if (!avoidsKeyboard) {
      return;
    }
    openKeyboardSheetCount += 1;
    setKeyboardControllerEnabled(true);
    return () => {
      openKeyboardSheetCount -= 1;
      // 시트 위에 시트가 겹쳐 열린 경우(추가 질문 위 자녀 추가) 아래 시트가 남아 있으면 끄지 않는다.
      if (openKeyboardSheetCount === 0) {
        setKeyboardControllerEnabled(false);
      }
    };
  }, [avoidsKeyboard, setKeyboardControllerEnabled]);

  useEffect(() => {
    if (!isVisible) {
      return;
    }
    Animated.timing(progress, {
      toValue: 1,
      duration: OPEN_DURATION,
      useNativeDriver: true,
    }).start();
  }, [isVisible, progress]);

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

  // 아래로만 따라 내려온다. 손을 떼면 많이 내렸거나 빠르게 튕겼으면 닫고, 아니면 제자리로 돌아간다.
  const dragGesture = Gesture.Pan()
    .runOnJS(true)
    .onUpdate((event) => {
      dragY.setValue(Math.max(0, event.translationY));
    })
    .onEnd((event) => {
      const distance = Math.max(0, event.translationY);
      const shouldClose =
        distance > sheetHeight * DRAG_CLOSE_RATIO || event.velocityY > DRAG_CLOSE_VELOCITY;
      if (shouldClose) {
        close();
      } else {
        Animated.spring(dragY, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
      }
    });

  const translateY = Animated.add(
    progress.interpolate({ inputRange: [0, 1], outputRange: [windowHeight, 0] }),
    dragY,
  );
  // 뒤 막 투명도 = 열림 정도 × (1 − 내린 거리 / 시트 높이).
  const dragFade = dragY.interpolate({
    inputRange: [0, Math.max(1, sheetHeight || windowHeight)],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });
  const backdropOpacity = isDraggable ? Animated.multiply(progress, dragFade) : progress;

  return (
    <Modal
      visible={isVisible}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={close}
    >
      {/* Android Modal은 앱 루트 밖이라 제스처를 받으려면 따로 감싼다. */}
      <GestureHandlerRootView style={styles.fill}>
        <Animated.View
          style={[
            styles.backdrop,
            isDraggable && styles.dragBackdrop,
            { opacity: backdropOpacity },
          ]}
        >
          <Pressable accessibilityLabel={backdropLabel} style={styles.fill} onPress={close} />
        </Animated.View>
        {/* 시트가 붙는 영역. 키보드가 뜨면 높이가 키보드 위까지로 줄어서 시트의 bottom·maxHeight(%)가 키보드 위 공간을 기준으로 잡힌다. */}
        <KeyboardAvoidingView
          behavior="height"
          enabled={avoidsKeyboard}
          pointerEvents="box-none"
          style={styles.keyboardArea}
        >
          <Animated.View
            onLayout={(event) => {
              setSheetHeight(event.nativeEvent.layout.height);
            }}
            style={[sheetStyle, { transform: [{ translateY }] }]}
          >
            {isDraggable ? (
              <GestureDetector gesture={dragGesture}>
                <View accessibilityLabel="끌어 내려 닫기" style={styles.dragZone}>
                  <View style={styles.dragHandle} />
                </View>
              </GestureDetector>
            ) : null}
            {typeof children === 'function' ? children(close) : children}
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.overlay,
  },
  keyboardArea: {
    ...StyleSheet.absoluteFill,
  },
  dragBackdrop: {
    backgroundColor: colors.sheetDim,
  },
  fill: {
    flex: 1,
  },
  // 시트 맨 위 끄는 띠(높이 28). 가운데 핸들은 위에서 8(Figma 11/12 `2059:775`).
  dragZone: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 1,
    alignItems: 'center',
    height: sizes.sheetDragZoneHeight,
    paddingTop: sizes.sheetDragHandleTop,
  },
  dragHandle: {
    width: sizes.sheetHandleWidth,
    height: sizes.sheetHandleHeight,
    borderRadius: radius[2],
    backgroundColor: colors.sheetHandle,
  },
});
