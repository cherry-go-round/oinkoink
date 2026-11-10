import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { getIsConsentSheetPending, setIsConsentSheetPending } from '../consentSheetRequest';
import { readConsentSheetShown, writeConsentSheetShown } from '../consentSheetStorage';
import type { NotificationChoices } from '../types';
import { useNotificationPreferencesSaver } from './useNotificationPreferences';

/**
 * 신청 기록을 처음 등록한 뒤 돌아온 화면에서 알림 동의 시트(Figma 01)를 한 번 띄운다.
 * 띄우는 순간 「보였음」을 기기에 남겨, 「나중에」·닫기·거절 뒤에도 다시 띄우지 않는다.
 */
export function useNotificationConsentSheet(onSaveError: () => void) {
  const [isOpen, setIsOpen] = useState(false);
  const saver = useNotificationPreferencesSaver();

  useFocusEffect(
    useCallback(() => {
      if (!getIsConsentSheetPending()) {
        return;
      }
      setIsConsentSheetPending(false);
      let isActive = true;
      (async () => {
        try {
          if (await readConsentSheetShown()) {
            return;
          }
          await writeConsentSheetShown();
        } catch {
          // 기억할 수 없으면 매번 뜰 수 있어 띄우지 않는다. 알림 설정에서 켤 수 있다.
          return;
        }
        if (isActive) {
          setIsOpen(true);
        }
      })();
      return () => {
        isActive = false;
      };
    }, []),
  );

  /** 「알림 받기」에서 권한까지 허용했을 때. 고른 값을 저장한다. */
  function acceptChoices(choices: NotificationChoices) {
    saver.mutate(choices, { onError: onSaveError });
    // TODO(S15P31A303-558): 허용했으면 기기 토큰을 등록한다.
  }

  return { isOpen, close: () => setIsOpen(false), acceptChoices };
}
