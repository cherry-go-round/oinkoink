import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { applicationKeys } from '@/features/housingApplication/queryKeys';
import { multipleApplicationKeys } from '@/features/multipleApplication/queryKeys';

import {
  createLinkedRecord,
  createManualRecord,
  getApplicationForm,
  listActiveRecords,
} from '../api';
import {
  createInitialAnswers,
  findDuplicateRecords,
  isItemsStepSkipped,
  type RecordStep,
  updateAnswer,
} from '../flow';
import { applicationRecordKeys } from '../queryKeys';
import type {
  ApplicationNoticeItem,
  ManualNoticeInput,
  RecordAnswers,
  RecordField,
  RecordStatusChoice,
} from '../types';

const EMPTY_MANUAL_INPUT: ManualNoticeInput = { name: '', agency: '', url: '', statusChoice: null };

/**
 * 등록 흐름의 단계와 입력값. 중간 저장이 없어서(명세) 값은 「등록하기」까지 여기에 둔다.
 * 뒤로 가도 값은 그대로이고, 공고를 다시 고르면 ②·③ 값을 비운다.
 */
export function useApplicationRecordFlow(
  fixedNoticeId: string | null,
  onExit: () => void,
  onRegistered: () => void,
) {
  const queryClient = useQueryClient();
  const isNoticeFixed = fixedNoticeId !== null;
  const [step, setStep] = useState<RecordStep>(isNoticeFixed ? 'items' : 'search');
  const [searchInput, setSearchInput] = useState('');
  const [searchKeyword, setSearchKeyword] = useState<string | null>(null);
  const [pickedNotice, setPickedNotice] = useState<ApplicationNoticeItem | null>(null);
  // 회원이 바꾼 뒤의 ② 값. 바꾸기 전에는 B9로 만든 첫 값을 쓴다.
  const [changedAnswers, setChangedAnswers] = useState<RecordAnswers | null>(null);
  const [statusChoice, setStatusChoice] = useState<RecordStatusChoice | null>(null);
  const [manualInput, setManualInput] = useState(EMPTY_MANUAL_INPUT);
  const [isDuplicateAccepted, setIsDuplicateAccepted] = useState(false);

  const noticeId = fixedNoticeId ?? pickedNotice?.noticeId ?? null;
  const isLinkedStep = step === 'items' || step === 'status' || step === 'confirm';

  const formQuery = useQuery({
    queryKey: applicationRecordKeys.form(noticeId ?? ''),
    queryFn: () => getApplicationForm(noticeId ?? ''),
    enabled: noticeId !== null && isLinkedStep,
  });
  const form = formQuery.data ?? null;
  const answers = changedAnswers ?? (form ? createInitialAnswers(form) : null);
  const isItemsSkipped = form ? isItemsStepSkipped(form) : false;
  // ②를 건너뛰는 공고는 ② 자리에 ③을 보인다.
  const visibleStep: RecordStep = step === 'items' && isItemsSkipped ? 'status' : step;

  const activeRecordsQuery = useQuery({
    queryKey: applicationRecordKeys.activeRecords(),
    queryFn: listActiveRecords,
    enabled: step === 'confirm',
  });
  const activeRecords = activeRecordsQuery.data ?? [];
  const duplicateRecords =
    noticeId && answers ? findDuplicateRecords(activeRecords, noticeId, answers) : [];

  // 새 기록은 홈 내 공고·신청 관리 진행 중(B2)에 보이므로 다시 받는다. 새 기록과 짝지어진 중복신청 안내(B15)도
  // 07에 돌아갈 때의 focus 재조회에만 기대지 않도록 함께 다시 받는다.
  function handleRegistered() {
    queryClient.invalidateQueries({ queryKey: applicationRecordKeys.all });
    queryClient.invalidateQueries({ queryKey: applicationKeys.all });
    queryClient.invalidateQueries({ queryKey: multipleApplicationKeys.applications() });
    onRegistered();
  }

  const linkedMutation = useMutation({
    mutationFn: createLinkedRecord,
    onSuccess: handleRegistered,
  });
  const manualMutation = useMutation({
    mutationFn: createManualRecord,
    onSuccess: handleRegistered,
  });

  function pickNotice(notice: ApplicationNoticeItem | null) {
    setPickedNotice(notice);
    setChangedAnswers(null);
    setStatusChoice(null);
    setIsDuplicateAccepted(false);
  }

  function changeAnswer<F extends RecordField>(field: F, answer: RecordAnswers[F]) {
    if (form && answers) {
      setChangedAnswers(updateAnswer(form, answers, field, answer));
      setIsDuplicateAccepted(false);
    }
  }

  function goBack() {
    switch (visibleStep) {
      case 'search':
        onExit();
        break;
      case 'items':
        if (isNoticeFixed) {
          onExit();
        } else {
          setStep('search');
        }
        break;
      case 'status':
        if (!isItemsSkipped) {
          setStep('items');
        } else if (isNoticeFixed) {
          onExit();
        } else {
          setStep('search');
        }
        break;
      case 'confirm':
        setStep('status');
        break;
      case 'manualInput':
        setStep('search');
        break;
      case 'manualConfirm':
        setStep('manualInput');
        break;
    }
  }

  function registerLinkedRecord() {
    if (noticeId && answers && statusChoice) {
      linkedMutation.mutate({ noticeId, answers, statusChoice });
    }
  }

  function registerManualRecord() {
    if (manualInput.statusChoice) {
      manualMutation.mutate({
        name: manualInput.name.trim(),
        agency: manualInput.agency.trim() || null,
        url: manualInput.url.trim() || null,
        statusChoice: manualInput.statusChoice,
      });
    }
  }

  return {
    step: visibleStep,
    setStep,
    goBack,
    isNoticeFixed,
    isItemsSkipped,
    searchInput,
    setSearchInput,
    searchKeyword,
    setSearchKeyword,
    pickedNotice,
    pickNotice,
    formQuery,
    form,
    answers,
    changeAnswer,
    statusChoice,
    setStatusChoice,
    manualInput,
    setManualInput,
    hasActiveRecord: activeRecords.length > 0,
    duplicateRecords,
    isDuplicateAccepted,
    setIsDuplicateAccepted,
    registerLinkedRecord,
    registerManualRecord,
    linkedMutation,
    manualMutation,
  };
}
