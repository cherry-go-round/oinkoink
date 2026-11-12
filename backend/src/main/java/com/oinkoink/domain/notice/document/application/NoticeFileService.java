package com.oinkoink.domain.notice.document.application;

import java.net.URI;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeFloorPlansResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeFloorPlansResponse.FloorPlanItem;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.domain.notice.document.application.FileUrlSigner.SignedUrl;
import com.oinkoink.domain.notice.document.application.NoticeEvidenceQueryRepository.NoticeFile;
import com.oinkoink.domain.notice.document.application.NoticeEvidenceQueryRepository.NoticeFloorPlan;
import com.oinkoink.domain.notice.document.application.dto.response.FileAccessResponse;
import com.oinkoink.domain.notice.document.application.dto.response.NoticeFilesResponse;
import com.oinkoink.domain.notice.document.application.dto.response.NoticeFilesResponse.FileItem;
import com.oinkoink.domain.notice.document.application.dto.response.NoticeFilesResponse.OriginalFile;
import com.oinkoink.domain.notice.document.application.exception.NoticeFileNotFoundException;

/**
 * 공고 첨부 목록(A10)과 파일 열기(A9, -301). 판정 미지원·분석 실패 공고도 목록을 준다.
 *
 * <p>HWP·HWPX를 바꾼 보기용 PDF가 있으면(-523) 문서 id는 그 PDF를 열고, 원본은 {@code <문서 id>-original}로
 * 내려받는다(A10 {@code originalFile}).
 */
@Service
public class NoticeFileService {

    /** 보기용 PDF가 있는 문서의 원본 파일 id 접미사. 문서 id({@code DOC-…})와 겹치지 않는다. */
    static final String ORIGINAL_SUFFIX = "-original";

    /** 평면도 원문 주소의 호스트 → 화면에 적는 출처 이름(-628). 없는 호스트는 호스트 그대로 쓴다. */
    private static final Map<String, String> FLOOR_PLAN_SOURCES = Map.of(
        "apply.lh.or.kr", "LH청약플러스",
        "apply.gh.or.kr", "GH주택청약센터",
        "apply-cdn.gh.or.kr", "GH주택청약센터",
        "www.myhome.go.kr", "마이홈포털",
        "www.i-sh.co.kr", "SH주택정보");

    private final NoticeQueryRepository noticeQueryRepository;
    private final NoticeEvidenceQueryRepository evidenceQueryRepository;
    private final FileUrlSigner fileUrlSigner;

    public NoticeFileService(NoticeQueryRepository noticeQueryRepository,
        NoticeEvidenceQueryRepository evidenceQueryRepository, FileUrlSigner fileUrlSigner) {
        this.noticeQueryRepository = noticeQueryRepository;
        this.evidenceQueryRepository = evidenceQueryRepository;
        this.fileUrlSigner = fileUrlSigner;
    }

    /**
     * A10. 현재 공고 버전의 문서를 기관 첨부 순서대로.
     *
     * @throws NoticeDetailNotFoundException 없는 공고
     */
    public NoticeFilesResponse getFiles(String noticeId) {
        NoticeVersion version = noticeQueryRepository.findCurrentVersion(noticeId)
            .orElseThrow(() -> new NoticeDetailNotFoundException(noticeId));
        List<FileItem> files = evidenceQueryRepository.findFiles(version.noticeVersionId()).stream()
            .map(NoticeFileService::toFileItem)
            .toList();
        return new NoticeFilesResponse(noticeId, version.noticeDate(), files);
    }

    /**
     * A30. 현재 공고 버전의 평면도 이미지(-623). 받은 이미지는 A9와 같은 서명 주소를 붙인다.
     *
     * @throws NoticeDetailNotFoundException 없는 공고
     */
    public NoticeFloorPlansResponse getFloorPlans(String noticeId) {
        NoticeVersion version = noticeQueryRepository.findCurrentVersion(noticeId)
            .orElseThrow(() -> new NoticeDetailNotFoundException(noticeId));
        List<FloorPlanItem> floorPlans = evidenceQueryRepository.findFloorPlans(version.noticeVersionId())
            .stream()
            .map(this::toFloorPlanItem)
            .toList();
        return new NoticeFloorPlansResponse(noticeId, floorPlans);
    }

    /**
     * 공고 버전 하나에 있는 문서 하나를 A10 한 줄로. 서류 양식(B21 {@code formFile})이 A10과 같은 모양으로 쓴다.
     * 다른 버전에만 있는 문서는 열지 않도록 빈 값을 준다.
     */
    public Optional<FileItem> findFile(long noticeVersionId, String fileId) {
        return evidenceQueryRepository.findFiles(noticeVersionId).stream()
            .filter(file -> file.fileId().equals(fileId))
            .findFirst()
            .map(NoticeFileService::toFileItem);
    }

    /**
     * A9. 받아 둔 파일이면 서명 주소를 만든다. 못 열면 기관 원문 주소와 까닭을 준다.
     *
     * @throws NoticeFileNotFoundException 없는 문서 id
     */
    public FileAccessResponse getFileAccess(String fileId) {
        boolean original = fileId.endsWith(ORIGINAL_SUFFIX);
        String documentId = original ? fileId.substring(0, fileId.length() - ORIGINAL_SUFFIX.length()) : fileId;
        NoticeFile file = evidenceQueryRepository.findFile(documentId)
            .filter(found -> !original || found.convertedKey() != null)
            .orElseThrow(() -> new NoticeFileNotFoundException(fileId));
        String openAction = original ? "DOWNLOAD" : openAction(file);
        String objectKey = original ? file.objectKey() : file.viewerKey();
        if (objectKey == null) {
            return unavailable(fileId, openAction, file, "NOT_COLLECTED");
        }
        Optional<SignedUrl> signed = fileUrlSigner.sign(objectKey);
        if (signed.isEmpty()) {
            return unavailable(fileId, openAction, file, "SIGNING_UNAVAILABLE");
        }
        return new FileAccessResponse(fileId, openAction, true, signed.get().url(), signed.get().expiresAt(),
            null, file.sourceUrl());
    }

    private FloorPlanItem toFloorPlanItem(NoticeFloorPlan plan) {
        Optional<SignedUrl> signed = plan.objectKey() == null
            ? Optional.empty()
            : fileUrlSigner.sign(plan.objectKey());
        return new FloorPlanItem(plan.fileId(), plan.houseType(), plan.complexName(), plan.fileName(),
            findSourceName(plan.sourceUrl()), plan.sourceUrl(), signed.map(SignedUrl::url).orElse(null),
            signed.map(SignedUrl::expiresAt).orElse(null));
    }

    /**
     * 원문 주소의 호스트로 출처 이름을 정한다. 주소를 읽지 못하면 원문 주소 그대로 둔다.
     */
    static String findSourceName(String sourceUrl) {
        String host;
        try {
            host = URI.create(sourceUrl).getHost();
        } catch (IllegalArgumentException e) {
            return sourceUrl;
        }
        return host == null ? sourceUrl : FLOOR_PLAN_SOURCES.getOrDefault(host, host);
    }

    private static FileItem toFileItem(NoticeFile file) {
        return new FileItem(
            file.fileId(),
            file.kind(),
            file.viewerFormat(),
            file.categoryLabel(),
            file.fileName(),
            openAction(file),
            file.sourceUrl(),
            originalFile(file));
    }

    /**
     * 명세 A10 {@code openAction}: 받은 PDF는 앱 뷰어, 받은 다른 형식은 내려받기, 받지 않았으면 기관 원문.
     */
    static String openAction(NoticeFile file) {
        if (file.objectKey() == null) {
            return "EXTERNAL_LINK";
        }
        return "PDF".equals(file.viewerFormat()) ? "PDF_VIEWER" : "DOWNLOAD";
    }

    /**
     * 명세 A10 {@code originalFile}: 보기용 PDF로 바꾼 문서의 원본(내려받기). 바꾸지 않았으면 null.
     */
    private static @Nullable OriginalFile originalFile(NoticeFile file) {
        if (file.convertedKey() == null) {
            return null;
        }
        return new OriginalFile(file.fileId() + ORIGINAL_SUFFIX, file.format(), "DOWNLOAD", file.sourceUrl());
    }

    private static FileAccessResponse unavailable(String fileId, String openAction, NoticeFile file, String reason) {
        return new FileAccessResponse(fileId, openAction, false, null, null, reason, file.sourceUrl());
    }
}
