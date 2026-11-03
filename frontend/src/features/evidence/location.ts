// 근거 위치를 화면에 어떻게 보여 줄지 정하는 순수 함수. Figma `525:752` "근거 위치 단계"를 따른다.

import type { BadgeTone } from '@/components/Badge';
import type { PdfHighlight } from '@/utils/pdfViewerHtml';

import type { ConditionResult, DocumentKind, EvidenceItem } from './types';

/**
 * 위치 단계. 위치를 정확히 알수록 앞 단계다.
 * highlight: 좌표 → 형광펜 / table: 표·상자 → 상자 + N행 / page: 쪽만 → 쪽 + 원문 카드
 * unknown: 위치 모름 → 원문 + 위치 미확인 / sheetRow: 엑셀 행 → 행 카드 + 내려받기
 */
export type EvidenceDisplayMode = 'highlight' | 'table' | 'page' | 'unknown' | 'sheetRow';

export function getEvidenceDisplayMode(item: EvidenceItem): EvidenceDisplayMode {
  const { location } = item;
  if (!location) {
    return 'unknown';
  }
  if (location.precision === 'SHEET_ROW') {
    return 'sheetRow';
  }
  // 쪽을 모르면 위치를 모르는 것과 같다. 표 상자가 없으면 쪽만 안다.
  if (location.pageIndex === null) {
    return 'unknown';
  }
  if (location.precision === 'COORDS') {
    return 'highlight';
  }
  if (location.precision === 'TABLE_ROW') {
    return location.table.box ? 'table' : 'page';
  }
  return 'page';
}

/** 원문 뷰어로 열 수 있는 근거인지. 엑셀 행 근거는 뷰어 대신 카드와 내려받기로 보여 준다. */
export function canOpenInViewer(item: EvidenceItem): boolean {
  return item.document.format === 'PDF' && item.openAction === 'PDF_VIEWER';
}

/**
 * 원문 뷰어가 처음 보여 줄 쪽과 형광펜. 위치를 모르면 참조 문장, 그것도 없으면 첫 쪽.
 * 칠할 문구(focusText)가 없으면 조항 상자를 칠한다.
 */
export function getViewerTarget(item: EvidenceItem): {
  pageIndex: number;
  highlight: PdfHighlight | null;
} {
  const location = item.location;
  const focusText = item.focusText ?? null;
  // 쪽을 모르는 위치(BE가 null로 줌)는 위치를 모르는 것처럼 참조 문장·첫 쪽으로 간다.
  const pageIndex = location && location.precision !== 'SHEET_ROW' ? location.pageIndex : null;
  if (location && pageIndex !== null) {
    if (location.precision === 'COORDS' && location.highlights.length > 0) {
      return {
        pageIndex,
        highlight: { pageIndex, boxes: location.highlights, focusText, label: null },
      };
    }
    if (location.precision === 'TABLE_ROW' && location.table.box) {
      const { table } = location;
      return {
        pageIndex,
        highlight: {
          pageIndex,
          boxes: [location.table.box],
          focusText,
          // 행 상자를 못 맞춰 표 전체를 칠할 때만 몇 번째 행인지 붙인다.
          label:
            table.boxSource === 'TABLE' && table.rowIndex !== null ? `${table.rowIndex}행` : null,
        },
      };
    }
    // 표 상자가 없거나 쪽만 아는 근거는 그 쪽만 연다.
    return { pageIndex, highlight: null };
  }
  if (item.referenceLocation) {
    const reference = item.referenceLocation;
    return {
      pageIndex: reference.pageIndex,
      highlight: {
        pageIndex: reference.pageIndex,
        boxes: [reference.box],
        focusText: reference.focusText,
        label: null,
      },
    };
  }
  return { pageIndex: 0, highlight: null };
}

/** 문서 종류 → 화면 이름. 서버는 종류 코드만 주고 이름은 FE가 붙인다. */
const DOCUMENT_KIND_LABELS: Record<DocumentKind, string> = {
  NOTICE: '공고문',
  APPENDIX: '별표',
  QNA: 'Q&A',
  CHANGE_NOTE: '변경 안내',
  HOUSE_LIST: '주택목록',
  FORM: '양식',
  OTHER: '첨부파일',
};

/** 원문 인용 카드 머리. '공고문 3쪽 · 입주자격'. */
export function getEvidenceSourceLabel(item: EvidenceItem): string {
  const kindLabel = DOCUMENT_KIND_LABELS[item.document.kind];
  const documentLabel = item.pageLabel ? `${kindLabel} ${item.pageLabel}쪽` : kindLabel;
  return item.sectionLabel ? `${documentLabel} · ${item.sectionLabel}` : documentLabel;
}

/** 마크다운 표 한 줄('| 칸 | 칸 |'). 추출은 표를 이 모양으로 조항 원문에 담는다. */
function isMarkdownTableLine(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.length > 1 && trimmed.startsWith('|') && trimmed.endsWith('|');
}

/** 인용문 한 덩어리. isTable이면 마크다운 표 자리라 안내 문구로 바꿔 보여 준다. */
export interface EvidenceQuotePart {
  text: string;
  isTable: boolean;
}

/**
 * 인용문을 문장 덩어리와 표 자리로 나눈다. 마크다운 표는 시트에서 읽기 어려워
 * 안내 문구로 바꾸고(표는 원문 뷰어의 형광펜으로 본다), 표 앞뒤 문장은 그대로 둔다.
 */
export function splitEvidenceQuote(quote: string): EvidenceQuotePart[] {
  const parts: EvidenceQuotePart[] = [];
  quote.split('\n').forEach((line) => {
    const isTable = isMarkdownTableLine(line);
    const last = parts[parts.length - 1];
    if (last && last.isTable === isTable) {
      if (!isTable) {
        last.text = `${last.text}\n${line}`;
      }
      return;
    }
    parts.push({ text: isTable ? '표로 된 내용이에요. 공고문에서 확인해 주세요.' : line, isTable });
  });
  return parts
    .map((part) => ({ ...part, text: part.text.trim() }))
    .filter((part) => part.text !== '');
}

/** 엑셀 행 "머리글: 값; 머리글: 값"을 카드 줄로 나눈다. */
export function splitSheetRowText(rowText: string): { header: string; value: string }[] {
  return rowText
    .split(';')
    .map((cell) => cell.trim())
    .filter((cell) => cell !== '')
    .map((cell) => {
      const separatorIndex = cell.indexOf(':');
      if (separatorIndex === -1) {
        return { header: '', value: cell };
      }
      return {
        header: cell.slice(0, separatorIndex).trim(),
        value: cell.slice(separatorIndex + 1).trim(),
      };
    });
}

const RESULT_BADGES: Record<ConditionResult, { label: string; tone: BadgeTone }> = {
  MET: { label: '충족', tone: 'success' },
  NOT_MET: { label: '미충족', tone: 'error' },
  NEEDS_INPUT: { label: '정보 입력 필요', tone: 'info' },
  NEEDS_REVIEW: { label: '확인 필요', tone: 'info' },
  NOT_APPLICABLE: { label: '해당 없음', tone: 'neutral' },
};

export function getResultBadge(result: ConditionResult) {
  return RESULT_BADGES[result];
}
