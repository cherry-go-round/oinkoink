package com.oinkoink.domain.notice.detail.application;

import java.util.List;
import java.util.Map;

import org.jspecify.annotations.Nullable;

/**
 * 공고 행동(추출 {@code notice_action}, {@code housing.procedure_guidance}) 읽기 계약(-243). 공고가 단계별로 안내하는
 * 서류 제출·동호 선택·계약 안내·주택 물색 같은 일을 읽기만 한다. 회원이 그 일을 마쳤는지는 담지 않는다.
 *
 * <p>id 칸은 모두 추출 계약의 문자열 id다(내부 BIGINT가 아님).
 */
public interface NoticeActionQueryRepository {

    /**
     * 차수의 공고 행동을 공고 기재 순서({@code source_order})대로 읽는다. 공고 행동이 없는 공고면 빈 목록이다.
     *
     * @param noticeVersionId 내부 공고 버전 키({@code notice_version.notice_version_id})
     * @param ruleRevision 읽을 규칙 차수. 보통 공고 버전의 공개 차수다
     */
    List<NoticeAction> findActions(long noticeVersionId, int ruleRevision);

    /**
     * 여러 공고 버전의 공고 행동을 한 번에 읽는다. 버전마다 {@link #findActions}와 같은 행·순서다. 내 신청 목록(B2)이 기록마다
     * 읽지 않도록 쓴다(-837).
     *
     * @param ruleRevisions 내부 공고 버전 키 → 읽을 규칙 차수
     * @return 내부 공고 버전 키 → 공고 행동. 공고 행동이 없는 버전은 빠진다
     */
    Map<Long, List<NoticeAction>> findActions(Map<Long, Integer> ruleRevisions);

    /**
     * 공고 행동 하나.
     *
     * @param actionId 추출 계약의 공고 행동 id({@code source_notice_action_id})
     * @param actionKind DOC_SUBMIT·HOUSE_SELECT·CONTRACT_NOTICE·HOUSE_SEARCH·RIGHTS_ANALYSIS_REQUEST·
     *     MOVE_IN_WAIT_NOTICE·OTHER
     * @param trackId 신청 구분 하나에만 적용되면 그 id. 공고 공통이면 null
     * @param deadlineScheduleItemId 기한이 되는 같은 차수 일정의 id. 연결할 일정이 없거나 원문 문장으로 안내하면 null이고,
     *     이때 기한을 만들지 않는다
     * @param methodText 기관이 안내한 방법 원문. 확인하지 못했으면 null
     * @param sourceLabel 원문의 절차 이름. 할 일 제목으로 쓴다
     * @param validation 추출 검증 결과(결정 59)
     */
    record NoticeAction(
        String actionId,
        String actionKind,
        @Nullable String trackId,
        @Nullable String deadlineScheduleItemId,
        @Nullable String methodText,
        String sourceLabel,
        Validation validation) {
    }

    /**
     * 추출 검증 결과.
     *
     * @param status PASSED·UNRESOLVED. 적재 행에 값이 없으면 UNRESOLVED로 읽는다(확인하지 않은 기한을 보이지 않는다)
     * @param failureReasons UNRESOLVED의 사유(NO_EVIDENCE·REF_UNRESOLVED·SCHEMA_INVALID·UNSUPPORTED·
     *     EXTERNAL_DEPENDENCY). PASSED면 빈 목록
     */
    record Validation(String status, List<String> failureReasons) {
    }
}
