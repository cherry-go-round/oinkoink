export const notificationKeys = {
  all: ['notification'] as const,
  /** 알림 설정(설정 조회 API) */
  preferences: () => ['notification', 'preferences'] as const,
};
