// 근거 화면 mock 응답(A7·A8·A9). 제주 청년매입 공고(2026.10.02)의 실제 조항으로 만들었다.
// 조항 id·쪽·좌표·원문은 ai/tests/fixtures/extraction_samples/jeju-youth-purchase.json에서 가져왔다.
// 샘플에 없는 모양(쪽만·표 상자·엑셀 행·이전 공고)은 같은 공고로 만든 가짜 값이라 주석을 달았다.
// 공고 상세 목 데이터(features/noticeDetail/mocks.ts)의 조건·가점 항목 id마다 근거 모양을 하나씩 붙여,
// 공고 상세에서 근거 시트·원문 뷰어의 모든 모양과 상태를 열어 볼 수 있게 했다.
// TODO: 실 API로 확인한 뒤 이 파일과 assets/mock의 PDF를 지울지 정한다.

import { Asset } from 'expo-asset';

import { ApiError } from '@/api/apiError';
import type { FileAccessResponse } from '@/features/noticeDetail/types';

import type { EvidenceDocument, EvidenceItem, EvidenceList, EvidenceSubjectType } from './types';

const NOTICE_DATE = '2026-10-02';
const LH_SOURCE_URL = 'https://apply.lh.or.kr';

const NOTICE_DOCUMENT: EvidenceDocument = {
  fileId: 'DOC-b40127b8ea0f0d07',
  categoryLabel: '공고문(PDF)',
  fileName:
    '20260930(제주지역본부-제주시)청년매입임대주택예비입주자모집공고문_MyMy서비스_260918(제주시-23호).pdf',
  kind: 'NOTICE',
  format: 'PDF',
};

// 가짜 값: 제주 공고의 주택목록은 샘플에 행이 없다.
const HOUSE_LIST_DOCUMENT: EvidenceDocument = {
  fileId: 'DOC-mock-house-list',
  categoryLabel: '주택목록',
  fileName: '주택목록_제주시.xlsx',
  kind: 'HOUSE_LIST',
  format: 'XLSX',
};

// 가짜 값: 서버가 받지 못한 PDF. A9가 available false를 돌려 파일 접근 오류 화면을 본다.
const UNCOLLECTED_DOCUMENT: EvidenceDocument = {
  fileId: 'DOC-mock-uncollected',
  categoryLabel: '별표',
  fileName: '별표_가점기준.pdf',
  kind: 'APPENDIX',
  format: 'PDF',
};

const AGE_ITEM: EvidenceItem = {
  evidenceId: 'C-b40127b8-0026',
  role: 'BODY',
  document: NOTICE_DOCUMENT,
  pageLabel: '3',
  sectionLabel: '입주자격',
  quote: '① 19세 이상 39세 이하인 사람 (1986.10.03. ~ 2007.10.02. 출생자)',
  location: { precision: 'COORDS', pageIndex: 2, highlights: [[0.0831, 0.1652, 0.8495, 0.2242]] },
  openAction: 'PDF_VIEWER',
  focusText: '① 19세 이상 39세 이하인 사람 (1986.10.03. ~ 2007.10.02. 출생자)',
};

// 가짜 값: 중복신청 제한 조항(A8 DUPLICATE_RESTRICTION, -333). 웹 목에서 가림·확대를 보려고 8쪽에 상자를 넣었다(-813, 실제 위치 아님).
// 상자 안에서 focusText를 찾으면 그 줄만, 못 찾으면 상자 전체가 해당 부분이다.
const DUPLICATE_RESTRICTION_ITEM: EvidenceItem = {
  evidenceId: 'C-mock-duplicate-01',
  role: 'BODY',
  document: NOTICE_DOCUMENT,
  pageLabel: '8',
  sectionLabel: '유의사항',
  quote:
    '서류제출 대상자로 서류를 제출한 경우 예비입주자 순번 발표 시까지 동일 유형의 타 매입임대주택 공고에 신청할 수 없습니다.',
  location: { precision: 'COORDS', pageIndex: 7, highlights: [[0.08, 0.56, 0.92, 0.62]] },
  openAction: 'PDF_VIEWER',
  focusText: '동일 유형의 타 매입임대주택 공고에 신청할 수 없습니다',
};

function listEvidence(items: EvidenceItem[]): EvidenceList {
  return { noticeDate: NOTICE_DATE, isPreviousNotice: false, items };
}

/**
 * 근거 대상(`subjectType:subjectId`)별 mock 응답. Figma 섹션 `520:548`의 프레임과 맞춘 모양이다.
 * 키는 공고 상세 기본 시나리오(우선공급 청년)에서 「공고문에서 확인하기」가 보이는 자리로 골랐다.
 * 그래서 조건 이름과 근거 내용이 맞지 않을 수 있다(모양 확인용).
 * 표에 없는 대상은 기본 근거(`525:640` 연령 조항 1개, 좌표)를 돌려준다.
 */
const MOCK_EVIDENCES: Record<string, EvidenceList> = {
  // `533:811` 근거 시트(근거 여러 개), `640:772` B 선택.
  // 충족한 공통 조건은 지금 화면에 「공고문에서 확인하기」가 없어 열리지 않는다. 링크가 생기면 쓴다.
  'CONDITION:R-homeless': {
    ...listEvidence([
      {
        evidenceId: 'C-b40127b8-0025',
        role: 'BODY',
        document: NOTICE_DOCUMENT,
        pageLabel: '3',
        sectionLabel: '입주자격',
        quote: '공고일 현재 무주택자인 미혼 청년으로서 소득 및 자산 기준을 충족하는',
        location: {
          precision: 'COORDS',
          pageIndex: 2,
          highlights: [[0.0726, 0.1452, 0.7419, 0.1633]],
        },
        openAction: 'PDF_VIEWER',
        focusText: '공고일 현재 무주택자인 미혼 청년으로서 소득 및 자산 기준을 충족하는',
      },
      {
        evidenceId: 'C-b40127b8-0027',
        role: 'FOOTNOTE',
        document: NOTICE_DOCUMENT,
        pageLabel: '3',
        sectionLabel: '부모 주택 안내',
        quote: '부모가 주택을 소유한 경우에도 신청 가능',
        location: {
          precision: 'COORDS',
          pageIndex: 2,
          highlights: [[0.0721, 0.2319, 0.8291, 0.2862]],
        },
        openAction: 'PDF_VIEWER',
        focusText: '부모가 주택을 소유한 경우에도 신청 가능',
      },
    ]),
    summary: {
      title: '본인과 부모의 주택 기준을 함께 확인해요.',
      description: '신청자 무주택 기준과 부모 관련 예외예요.',
    },
  },

  // `533:602` 근거 시트(근거 확인하기 누름), `525:572` 원문 뷰어 · 문구 형광펜(근거 1/2). 순위 단계의 1순위 조건.
  'CONDITION:R-rank1-residence': {
    ...listEvidence([
      {
        evidenceId: 'C-b40127b8-0031',
        role: 'BODY',
        document: NOTICE_DOCUMENT,
        pageLabel: '3',
        sectionLabel: '3순위 소득 기준',
        quote: '본인의 월평균소득이 전년도 도시근로자 1인 가구 월평균소득의 100% 이하',
        location: {
          precision: 'COORDS',
          pageIndex: 2,
          highlights: [[0.058, 0.6997, 0.944, 0.8734]],
        },
        openAction: 'PDF_VIEWER',
        focusText: '본인의 월평균소득이 전년도 도시근로자 1인 가구 월평균소득의 100% 이하',
      },
      {
        // 가짜 값: 샘플에 없는 조항이라 PDF 4쪽에서 잰 글자 묶음 좌표를 썼다.
        evidenceId: 'mock-p4-income-formula',
        role: 'BODY',
        document: NOTICE_DOCUMENT,
        pageLabel: '4',
        sectionLabel: '소득 산정',
        quote: '소득 = 근로소득 + 사업소득 + 재산소득 + 기타소득',
        location: {
          precision: 'COORDS',
          pageIndex: 3,
          highlights: [[0.0756, 0.0957, 0.8043, 0.1314]],
        },
        openAction: 'PDF_VIEWER',
        focusText: '소득 = 근로소득 + 사업소득 + 재산소득 + 기타소득',
      },
    ]),
    summary: {
      title: '소득 기준과 산정 범위를 함께 확인해요.',
      description: '판정에 적용한 근거 2개예요.',
    },
  },

  // `525:674` 원문 뷰어 · 표 전체 강조. 행 좌표를 못 맞춘 경우(boxSource TABLE)라 표 상자 + 'N행'.
  // 공고 확인 필요 신청 구분(A8).
  'TRACK:track-other': listEvidence([
    {
      evidenceId: 'C-b40127b8-0031-row4',
      role: 'BODY',
      document: NOTICE_DOCUMENT,
      pageLabel: '3',
      sectionLabel: '소득·자산 기준표',
      // 실제 추출처럼 표를 마크다운 표로 담는다. 시트에는 표 안내 문구로 보인다.
      quote:
        '3순위 소득·자산 기준\n| 순위 | 소득기준 | 자산기준 |\n| --- | --- | --- |\n| 3순위 | 월 4,576,036원 이하 | 총자산 25,100만 원 이하 |',
      location: {
        precision: 'TABLE_ROW',
        pageIndex: 2,
        table: {
          tableIndex: 1,
          rowIndex: 4,
          box: [0.058, 0.6997, 0.944, 0.8734],
          boxSource: 'TABLE',
        },
      },
      openAction: 'PDF_VIEWER',
    },
  ]),

  // `533:1023` 원문 위치 미확인, `700:703` Q&A 근거 원문 뷰어. 확인 필요 공통 조건.
  'CONDITION:R-contract-history': listEvidence([
    {
      evidenceId: 'C-52279bd5-0005',
      role: 'ANNEX',
      document: NOTICE_DOCUMENT,
      pageLabel: '3',
      sectionLabel: '첨부 Q&A 참조 안내 (Q&A 파일 미제공)',
      quote:
        '입주자격 검증 시 부모의 범위는 입주자모집공고문에 함께 첨부된 Q&A Ⅰ-1 참조하시기 바랍니다.',
      location: null,
      openAction: 'PDF_VIEWER',
      referenceLocation: {
        pageIndex: 2,
        box: [0.0615, 0.8777, 0.9435, 0.933],
        focusText:
          '입주자격 검증 시 부모의 범위는 입주자모집공고문에 함께 첨부된 Q&A Ⅰ-1 참조하시기 바랍니다.',
      },
    },
  ]),

  // 근거 없음: 판정에 쓴 근거를 찾지 못한 대상. 해당 없음 공통 조건.
  'CONDITION:R-single-parent': listEvidence([]),

  // `525:752` 위치 단계 3 · 쪽만 알 때 → 쪽 + 원문 카드. 가짜 값: 같은 공고의 일정표 쪽.
  // 순위 근거(보이는 순위 조건이 없을 때만 링크가 보인다).
  RANK: listEvidence([
    {
      evidenceId: 'mock-p5-schedule',
      role: 'BODY',
      document: NOTICE_DOCUMENT,
      pageLabel: '5',
      sectionLabel: '공급일정',
      quote: '대상자 서류제출 10.27(화) ~ 10.28(수) (10:00~16:00)',
      location: { precision: 'PAGE', pageIndex: 4 },
      openAction: 'PDF_VIEWER',
    },
  ]),

  // `525:752` 위치 단계 5 · 엑셀 첨부 → 행 카드 + 내려받기. 가짜 값.
  // 개발 시나리오 「소득 초과」의 미충족 소득 조건.
  'CONDITION:R-income': listEvidence([
    {
      evidenceId: 'mock-house-row-14',
      role: 'ANNEX',
      document: HOUSE_LIST_DOCUMENT,
      pageLabel: null,
      sectionLabel: null,
      quote: '단지: 제주 노형동 A; 전용면적: 26.5㎡; 보증금 / 월임대료: 100만 원 / 11만 원',
      location: {
        precision: 'SHEET_ROW',
        sheet: {
          sheetName: '공급주택',
          rowIndex: 14,
          rowText: '단지: 제주 노형동 A; 전용면적: 26.5㎡; 보증금 / 월임대료: 100만 원 / 11만 원',
        },
      },
      openAction: 'DOWNLOAD',
    },
  ]),

  // `525:752` 위치 단계 6 · 이전 버전 근거 → 이전 공고 PDF + '이전 공고 기준'. 가짜 값: 같은 PDF를 이전 판으로 본다.
  'POINTS_ITEM:residence': { noticeDate: '2026-09-18', isPreviousNotice: true, items: [AGE_ITEM] },

  // 파일 접근 오류: 서버가 받지 못한 PDF. 시트는 쪽만 아는 근거(쪽 + 원문 카드)로 보인다.
  'POINTS_ITEM:income': listEvidence([
    {
      evidenceId: 'mock-uncollected-points',
      role: 'BODY',
      document: UNCOLLECTED_DOCUMENT,
      pageLabel: '2',
      sectionLabel: '가점 기준',
      quote:
        '해당 세대의 월평균소득이 전년도 도시근로자 가구원수별 월평균소득의 50% 이하인 경우 3점',
      location: { precision: 'PAGE', pageIndex: 1 },
      openAction: 'PDF_VIEWER',
    },
  ]),

  // 주택 상세 임대조건(A8 RENT_CONDITION). 쪽을 모르는 근거(BE가 pageIndex null로 줌) + 마크다운 표 인용.
  // 다산 36A 행에서 보인다. 다른 임대조건 행은 아래 기본 근거.
  'RENT_CONDITION:rc-dasan-36a': listEvidence([
    {
      evidenceId: 'mock-rent-36a',
      role: 'BODY',
      document: NOTICE_DOCUMENT,
      pageLabel: null,
      sectionLabel: '공급 대상 및 임대 조건',
      quote:
        '■ 임대조건\n| 주택형 | 임대보증금 | 월임대료 |\n| --- | --- | --- |\n| 36A | 32,000,000원 | 160,000원 |',
      location: { precision: 'PAGE', pageIndex: null },
      openAction: 'PDF_VIEWER',
    },
  ]),
};

// 가짜 값: 없는 파일. A9가 404 FILE_NOT_FOUND를 내 「파일을 찾을 수 없어요」를 본다(/documents/DOC-mock-missing).
const MISSING_FILE_ID = 'DOC-mock-missing';

// 근거 조회 실패: 이 대상은 네트워크 오류를 낸다. 일반공급 청년 경로의 청약통장 가점 항목에서 보인다.
const FAILING_SUBJECT_KEY = 'POINTS_ITEM:subscription';

/** A7·A8 mock. 대상마다 근거 모양이 다르다. */
export function findMockEvidences(
  subjectType: EvidenceSubjectType,
  subjectId: string | undefined,
): EvidenceList {
  const key = subjectId ? `${subjectType}:${subjectId}` : subjectType;
  if (key === FAILING_SUBJECT_KEY) {
    throw new ApiError(0, 'NETWORK_ERROR', '서버에 연결하지 못했어요.');
  }
  return (
    MOCK_EVIDENCES[key] ??
    // 임대조건 행·보증금 전환 규칙은 표 근거, 그 밖에는 나이 조항을 기본으로 준다.
    (subjectType === 'RENT_CONDITION' || subjectType === 'CONVERSION_RULE'
      ? MOCK_EVIDENCES['TRACK:track-other']
      : undefined) ??
    (subjectType === 'DUPLICATE_RESTRICTION'
      ? listEvidence([DUPLICATE_RESTRICTION_ITEM])
      : undefined) ??
    listEvidence([AGE_ITEM])
  );
}

/**
 * A9 mock 중 근거 화면이 쓰는 파일. 공고문은 앱에 넣은 제주 PDF의 주소를 서명 URL 대신 준다.
 * 그래서 mock 모드에서도 「주소를 받아 → 파일을 받아 → 뷰어에 넘기는」 실제 코드가 돈다.
 * 그 밖의 파일은 undefined를 돌려 공고 정보 탭 mock(features/noticeDetail/mocks)에 넘긴다.
 */
export async function findMockEvidenceFileAccess(
  fileId: string,
): Promise<FileAccessResponse | undefined> {
  if (fileId === NOTICE_DOCUMENT.fileId) {
    const asset = Asset.fromModule(require('@/assets/mock/jeju-youth-purchase-notice.pdf'));
    await asset.downloadAsync();
    return {
      fileId,
      openAction: 'PDF_VIEWER',
      available: true,
      url: asset.localUri ?? asset.uri,
      expiresAt: null,
      unavailableReason: null,
      sourceUrl: LH_SOURCE_URL,
    };
  }
  if (fileId === MISSING_FILE_ID) {
    throw new ApiError(404, 'FILE_NOT_FOUND', '파일이 없습니다.');
  }
  if (fileId === UNCOLLECTED_DOCUMENT.fileId) {
    return {
      fileId,
      openAction: 'PDF_VIEWER',
      available: false,
      url: null,
      expiresAt: null,
      unavailableReason: 'NOT_COLLECTED',
      sourceUrl: LH_SOURCE_URL,
    };
  }
  return undefined;
}
