package com.oinkoink.domain.judgment.presentation;

/**
 * 판정 기록 조회(A3·A4) 문서의 JSON 예시. 값은 제주 청년매입 개발 샘플이다.
 */
final class AssessmentExamples {

    static final String CONDITIONS = """
        {"success":true,"data":{"assessmentId":"1024:AT-M08-youth-general",
        "basis":{"noticeDate":"2026-10-02","correctionApplied":false,
        "baseDates":[{"kind":"NOTICE_DATE","date":"2026-10-02"}],"todayApplyBasis":false,
        "profileUpdatedAt":"2026-10-21T14:30:00+09:00","latestNoticeDate":null},
        "rankGroups":[{"rank":3,"result":"ELIGIBLE","isBest":true}],
        "conditions":[{"conditionId":"R-M08-09","scope":{"kind":"RANK","rank":2},"itemCode":"INCOME_ASSET",
        "subjectLabel":"2순위 신청자","sourceLabel":"본인과 부모의 월평균소득 합계가 100% 이하",
        "target":"HOUSEHOLD","result":"NEEDS_INPUT","reasonCode":"FIELD_MISSING","comparison":null,
        "parts":[{"field":"monthly_income","aggregate":"sum","threshold":{"op":"<=","value":8168429,
        "unit":"KRW/month","ref":{"lookupTableId":"LT-M08-income100","axes":{"householdSize":3},
        "sourceLabel":"소득기준 100%"}},"userValue":null,"result":"NEEDS_INPUT"}],
        "causeMembers":[{"memberId":"M1","relation":"PARENT"}],
        "missingFields":[{"field":"monthly_income","relation":"PARENT"}],"tags":["INPUT_BASED"],
        "linkAction":{"type":"INPUT","questionIds":[]},"checkGuide":null,"evidenceCount":1}],
        "postApplyConditions":[{"conditionId":"R-M08-20","itemCode":"HOUSING",
        "sourceLabel":"계약할 때까지 무주택을 유지해야 합니다","evidenceCount":1}]}}
        """;

    static final String RANKING = """
        {"success":true,"data":{"assessmentId":"1024:AT-M08-youth-general",
        "rank":{"state":"RANKED","value":3,"basisConditions":[{"conditionId":"R-M08-10","itemCode":"INCOME",
        "sourceLabel":"본인 월평균소득 100% 이하"}],
        "pendingHigherRanks":[{"rank":2,"missingFields":[{"field":"monthly_income","relation":"PARENT"}]}],
        "evidenceCount":1},"points":null}}
        """;

    static final String ASSESSMENT_RECORD_NOT_FOUND = """
        {"success":false,"error":{"code":"ASSESSMENT_RECORD_NOT_FOUND","message":"판정 기록이 없습니다."}}
        """;

    private AssessmentExamples() {
    }
}
