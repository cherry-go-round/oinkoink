package com.oinkoink.domain.housingapplication.applicationrecord.presentation.document.api;

/** 서류 목록(B20)·발급 기준(B21) 문서의 JSON 예시. 값은 샘플 공고(제주 청년매입)의 서류제출 대상 기록을 줄인 것이다. */
final class DocumentListExamples {

    static final String DOCUMENTS = """
        {"success":true,"data":{"applicationId":"1024","documentInfo":"AVAILABLE",
        "sourceUrl":"https://apply.lh.or.kr/notice/1","currentStage":"REVIEW","nextStage":"CONTRACT",
        "stage":"REVIEW","preview":false,"trackNeeded":false,"myConditionGroups":["장애인","청년·대학생"],
        "totalCount":3,"groups":[
        {"acquireType":"POST_FORM","count":1,"documents":[{"requirementId":"DR-M08-03","stage":"REVIEW",
        "name":"개인정보 수집·이용 및 제3자 제공 동의서","decision":"REQUIRED","conditionGroup":null,
        "reasonText":"공고에서 제출하도록 한 서류예요.",
        "checkQuestion":null,"acquireTypes":["POST_FORM","ONLINE_SIGN"],"myMyAvailable":false,"copies":null,
        "disqualifyNotes":null,"evidenceClauseIds":[],"targets":[{"targetKey":"SELF","label":"본인",
        "state":"UNPREPARED","issuedOn":null,"needsReconfirmation":false}]}]},
        {"acquireType":"EXTERNAL_ISSUE","count":2,"documents":[{"requirementId":"DR-M08-01","stage":"REVIEW",
        "name":"주민등록표초본","decision":"REQUIRED","conditionGroup":null,"reasonText":"공고에서 제출하도록 한 서류예요.",
        "checkQuestion":null,
        "acquireTypes":["EXTERNAL_ISSUE","MYMY"],"myMyAvailable":true,"copies":1,"disqualifyNotes":null,
        "evidenceClauseIds":["C-M08-12"],"targets":[{"targetKey":"HOUSEHOLD","label":"세대원 수만큼",
        "state":"PREPARED","issuedOn":"2026-10-05","needsReconfirmation":false}]},
        {"requirementId":"DR-M08-04","stage":"REVIEW","name":"장애인증명서","decision":"CONDITIONAL",
        "conditionGroup":"장애인","reasonText":"장애인 등록이 된 세대구성원이 있는 경우","checkQuestion":null,
        "acquireTypes":["EXTERNAL_ISSUE"],"myMyAvailable":false,"copies":null,"disqualifyNotes":null,
        "evidenceClauseIds":[],"targets":[
        {"targetKey":"SELF","label":"본인","state":"UNPREPARED","issuedOn":null,"needsReconfirmation":false}]}]}]}}
        """;

    static final String MISSING = """
        {"success":true,"data":{"applicationId":"1025","documentInfo":"MISSING",
        "sourceUrl":"https://example.com/notice","currentStage":"APPLY","nextStage":null,"stage":"APPLY",
        "preview":false,"trackNeeded":false,"myConditionGroups":[],"totalCount":0,"groups":[]}}
        """;

    static final String DOCUMENT_DETAIL = """
        {"success":true,"data":{"requirementId":"DR-M08-01","stage":"REVIEW","name":"주민등록표초본",
        "acquireTypes":["EXTERNAL_ISSUE","MYMY"],"myMyAvailable":true,"sourceUrl":"https://apply.lh.or.kr/notice/1",
        "issuer":"주민센터·정부24","issueCriteria":{"anchor":"NOTICE_DATE","windowKind":"AFTER","days":null,
        "issuedFrom":"2026-10-02","text":"2026.10.02 이후 발급분","missing":false},
        "onlineIssue":"정부24에서 발급 가능","fillRules":null,"submitMethods":"LH청약플러스 온라인 제출",
        "issueNotes":"주민등록번호 뒷자리 포함 발급","leadTimeNote":null,"disqualifyNotes":null,
        "evidenceClauseIds":["C-M08-12"],"formFile":{"fileId":"DOC-b40127b8ea0f0d07","kind":"NOTICE","format":"PDF",
        "categoryLabel":"공고문(PDF)","fileName":"청년매입임대주택_공고문.pdf","openAction":"PDF_VIEWER",
        "sourceUrl":"https://apply.lh.or.kr/notice/1","originalFile":null,"pageFrom":12}}}
        """;

    static final String UNAUTHORIZED = """
        {"success":false,"error":{"code":"UNAUTHORIZED","message":"로그인이 필요합니다."}}
        """;

    static final String APPLICATION_NOT_FOUND = """
        {"success":false,"error":{"code":"APPLICATION_NOT_FOUND","message":"신청 기록이 없습니다."}}
        """;

    static final String REQUIREMENT_NOT_FOUND = """
        {"success":false,"error":{"code":"DOCUMENT_REQUIREMENT_NOT_FOUND","message":"서류 요건이 없습니다."}}
        """;

    private DocumentListExamples() {
    }
}
