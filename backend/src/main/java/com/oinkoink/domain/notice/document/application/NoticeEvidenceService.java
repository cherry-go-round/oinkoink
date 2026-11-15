package com.oinkoink.domain.notice.document.application;

import java.util.List;
import java.util.Map;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.domain.notice.document.application.NoticeEvidenceQueryRepository.EvidenceClause;
import com.oinkoink.domain.notice.document.application.NoticeEvidenceQueryRepository.Locator;
import com.oinkoink.domain.notice.document.application.NoticeEvidenceQueryRepository.NoticeFile;
import com.oinkoink.domain.notice.document.application.dto.response.EvidencesResponse;
import com.oinkoink.domain.notice.document.application.dto.response.EvidencesResponse.Document;
import com.oinkoink.domain.notice.document.application.dto.response.EvidencesResponse.Item;
import com.oinkoink.domain.notice.document.application.dto.response.EvidencesResponse.Location;
import com.oinkoink.domain.notice.document.application.dto.response.EvidencesResponse.Sheet;
import com.oinkoink.domain.notice.document.application.dto.response.EvidencesResponse.Table;
import com.oinkoink.domain.notice.document.application.exception.EvidenceSubjectNotFoundException;
import com.oinkoink.domain.notice.document.application.exception.InvalidEvidenceSubjectException;

/**
 * 근거 조항을 명세 A7 / A8 공통 모양으로 조립한다(-301). A8(공고 근거)은 여기서, A7(내 판정 근거)은 판정 모듈이
 * 판정 기록에서 근거 id를 고른 뒤 {@link #createEvidences}를 부른다.
 */
@Service
public class NoticeEvidenceService {

    private final NoticeQueryRepository noticeQueryRepository;
    private final NoticeTrackQueryRepository trackQueryRepository;
    private final NoticeEvidenceQueryRepository evidenceQueryRepository;

    public NoticeEvidenceService(NoticeQueryRepository noticeQueryRepository,
        NoticeTrackQueryRepository trackQueryRepository, NoticeEvidenceQueryRepository evidenceQueryRepository) {
        this.noticeQueryRepository = noticeQueryRepository;
        this.trackQueryRepository = trackQueryRepository;
        this.evidenceQueryRepository = evidenceQueryRepository;
    }

    /**
     * A8. 항상 현재 공고 버전의 근거다({@code isPreviousNotice: false}). 판정 기록이 없어도 열린다.
     *
     * @param subjectType TRACK·SELECTION_METHOD(값은 trackId)·RENT_CONDITION(값은 A17 rentConditionId)·
     *     DUPLICATE_RESTRICTION(값은 B14 restrictionId)·DOCUMENT_REQUIREMENT(값은 B20 requirementId, -334)
     * @throws NoticeDetailNotFoundException 없는 공고
     * @throws InvalidEvidenceSubjectException 모르는 대상 종류이거나 대상 id 없음
     * @throws EvidenceSubjectNotFoundException 지금 공고 버전에 그 대상이 없음
     */
    public EvidencesResponse getNoticeEvidences(String noticeId, String subjectType, @Nullable String subjectId) {
        NoticeVersion version = noticeQueryRepository.findCurrentVersion(noticeId)
            .orElseThrow(() -> new NoticeDetailNotFoundException(noticeId));
        if (!List.of("TRACK", "SELECTION_METHOD", "RENT_CONDITION", "CONVERSION_RULE", "DUPLICATE_RESTRICTION",
            "DOCUMENT_REQUIREMENT").contains(subjectType) || subjectId == null || subjectId.isBlank()) {
            throw new InvalidEvidenceSubjectException(subjectType);
        }
        Integer revision = version.ruleRevision();
        if (revision == null) {
            throw new EvidenceSubjectNotFoundException(subjectType, subjectId);
        }
        List<String> clauseIds = findSubjectClauseIds(version.noticeVersionId(), revision, subjectType, subjectId);
        return new EvidencesResponse(version.noticeDate(), false,
            createItems(version.noticeVersionId(), clauseIds));
    }

    /**
     * A7이 쓴다. 판정 기록 당시 공고 버전의 근거이고, 그 버전이 지금 공고 버전이 아니면 {@code isPreviousNotice: true}.
     *
     * @param noticeVersionId 판정 기록의 공고 버전(내부 id)
     * @param clauseIds 판정 응답이 준 근거 조항 id. 중복을 걸러 문서·쪽 순서로 내린다({@link EvidenceClauseFilter})
     */
    public EvidencesResponse createEvidences(long noticeVersionId, List<String> clauseIds) {
        NoticeVersion version = noticeQueryRepository.findVersion(noticeVersionId)
            .orElseThrow(() -> new IllegalStateException("판정 기록의 공고 버전이 없다: " + noticeVersionId));
        boolean previous = noticeQueryRepository.findCurrentVersion(version.serviceNoticeId())
            .map(current -> current.noticeVersionId() != noticeVersionId)
            .orElse(false);
        return new EvidencesResponse(version.noticeDate(), previous, createItems(noticeVersionId, clauseIds));
    }

    private List<String> findSubjectClauseIds(long versionId, int revision, String subjectType, String subjectId) {
        return switch (subjectType) {
            case "CONVERSION_RULE" -> noticeQueryRepository.findConversionRules(versionId, revision).stream()
                .filter(rule -> rule.conversionRuleId().equals(subjectId)).findFirst()
                .orElseThrow(() -> new EvidenceSubjectNotFoundException(subjectType, subjectId))
                .evidenceClauseIds().stream().distinct().toList();
            case "TRACK" -> {
                boolean exists = trackQueryRepository.findTracks(versionId, revision).stream()
                    .anyMatch(track -> track.trackId().equals(subjectId));
                if (!exists) {
                    throw new EvidenceSubjectNotFoundException(subjectType, subjectId);
                }
                yield evidenceQueryRepository.findOwnerClauseIds(versionId, revision, "apply_track", subjectId);
            }
            case "SELECTION_METHOD" -> noticeQueryRepository.findSelectionMethods(versionId, revision).stream()
                .filter(method -> method.trackId().equals(subjectId))
                .findFirst()
                .orElseThrow(() -> new EvidenceSubjectNotFoundException(subjectType, subjectId))
                .evidenceClauseIds();
            case "DUPLICATE_RESTRICTION" -> {
                List<String> clauseIds =
                    evidenceQueryRepository.findOwnerClauseIds(versionId, revision, "duplicate_restriction", subjectId);
                if (clauseIds.isEmpty()) {
                    throw new EvidenceSubjectNotFoundException(subjectType, subjectId);
                }
                yield clauseIds;
            }
            case "DOCUMENT_REQUIREMENT" -> {
                List<String> clauseIds =
                    evidenceQueryRepository.findOwnerClauseIds(versionId, revision, "doc_requirement", subjectId);
                if (clauseIds.isEmpty()) {
                    throw new EvidenceSubjectNotFoundException(subjectType, subjectId);
                }
                yield clauseIds;
            }
            default -> {
                boolean exists = noticeQueryRepository.findRentConditions(versionId, revision).stream()
                    .anyMatch(rent -> rent.rentConditionId().equals(subjectId));
                if (!exists) {
                    throw new EvidenceSubjectNotFoundException(subjectType, subjectId);
                }
                yield evidenceQueryRepository.findOwnerClauseIds(versionId, revision, "rent_condition", subjectId);
            }
        };
    }

    private List<Item> createItems(long noticeVersionId, List<String> clauseIds) {
        // 같은 표의 표 전체와 행이 함께 걸리면 하나로 고른다(-694)
        Map<String, Integer> tableRowCounts = evidenceQueryRepository.countTableRows(noticeVersionId,
            EvidenceTableRows.findTableClauseIds(clauseIds));
        List<String> displayIds = EvidenceTableRows.findDisplayClauseIds(clauseIds, tableRowCounts);
        return EvidenceClauseFilter
            .findDisplayClauses(evidenceQueryRepository.findClauses(noticeVersionId, displayIds)).stream()
            .map(NoticeEvidenceService::toItem)
            .toList();
    }

    private static Item toItem(EvidenceClause clause) {
        NoticeFile file = clause.document();
        List<String> sections = clause.sectionPath();
        return new Item(
            clause.clauseId(),
            "APPENDIX".equals(file.kind()) ? "ANNEX" : "BODY",
            new Document(file.fileId(), file.categoryLabel(), file.fileName(), file.kind(), file.viewerFormat()),
            pageLabel(clause.locator()),
            sections.isEmpty() ? null : sections.getLast(),
            clause.quote(),
            location(clause),
            NoticeFileService.openAction(file));
    }

    /**
     * 인쇄 쪽 번호가 있으면 그것, 없으면 쪽 순번(0부터 센 값 + 1). 쪽이 없으면 null(-352).
     */
    private static @Nullable String pageLabel(Locator locator) {
        if (locator.printedPage() != null) {
            return locator.printedPage();
        }
        Integer pageIndex = locator.pageIndex();
        return pageIndex == null ? null : String.valueOf(pageIndex + 1);
    }

    private static Location location(EvidenceClause clause) {
        Locator locator = clause.locator();
        List<Double> bbox = locator.bbox();
        return switch (locator.kind()) {
            case "PDF_TABLE_ROW" -> new Location("TABLE_ROW", locator.pageIndex(), null,
                new Table(locator.tableIndex(), locator.rowIndex(), bbox, locator.rowCoordSource()), null);
            case "SHEET_ROW" -> new Location("SHEET_ROW", null, null, null,
                new Sheet(locator.sheetName(), locator.rowIndex(), clause.quote()));
            default -> bbox == null
                ? new Location("PAGE", locator.pageIndex(), null, null, null)
                : new Location("COORDS", locator.pageIndex(), List.of(bbox), null, null);
        };
    }
}
