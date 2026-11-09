package com.oinkoink.domain.preparation.application;

import java.util.List;
import java.util.Optional;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.preparation.domain.DocumentDecision;
import com.oinkoink.domain.preparation.domain.DocumentStage;
import com.oinkoink.domain.preparation.domain.IssueCriteria;

/**
 * 서류 목록·발급 기준(B20·B21, -187)이 읽는 공고 서류 요건과 저장된 판정의 서류 결정. 읽기만 한다.
 *
 * <p>공고 버전·규칙 차수는 내부 BIGINT, 요건·신청 구분 id는 추출 계약의 문자열 id다.
 */
public interface DocumentListQueryRepository {

    /**
     * 공고 기재 순서대로.
     *
     * @param trackId 신청 구분({@code source_apply_track_id}). 있으면 공통 요건과 그 신청 구분의 요건, 없으면 공통 요건만
     */
    List<Requirement> findRequirements(long noticeVersionId, int ruleRevision, @Nullable String trackId);

    /** 신청 구분에만 걸린 요건이 있는지. 신청 구분을 모르는 기록에 「신청 구분을 정하면 서류가 더 보인다」를 알릴 때 쓴다. */
    boolean existsTrackRequirement(long noticeVersionId, int ruleRevision);

    Optional<Requirement> findRequirement(long noticeVersionId, int ruleRevision, String requirementId);

    /**
     * 회원의 그 공고 버전·규칙 차수 판정 기록 중 가장 최근 것에서 그 신청 구분의 서류 결정.
     * 기록이 없거나, 신청 구분이 지원 불가라 서류 결과가 비었으면 빈 목록이다.
     */
    List<JudgedDocument> findJudgedDocuments(long memberId, long noticeVersionId, int ruleRevision, String trackId);

    /** 회원의 자녀 행 id. 등록 순서대로. 「자녀 1」 같은 표시에 쓴다. */
    List<Long> findChildIds(long memberId);

    /**
     * 공고 서류 요건 한 건.
     *
     * @param requirementId 추출 계약의 서류 요건 id({@code source_doc_requirement_id}). 서류 체크의 식별자다
     * @param naturalKey 다시 분석해도 같은 서류면 같은 키({@code natural_key}: 서류명·대상자·단계). 저장한 체크를 찾을 때 쓴다.
     *     같은 차수에 같은 키의 요건이 또 있어 서류 하나로 정할 수 없으면 null
     * @param name 공고 원문의 서류 이름({@code source_label})
     * @param acquireTypes 구하는 방법. 추출 순서 그대로
     * @param perMember 세대범위와 「세대원 각각」이 모두 있어 판정 엔진이 사람마다 펼치는 서류인지
     * @param copies 공고의 부수. 없으면 null
     * @param leadTimeDays 발급에 걸리는 날수. 목록 정렬에 쓰며 없으면 null
     * @param evidenceClauseIds 근거 조항 id
     * @param formRef 추출이 연결한 양식. 확실할 때만 넣으므로 없으면 null
     */
    record Requirement(
        String requirementId,
        @Nullable String naturalKey,
        DocumentStage stage,
        String name,
        List<String> acquireTypes,
        boolean perMember,
        @Nullable Integer copies,
        @Nullable Integer leadTimeDays,
        Guidance guidance,
        IssueCriteria issueCriteria,
        List<String> evidenceClauseIds,
        @Nullable FormRef formRef) {

        public boolean myMyAvailable() {
            return acquireTypes.contains("MYMY");
        }
    }

    /**
     * 서류 양식의 위치({@code payload_json.form_ref}).
     *
     * @param documentId 양식이 든 문서 id({@code DOC-…}). A10 {@code fileId}와 같다
     * @param pageFrom 공고문 안 양식의 시작 쪽(1부터). 별도 첨부 양식이면 null
     */
    record FormRef(String documentId, @Nullable Integer pageFrom) {
    }

    /**
     * 공고가 서류마다 적은 안내 문구. 공고에 없으면 null이고 일반 안내로 채우지 않는다.
     *
     * @param reasonText 필요 이유 원문 조건 문구
     * @param selfCheckQuestion 직접 확인 서류에 엔진이 물을 질문
     * @param issuer 발급처
     * @param onlineIssue 온라인 발급 안내
     * @param fillRules 작성 요령
     * @param submitMethods 제출 방법
     * @param issueNotes 발급 유의사항
     * @param leadTimeNote 발급 소요 안내
     * @param disqualifyNotes 실격 사유 경고
     */
    record Guidance(
        @Nullable String reasonText,
        @Nullable String selfCheckQuestion,
        @Nullable String issuer,
        @Nullable String onlineIssue,
        @Nullable String fillRules,
        @Nullable String submitMethods,
        @Nullable String issueNotes,
        @Nullable String leadTimeNote,
        @Nullable String disqualifyNotes) {
    }

    /**
     * 판정 엔진의 서류 한 줄({@code documents.items}).
     *
     * @param memberId 엔진의 사람 id. 본인이면 null, 배우자는 {@code SPOUSE}, 세대원은 행 id 문자열
     * @param reason 사유 코드. 없으면 null
     * @param missingFields 확인 필요일 때 채우면 판단할 수 있는 칸(02-1 연결값)
     */
    record JudgedDocument(
        String requirementId,
        @Nullable String memberId,
        DocumentDecision decision,
        @Nullable String reason,
        List<String> missingFields) {
    }
}
