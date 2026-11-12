import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { getStoredValue, setStoredValue } from '@/storage/deviceStorage';

import {
  getIsConsentSheetPending,
  setIsConsentSheetPending,
} from '../permission/consentSheetRequest';
import { getNotificationPreferences } from '../api';
import { notificationKeys } from '../queryKeys';
import type { NotificationChoices } from '../types';
import { useNotificationPreferencesSaver } from './useNotificationPreferences';
import { registerPushDeviceQuietly } from './usePushRegistration';

// 알림 동의 시트를 이 기기에서 이미 보였는지. 보였으면 'true'를 남긴다.
const CONSENT_SHEET_SHOWN_KEY = 'notification.consent-sheet-shown.v1';

/**
 * 신청 기록을 처음 등록한 뒤 돌아온 화면에서 알림 동의 시트(Figma 01)를 한 번 띄운다.
 * 띄우는 순간 「보였음」을 기기에 남겨, 「나중에」·닫기·거절 뒤에도 다시 띄우지 않는다.
 * 서버 설정이 이미 고른 상태(`selectionCompleted`)면 띄우지 않고 「보였음」만 남긴다(-559).
 */
export function useNotificationConsentSheet(onSaveError: () => void) {
  const [isOpen, setIsOpen] = useState(false);
  const queryClient = useQueryClient();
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
          if ((await getStoredValue(CONSENT_SHEET_SHOWN_KEY)) === 'true') {
            return;
          }
        } catch {
          // 기억할 수 없으면 매번 뜰 수 있어 띄우지 않는다. 알림 설정에서 켤 수 있다.
          return;
        }
        // 다른 기기·재설치 전에 이미 골랐으면 묻지 않는다. 확인하지 못하면 기기 기억만 보고 띄운다.
        let isAlreadyChosen = false;
        try {
          const preferences = await queryClient.ensureQueryData({
            queryKey: notificationKeys.preferences(),
            queryFn: getNotificationPreferences,
          });
          isAlreadyChosen = preferences.selectionCompleted;
        } catch {
          isAlreadyChosen = false;
        }
        try {
          await setStoredValue(CONSENT_SHEET_SHOWN_KEY, 'true');
        } catch {
          return;
        }
        if (isActive && !isAlreadyChosen) {
          setIsOpen(true);
        }
      })();
      return () => {
        isActive = false;
      };
    }, [queryClient]),
  );

  /** 「알림 받기」에서 권한까지 허용했을 때. 고른 값을 저장한다. */
  function acceptChoices(choices: NotificationChoices) {
    saver.mutate(choices, { onError: onSaveError });
    registerPushDeviceQuietly();
  }

  return { isOpen, close: () => setIsOpen(false), acceptChoices };
}
