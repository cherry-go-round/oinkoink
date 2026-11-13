import { fireEvent, render, screen } from '@testing-library/react-native';

import { findMockNoticeFiles, findMockSummary } from '../../mocks';
import type { NoticeFile, NoticeInfo } from '../../types';
import { NoticeInfoTab } from './NoticeInfoTab';

// mock 제주 공고 첨부: 공고문 PDF(원본 HWP는 기관 원문) · 주택목록 XLSX · 양식 HWP · 카탈로그(기타, 안 보임)
function createInfo(
  overrides: { files?: NoticeFile[]; applyUrl?: string | null } = {},
): NoticeInfo {
  const files = findMockNoticeFiles('N-1');
  const summary = findMockSummary('N-1');
  return {
    summary:
      overrides.applyUrl === undefined ? summary : { ...summary, applyUrl: overrides.applyUrl },
    files: overrides.files ? { ...files, files: overrides.files } : files,
  };
}

function renderTab(info: NoticeInfo = createInfo()) {
  const handlers = { onFileDownload: jest.fn(), onLinkOpen: jest.fn() };
  render(<NoticeInfoTab info={info} {...handlers} />);
  return handlers;
}

describe('NoticeInfoTab', () => {
  it('정정 내역·「공식 신청 페이지」·「현재 버전」 없이 「기관 공고 페이지」와 공급기관 홈페이지를 둔다', () => {
    const { onLinkOpen } = renderTab();

    expect(screen.queryByText('정정 내역')).toBeNull();
    expect(screen.queryByText('공식 신청 페이지')).toBeNull();
    expect(screen.queryByText(/현재 버전/)).toBeNull();
    fireEvent.press(screen.getByText('기관 공고 페이지'));
    expect(onLinkOpen).toHaveBeenCalledWith(findMockSummary('N-1').applyUrl);
    expect(screen.getByText('공급기관 홈페이지')).toBeTruthy();
  });

  it('기관 게시글 주소가 없으면 「기관 공고 페이지」 줄을 뺀다', () => {
    renderTab(createInfo({ applyUrl: null }));

    expect(screen.queryByText('기관 공고 페이지')).toBeNull();
  });

  it('형식이 둘인 공고문은 「공고문 받기」 창에서 고른 형식을 받고 창을 닫는다', () => {
    const { onFileDownload } = renderTab();
    const notice = findMockNoticeFiles('N-1').files[0];

    expect(screen.getByText('PDF · HWP')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('공고문 받기'));
    expect(onFileDownload).not.toHaveBeenCalled();
    expect(screen.getByRole('header', { name: '공고문 받기' })).toBeTruthy();

    fireEvent.press(screen.getByLabelText('공고문 HWP 받기'));
    expect(onFileDownload).toHaveBeenLastCalledWith(notice.originalFile);
    expect(screen.queryByLabelText('공고문 PDF 받기')).toBeNull();

    fireEvent.press(screen.getByLabelText('공고문 받기'));
    fireEvent.press(screen.getByLabelText('공고문 PDF 받기'));
    expect(onFileDownload).toHaveBeenLastCalledWith(notice);
  });

  it('따로 온 공고문 PDF·HWPX(실서버 LH 모양)도 한 줄로 보이고, HWPX를 고르면 기관 파일을 받는다(-768)', () => {
    const pdf: NoticeFile = {
      fileId: 'DOC-e45ec6cb0e0cfe9d',
      kind: 'NOTICE',
      format: 'PDF',
      categoryLabel: '공고문(PDF)',
      fileName: '공고문(광주하남1).pdf',
      openAction: 'PDF_VIEWER',
      sourceUrl: 'https://apply.lh.or.kr/lhapply/lhFile.do?fileid=69173002',
      originalFile: null,
    };
    const hwpx: NoticeFile = {
      ...pdf,
      fileId: 'DOC-URL-c7d094211281',
      format: 'HWPX',
      categoryLabel: '공고문(hwp)',
      fileName: '공고문(광주하남1).hwpx',
      openAction: 'EXTERNAL_LINK',
      sourceUrl: 'https://apply.lh.or.kr/lhapply/lhFile.do?fileid=69173001',
    };
    const { onFileDownload } = renderTab(createInfo({ files: [pdf, hwpx] }));

    expect(screen.getByText('PDF · HWPX')).toBeTruthy();
    expect(screen.queryByText('공고문 HWPX')).toBeNull();
    expect(screen.queryByText(/기관 사이트에서 열기/)).toBeNull();
    fireEvent.press(screen.getByLabelText('공고문 받기'));
    fireEvent.press(screen.getByLabelText('공고문 HWPX 받기'));
    expect(onFileDownload).toHaveBeenLastCalledWith({
      fileId: hwpx.fileId,
      format: 'HWPX',
      openAction: 'EXTERNAL_LINK',
      sourceUrl: hwpx.sourceUrl,
    });
  });

  it('형식이 하나인 공고문은 창 없이 바로 받는다', () => {
    const notice = { ...findMockNoticeFiles('N-1').files[0], originalFile: null };
    const { onFileDownload } = renderTab(createInfo({ files: [notice] }));

    expect(screen.getByText('PDF')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('공고문 받기'));
    expect(onFileDownload).toHaveBeenCalledWith(notice);
    expect(screen.queryByLabelText('공고문 PDF 받기')).toBeNull();
  });

  it('받는 첨부와 제출 양식은 바로 받고, 기타 첨부(카탈로그)와 「필수」 배지는 없다', () => {
    const { onFileDownload } = renderTab();
    const [, houseList, form] = findMockNoticeFiles('N-1').files;

    fireEvent.press(screen.getByLabelText('주택목록 받기'));
    expect(onFileDownload).toHaveBeenLastCalledWith(houseList);
    fireEvent.press(screen.getByLabelText('1. 제출서류_양식 받기'));
    expect(onFileDownload).toHaveBeenLastCalledWith({
      fileId: form.fileId,
      openAction: 'DOWNLOAD',
      sourceUrl: form.sourceUrl,
    });
    expect(screen.queryByText('단지카탈로그')).toBeNull();
    expect(screen.getByText('제출 양식')).toBeTruthy();
    expect(screen.getByText('1개')).toBeTruthy();
    expect(screen.queryByText('필수')).toBeNull();
  });
});
