package com.oinkoink.domain.notice.application;

import java.util.List;
import java.util.Optional;

import org.springframework.stereotype.Service;

import com.oinkoink.domain.notice.application.FileUrlSigner.SignedUrl;
import com.oinkoink.domain.notice.application.NoticeEvidenceQueryRepository.NoticeFile;
import com.oinkoink.domain.notice.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.application.dto.response.FileAccessResponse;
import com.oinkoink.domain.notice.application.dto.response.NoticeFilesResponse;
import com.oinkoink.domain.notice.application.dto.response.NoticeFilesResponse.FileItem;
import com.oinkoink.domain.notice.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.domain.notice.application.exception.NoticeFileNotFoundException;

/**
 * 공고 첨부 목록(A10)과 파일 열기(A9, -301). 판정 미지원·분석 실패 공고도 목록을 준다.
 */
@Service
public class NoticeFileService {

    private final NoticeQueryRepository noticeQuery;
    private final NoticeEvidenceQueryRepository evidenceQuery;
    private final FileUrlSigner fileUrlSigner;

    public NoticeFileService(NoticeQueryRepository noticeQuery, NoticeEvidenceQueryRepository evidenceQuery,
        FileUrlSigner fileUrlSigner) {
        this.noticeQuery = noticeQuery;
        this.evidenceQuery = evidenceQuery;
        this.fileUrlSigner = fileUrlSigner;
    }

    /**
     * A10. 현재 공고 버전의 문서를 기관 첨부 순서대로.
     *
     * @throws NoticeDetailNotFoundException 없는 공고
     */
    public NoticeFilesResponse getFiles(String noticeId) {
        NoticeVersion version = noticeQuery.findCurrentVersion(noticeId)
            .orElseThrow(() -> new NoticeDetailNotFoundException(noticeId));
        List<FileItem> files = evidenceQuery.findFiles(version.noticeVersionId()).stream()
            .map(file -> new FileItem(
                file.fileId(),
                file.kind(),
                file.format(),
                file.categoryLabel(),
                file.fileName(),
                openAction(file),
                file.sourceUrl(),
                null))
            .toList();
        return new NoticeFilesResponse(noticeId, version.noticeDate(), files);
    }

    /**
     * A9. 받아 둔 파일이면 서명 주소를 만든다. 못 열면 기관 원문 주소와 까닭을 준다.
     *
     * @throws NoticeFileNotFoundException 없는 문서 id
     */
    public FileAccessResponse getFileAccess(String fileId) {
        NoticeFile file = evidenceQuery.findFile(fileId).orElseThrow(() -> new NoticeFileNotFoundException(fileId));
        String objectKey = file.objectKey();
        if (objectKey == null) {
            return unavailable(file, "NOT_COLLECTED");
        }
        Optional<SignedUrl> signed = fileUrlSigner.sign(objectKey);
        if (signed.isEmpty()) {
            return unavailable(file, "SIGNING_UNAVAILABLE");
        }
        return new FileAccessResponse(fileId, openAction(file), true, signed.get().url(), signed.get().expiresAt(),
            null, file.sourceUrl());
    }

    /**
     * 명세 A10 {@code openAction}: 받은 PDF는 앱 뷰어, 받은 다른 형식은 내려받기, 받지 않았으면 기관 원문.
     */
    static String openAction(NoticeFile file) {
        if (file.objectKey() == null) {
            return "EXTERNAL_LINK";
        }
        return "PDF".equals(file.format()) ? "PDF_VIEWER" : "DOWNLOAD";
    }

    private static FileAccessResponse unavailable(NoticeFile file, String reason) {
        return new FileAccessResponse(file.fileId(), openAction(file), false, null, null, reason, file.sourceUrl());
    }
}
