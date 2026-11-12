package com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response;

import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentCheckState;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentDecision;

/**
 * 신청 기록 하나의 서류 목록(B20). 한 서류 단계만 담는다.
 *
 * @param documentInfo 공고에서 서류 정보를 찾았는지. {@code MISSING}이면 목록이 비고 원문을 안내한다(10-2)
 * @param sourceUrl 공고 원문 주소. 직접 입력 기록이면 회원이 적은 링크이고, 없으면 null
 * @param currentStage 신청 상태로 정한 지금 준비할 단계
 * @param nextStage 지금 단계 뒤로 서류가 있는 첫 단계(10-3 미리 보기). 없으면 null
 * @param stage 이 응답이 담은 단계
 * @param preview {@code stage}가 지금 단계가 아닌 미리 보기인지
 * @param trackNeeded 신청 구분을 몰라 공통 서류만 담았고, 신청 구분을 정하면 서류가 더 있는지
 * @param myConditionGroups 이 기록의 선정순위·신청자 유형에 맞는 해당자 서류 묶음 이름(-642). 화면이 맨 위에 펼친다.
 *     정하지 못하면 빈 목록
 * @param totalCount 묶음에 든 서류 수의 합
 */
public record DocumentListResponse(
    String applicationId,
    DocumentInfo documentInfo,
    @Nullable String sourceUrl,
    DocumentStage currentStage,
    @Nullable DocumentStage nextStage,
    DocumentStage stage,
    boolean preview,
    boolean trackNeeded,
    List<String> myConditionGroups,
    int totalCount,
    List<Group> groups) {

    public enum DocumentInfo {
        AVAILABLE,
        MISSING
    }

    /**
     * 출처별 묶음.
     *
     * @param acquireType 추출 계약의 구하는 방법 코드. 표시 이름은 FE가 정한다
     * @param count 묶음 안 서류 수
     * @param documents 발급 소요 기간이 긴 순, 같으면 이름순
     */
    public record Group(String acquireType, int count, List<Document> documents) {
    }

    /**
     * 서류 한 건.
     *
     * @param requirementId 서류 체크(B16)에 그대로 보낼 요건 id
     * @param decision 필수({@code REQUIRED})인지, 해당할 때만 내는 서류({@code CONDITIONAL})인지. 추출의 서류 묶음으로 정한다
     * @param conditionGroup 해당자 서류의 대상 유형 이름(「신혼부부·신생아」 등, -642). 정하지 못하면 「그 밖의 경우」,
     *     필수 서류면 null
     * @param reasonText 필요 이유 한 줄. 해당자 서류면 누가 내는지다. 공고 원문 조건 문구가 없으면 안내 문구다
     * @param checkQuestion 해당자 서류일 때 해당하는지 묻는 질문. 공고에 없으면 null
     * @param acquireTypes 구하는 방법 전체. 묶음은 이 중 하나다
     * @param myMyAvailable MyMy로 대체할 수 있는지
     * @param copies 공고의 부수. 없으면 null
     * @param disqualifyNotes 실격 사유 경고. 없으면 null
     * @param evidenceClauseIds 원문 근거 조항 id
     * @param targets 체크 항목. 세대원별 서류면 「세대원 수만큼」, 아니면 본인 한 항목이다
     */
    public record Document(
        String requirementId,
        DocumentStage stage,
        String name,
        DocumentDecision decision,
        @Nullable String conditionGroup,
        String reasonText,
        @Nullable String checkQuestion,
        List<String> acquireTypes,
        boolean myMyAvailable,
        @Nullable Integer copies,
        @Nullable String disqualifyNotes,
        List<String> evidenceClauseIds,
        List<Target> targets) {
    }

    /**
     * 서류 체크 한 항목. ({@code requirementId}, {@code stage}, {@code targetKey})가 서류 체크의 식별자다.
     *
     * @param targetKey {@code SELF} 또는 {@code HOUSEHOLD}(세대원별 서류)
     * @param label 「본인」·「세대원 수만큼」
     * @param state 저장한 체크 값. 저장한 적 없으면 {@code UNPREPARED}
     * @param issuedOn 저장한 발급일. 없으면 null
     * @param needsReconfirmation 공고 정정으로 다시 확인해야 하는지
     */
    public record Target(
        String targetKey,
        String label,
        DocumentCheckState state,
        @Nullable LocalDate issuedOn,
        boolean needsReconfirmation) {
    }
}
