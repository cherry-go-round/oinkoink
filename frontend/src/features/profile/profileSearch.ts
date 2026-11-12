// 내 정보 검색. 서버 없이 앱 안에서 칸 이름·영역·묶음·별칭으로 찾는다.

import { toOnboardingAnswers } from '@/features/onboarding/profileMapping';
import { STEP_COUNT, STEP_LABELS } from '@/features/onboarding/questions';

import {
  buildConditionContext,
  isFieldVisible,
  listGroupFieldIds,
  listStepGroupCodes,
} from './additionalAnswers';
import { ADDITIONAL_FIELDS, ADDITIONAL_GROUPS } from './additionalFields';
import { listStepRows, toAdditionalAnswers, toAdditionalRow } from './profileRows';
import type { MyProfile, ProfileRow } from './types';

export interface ProfileSearchEntry {
  row: ProfileRow;
  step: number;
  /** 어디에 있는 칸인지. 예: 「소득·자산 · 사람별 소득·자산·주택」 */
  path: string;
  keywords: string[];
}

/** 띄어쓰기·대소문자를 무시하고 비교한다. */
function normalize(text: string): string {
  return text.replace(/\s+/g, '').toLowerCase();
}

/** 검색할 칸 목록. 나에게 해당하는 칸만 넣는다(답하지 않은 추가 질문 포함). */
export function listSearchEntries(profile: MyProfile, today: string): ProfileSearchEntry[] {
  const answers = toOnboardingAnswers(profile);
  const additionalAnswers = toAdditionalAnswers(profile);
  const context = buildConditionContext(answers, additionalAnswers);
  const entries: ProfileSearchEntry[] = [];
  for (let step = 1; step <= STEP_COUNT; step += 1) {
    const stepTitle = STEP_LABELS[step];
    for (const row of listStepRows(step, answers, today)) {
      entries.push({ row, step, path: stepTitle, keywords: [row.label, stepTitle] });
    }
    for (const code of listStepGroupCodes(step)) {
      const groupTitle = ADDITIONAL_GROUPS.find((group) => group.code === code)?.title ?? '';
      for (const id of listGroupFieldIds(code)) {
        if (!isFieldVisible(id, additionalAnswers, context)) {
          continue;
        }
        const field = ADDITIONAL_FIELDS[id];
        entries.push({
          row: toAdditionalRow(id, additionalAnswers),
          step,
          path: `${stepTitle} · ${groupTitle}`,
          keywords: [field.label, stepTitle, groupTitle, ...(field.aliases ?? [])],
        });
      }
    }
  }
  return entries;
}

/** 검색어의 낱말이 모두 들어 있는 칸. 검색어가 비어 있으면 없다. */
export function filterSearchEntries(
  entries: ProfileSearchEntry[],
  query: string,
): ProfileSearchEntry[] {
  const words = query.split(/\s+/).map(normalize).filter(Boolean);
  if (words.length === 0) {
    return [];
  }
  return entries.filter((entry) => {
    const haystack = normalize(entry.keywords.join(' '));
    return words.every((word) => haystack.includes(word));
  });
}
