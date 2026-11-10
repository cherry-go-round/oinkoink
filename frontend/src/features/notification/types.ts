// 알림 설정(FUT-01). 서버 모양은 API 명세 「FUT-01 푸시 토큰·설정 계약 (-597)」을 따른다.

/** 화면에서 켜고 끄는 항목. 「공고 변경」(noticeChange)은 하지 않기로 해(-602) 화면에 없다. */
export type NotificationTopic = 'applicationSchedule' | 'documentDeadline';

/** 회원이 고른 항목별 켜기·끄기. */
export type NotificationChoices = Record<NotificationTopic, boolean>;

/** 설정 조회·저장 응답의 `data`. */
export interface NotificationPreferences extends NotificationChoices {
  /** 한 번도 고르지 않았으면 false. 서버는 이때 알림을 보내지 않는다. */
  selectionCompleted: boolean;
  noticeChange: boolean;
}

/** 설정 저장 요청. `selectionCompleted` 없이 세 항목을 모두 보낸다. */
export type NotificationPreferencesRequest = Omit<NotificationPreferences, 'selectionCompleted'>;

/** 기기 알림 권한. undetermined는 아직 물을 수 있는 상태다. */
export type NotificationPermission = 'granted' | 'denied' | 'undetermined';
