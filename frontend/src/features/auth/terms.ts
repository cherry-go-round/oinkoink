import type { Term, TermId } from './types';

// 가입 화면 약관 목록(Figma 초안 H2 `94:676`). '보기'의 본문은 termContents.ts에 있다(-469).
export const TERMS: Term[] = [
  { id: 'service', title: '서비스 이용약관', isRequired: true },
  { id: 'privacy', title: '개인정보 수집·이용', isRequired: true },
  { id: 'sensitive', title: '민감정보 수집·이용', isRequired: true },
];

export function findTermById(id: string): Term | undefined {
  return TERMS.find((term) => term.id === id);
}

/** 필수 약관에 모두 동의했는지. 민감정보 동의 없이는 가입할 수 없다. */
export function hasAgreedRequiredTerms(agreedTermIds: readonly TermId[]): boolean {
  return TERMS.every((term) => !term.isRequired || agreedTermIds.includes(term.id));
}
