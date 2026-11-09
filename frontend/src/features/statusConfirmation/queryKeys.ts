// 07-5 확인 건의 react-query 키.

export const statusConfirmationKeys = {
  /** B18 지금 물어볼 확인 건 */
  list: () => ['statusConfirmation', 'list'] as const,
};
