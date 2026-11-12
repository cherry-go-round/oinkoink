package com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response;

import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.notice.document.application.dto.response.NoticeFilesResponse.FileItem;
import com.oinkoink.domain.notice.document.application.dto.response.NoticeFilesResponse.OriginalFile;

/**
 * 서류 하나의 발급 기준 상세(B21, 10-1a·10-1b). 공고에 적힌 값만 내리고, 없는 값은 null이다. 일반 안내로 채우지 않는다.
 *
 * @param sourceUrl 공고 원문 주소
 * @param issuer 발급처
 * @param onlineIssue 온라인 발급 안내
 * @param fillRules 작성 요령
 * @param submitMethods 제출 방법
 * @param issueNotes 발급 유의사항
 * @param leadTimeNote 발급 소요 안내
 * @param disqualifyNotes 실격 사유 경고
 * @param evidenceClauseIds 원문 근거 조항 id
 * @param formFile 추출이 연결한 양식 파일. 연결이 없거나 기록의 공고 버전에 없는 문서면 null
 */
public record DocumentDetailResponse(
    String requirementId,
    DocumentStage stage,
    String name,
    List<String> acquireTypes,
    boolean myMyAvailable,
    @Nullable String sourceUrl,
    @Nullable String issuer,
    IssueCriteriaView issueCriteria,
    @Nullable String onlineIssue,
    @Nullable String fillRules,
    @Nullable String submitMethods,
    @Nullable String issueNotes,
    @Nullable String leadTimeNote,
    @Nullable String disqualifyNotes,
    List<String> evidenceClauseIds,
    @Nullable FormFile formFile) {

    /**
     * 발급 기준.
     *
     * @param anchor 기준 사건 {@code NOTICE_DATE}·{@code APPLY_DATE}·{@code SUBMIT_DATE}. 공고에 없으면 null
     * @param windowKind {@code AFTER}·{@code WITHIN_DAYS}. 공고에 없으면 null
     * @param days {@code WITHIN_DAYS}의 일수
     * @param issuedFrom 이날 이후 발급분이어야 한다. 공고일 기준 「이후」이고 기준일을 알 때만 있다
     * @param text 「2026.09.30 이후 발급분」처럼 화면에 그대로 보일 문구
     * @param missing 발급 기준을 공고에서 찾지 못했는지. true면 날짜를 만들지 않고 공급기관 확인을 안내한다
     */
    public record IssueCriteriaView(
        @Nullable String anchor,
        @Nullable String windowKind,
        @Nullable Integer days,
        @Nullable LocalDate issuedFrom,
        String text,
        boolean missing) {
    }

    /**
     * 서류 양식 파일. A10 {@code files[]} 한 줄과 같은 칸에 시작 쪽을 더했다. FE는 {@code fileId}로 A9를 불러 연다.
     *
     * @param openAction PDF_VIEWER·DOWNLOAD·EXTERNAL_LINK
     * @param originalFile 보기용 PDF로 바꾼 문서의 원본. 바꾸지 않았으면 null
     * @param pageFrom 공고문 안 양식의 시작 쪽(1부터). 별도 첨부 양식이면 null
     */
    public record FormFile(
        String fileId,
        String kind,
        String format,
        @Nullable String categoryLabel,
        String fileName,
        String openAction,
        String sourceUrl,
        @Nullable OriginalFile originalFile,
        @Nullable Integer pageFrom) {

        public static FormFile of(FileItem file, @Nullable Integer pageFrom) {
            return new FormFile(file.fileId(), file.kind(), file.format(), file.categoryLabel(), file.fileName(),
                file.openAction(), file.sourceUrl(), file.originalFile(), pageFrom);
        }
    }
}
