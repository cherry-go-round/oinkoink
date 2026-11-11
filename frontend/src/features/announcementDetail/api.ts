// 공고 상세 데이터를 가져오는 함수.
// 기본 시나리오(`ready`)의 A1~A6과 공고 요약·첨부·주택·일정(A9·A10·A14~A17)은 공통 호출 함수(`@/api/client`)를 거친다.
// mock 모드면 src/api/mocks의 응답이, 실 API 모드(EXPO_PUBLIC_USE_MOCK=false)면 서버 응답이 온다.
// 실제 API에는 시나리오 인자가 없다. 그 밖의 시나리오는 화면 상태를 확인하는 개발용 목 데이터다.

import { ApiError, requestApi } from '@/api/client';
import { isMockApi } from '@/api/config';

import { getRentRowTitle } from './labels';
import {
  applyMockAnswersToAnalysis,
  findMockConditions,
  findMockRanking,
  findMockSelectionMethods,
  mockDocumentPreview,
  mockAnalysisScenarios,
  mockRemovedMyTrackNames,
  type MockAnalysisScenarioKey,
} from './mocks';
import type {
  AnalysisResponse,
  ConditionsResponse,
  DepositConversionOption,
  DepositConversionResponse,
  DirectCheckResponse,
  FileAccessResponse,
  HousingUnitDetail,
  MyTrackRequest,
  MyTrackResponse,
  NoticeComplexesResponse,
  NoticeFilesResponse,
  NoticeFloorPlansResponse,
  NoticeInfo,
  NoticeSchedule,
  NoticeSummaryResponse,
  RankingResponse,
  RecruitUnitsResponse,
  RentConditionRow,
  RentConditionsResponse,
  ScheduleResponse,
  SelectionMethodsResponse,
} from './types';

// mock 모드에서 A6로 저장한 내 경로(공고 id → 경로 id). 서버 저장을 흉내 내며 앱을 다시 켜면 비워진다.
const savedMyTracks = new Map<string, string>();

/** 공고 요약(A14 `GET /notices/{noticeId}`). 상세 진입 시 한 번 부르고 모든 탭이 같이 쓴다. */
export async function getAnnouncementSummary(noticeId: string): Promise<NoticeSummaryResponse> {
  return requestApi<NoticeSummaryResponse>('GET', `/notices/${encodeURIComponent(noticeId)}`);
}

/**
 * 주택 탭 모집단위(A15 `GET /notices/{noticeId}/recruit-units`).
 * 보는 신청 구분의 trackId를 주면 그 구분에 배정된 모집단위만 온다. 판정이 없어 모르면 null을 넘겨 전체를 받는다.
 */
export async function listHousingUnits(
  noticeId: string,
  trackId: string | null,
): Promise<RecruitUnitsResponse> {
  return requestApi<RecruitUnitsResponse>(
    'GET',
    `/notices/${encodeURIComponent(noticeId)}/recruit-units`,
    { query: { trackId: trackId ?? undefined } },
  );
}

/** 주택 탭 단지 위치·생활환경(A28 `GET /notices/{noticeId}/complexes`). 신청 구분과 상관없이 공고 단위다. */
export async function listNoticeComplexes(noticeId: string): Promise<NoticeComplexesResponse> {
  return requestApi<NoticeComplexesResponse>(
    'GET',
    `/notices/${encodeURIComponent(noticeId)}/complexes`,
  );
}

/** 공고 평면도(A30 `GET /notices/{noticeId}/floor-plans`, -628). 이미지 서명 주소는 5분이면 만료된다. */
export async function listFloorPlans(noticeId: string): Promise<NoticeFloorPlansResponse> {
  return requestApi<NoticeFloorPlansResponse>(
    'GET',
    `/notices/${encodeURIComponent(noticeId)}/floor-plans`,
  );
}

/** 모집단위의 임대조건(A17 `GET /notices/{noticeId}/rent-conditions`). */
export async function listRentConditions(
  noticeId: string,
  recruitUnitId: string,
  trackId: string | null,
): Promise<RentConditionsResponse> {
  return requestApi<RentConditionsResponse>(
    'GET',
    `/notices/${encodeURIComponent(noticeId)}/rent-conditions`,
    { query: { recruitUnitId, trackId: trackId ?? undefined } },
  );
}

/**
 * 보증금 전환(A18 `GET /notices/{noticeId}/rent-conditions/{rentConditionId}/conversion`).
 * 서버가 고를 수 있는 보증금 단계와 그때 월 임대료를 한 번에 준다. 슬라이더를 움직일 때마다 부르지 않는다.
 */
export async function getDepositConversion(
  noticeId: string,
  rentConditionId: string,
): Promise<DepositConversionResponse> {
  return requestApi<DepositConversionResponse>(
    'GET',
    `/notices/${encodeURIComponent(noticeId)}/rent-conditions/${encodeURIComponent(rentConditionId)}/conversion`,
  );
}

/**
 * 보증금 전환 계산기의 주택형들. 주택형마다 A17 첫 행으로 A18을 불러 상태(계산 가능·조건 없음 등)를 받는다.
 * 같은 주택형에 행이 여러 개여도(증액 전환 행·감액 전환 행 등) 첫 행만 쓴다(-345 결정 2).
 */
export async function listDepositConversions(
  noticeId: string,
  rows: RentConditionRow[],
): Promise<DepositConversionOption[]> {
  const firstRows = new Map<string, RentConditionRow>();
  for (const row of rows) {
    const houseType = getRentRowTitle(row);
    if (!firstRows.has(houseType)) {
      firstRows.set(houseType, row);
    }
  }
  return Promise.all(
    [...firstRows].map(async ([houseType, row]) => ({
      houseType,
      conversion: await getDepositConversion(noticeId, row.rentConditionId),
    })),
  );
}

/**
 * 주택 상세. A17에 단지 이름·주소·공고명이 없어 A14·A15를, 입주 예정은 A16을 함께 부른다.
 * 보증금 전환(A18)은 실패해도 임대 조건 표가 보이도록 화면이 따로 부른다(`listDepositConversions`).
 */
export async function getHousingUnit(
  noticeId: string,
  recruitUnitId: string,
  trackId: string | null,
): Promise<HousingUnitDetail> {
  const [summary, recruitUnits, rentConditions, schedule] = await Promise.all([
    getAnnouncementSummary(noticeId),
    listHousingUnits(noticeId, trackId),
    listRentConditions(noticeId, recruitUnitId, trackId),
    listScheduleEvents(noticeId, trackId),
  ]);
  return {
    summary,
    unit: recruitUnits.units.find((unit) => unit.recruitUnitId === recruitUnitId) ?? null,
    rentConditions,
    moveInEvent: schedule.events.find((event) => event.event === 'MOVE_IN') ?? null,
  };
}

/** 공고 첨부 목록(A10 `GET /notices/{noticeId}/files`). 판정 미지원·분석 실패 공고도 목록을 준다. */
export async function listNoticeFiles(noticeId: string): Promise<NoticeFilesResponse> {
  return requestApi<NoticeFilesResponse>('GET', `/notices/${encodeURIComponent(noticeId)}/files`);
}

/** 파일 열기(A9 `GET /files/{fileId}/access`). 서명 주소는 5분이면 만료돼 열 때마다 부른다. */
export async function getFileAccess(fileId: string): Promise<FileAccessResponse> {
  return requestApi<FileAccessResponse>('GET', `/files/${encodeURIComponent(fileId)}/access`);
}

/** 공고 정보 탭. 탭만 따로 다시 시도할 수 있게 공고 요약(A14)과 첨부 목록(A10)을 함께 부른다. */
export async function getNoticeInfo(noticeId: string): Promise<NoticeInfo> {
  const [summary, files] = await Promise.all([
    getAnnouncementSummary(noticeId),
    listNoticeFiles(noticeId),
  ]);
  return { summary, files };
}

/** 공고 일정(A16 `GET /notices/{noticeId}/schedule`). trackId를 주면 공고 공통 일정과 그 신청 구분 일정만 온다. */
export async function listScheduleEvents(
  noticeId: string,
  trackId: string | null,
): Promise<ScheduleResponse> {
  return requestApi<ScheduleResponse>('GET', `/notices/${encodeURIComponent(noticeId)}/schedule`, {
    query: { trackId: trackId ?? undefined },
  });
}

/**
 * 일정·서류 탭. 일정은 A16이다. 신청 전 공고 기준 서류 API가 아직 없어(-187·-320)
 * 서류 미리보기는 mock 모드에서만 목 데이터를 붙이고, 실 API 모드에서는 비운다.
 */
export async function getNoticeSchedule(
  noticeId: string,
  trackId: string | null,
): Promise<NoticeSchedule> {
  const schedule = await listScheduleEvents(noticeId, trackId);
  return { schedule, documentPreview: isMockApi ? mockDocumentPreview : null };
}

/**
 * 내 판정(A1 `GET /me/notices/{noticeId}/assessment`).
 * 404 ASSESSMENT_NOT_FOUND면 A2 `POST` 같은 경로로 판정을 한 번 실행하고 그 결과를 쓴다(명세 1.1).
 */
export async function getAnalysis(
  noticeId: string,
  scenario: MockAnalysisScenarioKey,
): Promise<AnalysisResponse> {
  if (scenario !== 'ready') {
    return applyMockMyTrack(
      noticeId,
      applyMockAnswersToAnalysis(mockAnalysisScenarios[scenario].analysis),
    );
  }
  const path = `/me/notices/${encodeURIComponent(noticeId)}/assessment`;
  let analysis: AnalysisResponse;
  try {
    analysis = await requestApi<AnalysisResponse>('GET', path);
  } catch (error) {
    if (!(
      error instanceof ApiError &&
      error.status === 404 &&
      error.code === 'ASSESSMENT_NOT_FOUND'
    )) {
      throw error;
    }
    analysis = await requestApi<AnalysisResponse>('POST', path);
  }
  return isMockApi ? applyMockMyTrack(noticeId, analysis) : analysis;
}

/** 목: A6로 저장한 경로가 응답에 있으면 서버처럼 `defaultTrack`·`isMyTrack`에 반영한다. */
function applyMockMyTrack(noticeId: string, analysis: AnalysisResponse): AnalysisResponse {
  const savedTrackId = savedMyTracks.get(noticeId);
  if (!savedTrackId || !analysis.tracks.some((track) => track.trackId === savedTrackId)) {
    return analysis;
  }
  return {
    ...analysis,
    defaultTrack: { trackId: savedTrackId, source: 'MY_TRACK' },
    tracks: analysis.tracks.map((track) => ({
      ...track,
      isMyTrack: track.trackId === savedTrackId,
    })),
  };
}

/**
 * 내 신청 경로 지정(A6 `PUT /me/notices/{noticeId}/my-track`).
 * 정정으로 경로가 사라졌으면 409 `TRACK_NOT_AVAILABLE`로 실패한다(명세 Reference · 오류 코드).
 */
export async function updateMyTrack(
  noticeId: string,
  request: MyTrackRequest,
): Promise<MyTrackResponse> {
  const response = await requestApi<MyTrackResponse>(
    'PUT',
    `/me/notices/${encodeURIComponent(noticeId)}/my-track`,
    { body: request },
  );
  if (isMockApi) {
    savedMyTracks.set(noticeId, response.trackId);
  }
  return response;
}

/**
 * 정정으로 없어진 내 경로 이름. 없으면 null.
 * TODO(백엔드 질문): A1에 칸이 생기면 이 함수를 지우고 응답 값을 쓴다.
 */
export async function getRemovedMyTrackName(
  noticeId: string,
  scenario: MockAnalysisScenarioKey,
): Promise<string | null> {
  if (savedMyTracks.has(noticeId)) {
    return null;
  }
  return mockRemovedMyTrackNames[scenario] ?? null;
}

/** 보는 경로의 조건별 판정(A3 `GET /me/assessments/{assessmentId}/conditions`). */
export async function getConditions(
  assessmentId: string,
  scenario: MockAnalysisScenarioKey,
): Promise<ConditionsResponse> {
  if (scenario === 'ready') {
    return requestApi<ConditionsResponse>(
      'GET',
      `/me/assessments/${encodeURIComponent(assessmentId)}/conditions`,
    );
  }
  return findMockConditions(assessmentId, scenario);
}

function getDirectCheckPath(assessmentId: string, conditionId: string): string {
  return `/me/assessments/${encodeURIComponent(assessmentId)}/direct-checks/${encodeURIComponent(conditionId)}`;
}

/**
 * 직접 확인 줄 「해당 없음」 체크(A31 `PUT /me/assessments/{assessmentId}/direct-checks/{conditionId}`, -665).
 * 이미 체크했어도 같은 응답이다. 판정 결과는 바뀌지 않는다.
 */
export async function checkDirectCondition(
  assessmentId: string,
  conditionId: string,
): Promise<DirectCheckResponse> {
  return requestApi<DirectCheckResponse>('PUT', getDirectCheckPath(assessmentId, conditionId));
}

/** 직접 확인 줄 체크 풀기(A32 `DELETE`, 경로는 A31과 같다). 체크하지 않았어도 같은 응답이다. */
export async function uncheckDirectCondition(
  assessmentId: string,
  conditionId: string,
): Promise<DirectCheckResponse> {
  return requestApi<DirectCheckResponse>('DELETE', getDirectCheckPath(assessmentId, conditionId));
}

/** 보는 경로의 예상 순위·가점(A4 `GET /me/assessments/{assessmentId}/ranking`). */
export async function getRanking(
  assessmentId: string,
  scenario: MockAnalysisScenarioKey,
): Promise<RankingResponse> {
  if (scenario === 'ready') {
    return requestApi<RankingResponse>(
      'GET',
      `/me/assessments/${encodeURIComponent(assessmentId)}/ranking`,
    );
  }
  return findMockRanking(assessmentId, scenario);
}

/**
 * 공고의 선정 방식(A5 `GET /notices/{noticeId}/selection-methods`). 로그인 없이 부른다.
 * 기본 시나리오는 공통 호출 함수로 부르고(mock JSON ↔ 실 API), 개발용 시나리오만 TS 목 데이터를 쓴다.
 */
export async function getSelectionMethods(
  noticeId: string,
  scenario: MockAnalysisScenarioKey,
): Promise<SelectionMethodsResponse> {
  if (scenario === 'ready') {
    return requestApi<SelectionMethodsResponse>(
      'GET',
      `/notices/${encodeURIComponent(noticeId)}/selection-methods`,
    );
  }
  return findMockSelectionMethods(noticeId, scenario);
}
