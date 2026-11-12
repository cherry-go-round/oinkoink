package com.oinkoink.domain.judgment.assessment.presentation.api;



/**
 * 판정 기록 조회(A3·A4·A7)와 직접 확인 체크(A31·A32) 문서의 JSON 예시. 값은 제주 청년매입 개발 샘플이다.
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
        "linkAction":{"type":"INPUT","questionIds":[]},"checkGuide":null,"evidenceCount":1,"checked":null},
        {"conditionId":"R-M08-15","scope":{"kind":"COMMON","rank":null},"itemCode":"FOREIGNER",
        "subjectLabel":"외국인 신청 불가","sourceLabel":"외국인은 신청할 수 없습니다","target":"SELF",
        "result":"NEEDS_REVIEW","reasonCode":"DIRECT_CHECK","comparison":null,"parts":[],"causeMembers":[],
        "missingFields":[],"tags":[],"linkAction":{"type":"VIEW_EVIDENCE","questionIds":[]},"checkGuide":null,
        "evidenceCount":1,"checked":true}],
        "postApplyConditions":[{"conditionId":"R-M08-20","itemCode":"HOUSING",
        "sourceLabel":"계약할 때까지 무주택을 유지해야 합니다","evidenceCount":1}]}}
        """;

    static final String EVIDENCES = """
        {"success":true,"data":{"noticeDate":"2026-10-02","isPreviousNotice":false,"items":[
        {"evidenceId":"C-b40127b8-0031","role":"BODY","document":{"fileId":"DOC-b40127b8ea0f0d07",
        "categoryLabel":"공고문(PDF)","fileName":"…공고문….pdf","kind":"NOTICE","format":"PDF"},"pageLabel":"4",
        "sectionLabel":"■ 소득 기준","quote":"…","location":{"precision":"COORDS","pageIndex":3,
        "highlights":[[0.08,0.31,0.91,0.36]],"table":null,"sheet":null},"openAction":"PDF_VIEWER"}]}}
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

    static final String DIRECT_CHECKED = """
        {"success":true,"data":{"conditionId":"R-M08-15","checked":true}}
        """;

    static final String DIRECT_UNCHECKED = """
        {"success":true,"data":{"conditionId":"R-M08-15","checked":false}}
        """;

    static final String DIRECT_CHECK_NOT_FOUND = """
        {"success":false,"error":{"code":"SUBJECT_NOT_FOUND","message":"직접 확인 조건이 없습니다."}}
        """;

    private AssessmentExamples() {
    }
}
