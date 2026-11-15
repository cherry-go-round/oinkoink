package com.oinkoink.domain.notice.document.presentation.api;


/**
 * 공고 첨부·파일·근거(A8~A10) 문서의 JSON 예시. 값은 샘플 추출 JSON(제주 청년매입)을 줄인 것이다.
 */
final class NoticeEvidenceExamples {

    static final String FILES = """
        {"success":true,"data":{"noticeId":"N-M08","noticeDate":"2026-10-02","files":[
        {"fileId":"DOC-b40127b8ea0f0d07","kind":"NOTICE","format":"PDF","categoryLabel":"공고문(PDF)",
        "fileName":"…청년매입임대주택예비입주자모집공고문….pdf","openAction":"PDF_VIEWER",
        "sourceUrl":"https://apply.lh.or.kr/...","originalFile":null},
        {"fileId":"DOC-52279bd57fac9b00","kind":"QNA","format":"HWPX","categoryLabel":"기타 첨부파일",
        "fileName":"…청년매입임대주택QnA….hwpx","openAction":"DOWNLOAD","sourceUrl":"https://apply.lh.or.kr/...",
        "originalFile":null}]}}
        """;

    static final String FLOOR_PLANS = """
        {"success":true,"data":{"noticeId":"N-LH-2015122300020995","floorPlans":[
        {"fileId":"DOC-b6fa6e2ef4c60045","houseType":"31A(청년)","complexName":"정선사북 행복주택",
        "complexIndex":0,"houseTypeKey":"31A","fileName":"31A_평면도정선사북1029.jpg","sourceName":"LH청약플러스",
        "sourceUrl":"https://apply.lh.or.kr/upload/Files/upload_dec/2025/LSE/10/30/2025103064124842.jpg",
        "imageUrl":"https://oinkoink-dev-notice-files.s3.ap-northeast-2.amazonaws.com/raw/...?X-Amz-Expires=300&...",
        "expiresAt":"2026-11-10T10:05:00+09:00"}]}}
        """;

    static final String FILE_ACCESS = """
        {"success":true,"data":{"fileId":"DOC-b40127b8ea0f0d07","openAction":"PDF_VIEWER","available":true,
        "url":"https://oinkoink-dev-notice-files.s3.ap-northeast-2.amazonaws.com/raw/...?X-Amz-Expires=300&...",
        "expiresAt":"2026-11-03T10:05:00+09:00","unavailableReason":null,"sourceUrl":"https://apply.lh.or.kr/..."}}
        """;

    static final String FILE_UNAVAILABLE = """
        {"success":true,"data":{"fileId":"DOC-0123456789abcdef","openAction":"EXTERNAL_LINK","available":false,
        "url":null,"expiresAt":null,"unavailableReason":"NOT_COLLECTED","sourceUrl":"https://apply.lh.or.kr/..."}}
        """;

    static final String EVIDENCES = """
        {"success":true,"data":{"noticeDate":"2026-10-02","isPreviousNotice":false,"items":[
        {"evidenceId":"C-b40127b8-0025","role":"BODY","document":{"fileId":"DOC-b40127b8ea0f0d07",
        "categoryLabel":"공고문(PDF)","fileName":"…공고문….pdf","kind":"NOTICE","format":"PDF"},"pageLabel":"3",
        "sectionLabel":"■ 입주자격","quote":"• 공고일 현재 무주택자인 미혼 청년으로서 소득 및 자산 기준을 충족하는,",
        "location":{"precision":"COORDS","pageIndex":2,"highlights":[[0.0726,0.1452,0.7419,0.1633]],"table":null,
        "sheet":null},"openAction":"PDF_VIEWER"}]}}
        """;

    static final String INVALID_SUBJECT = """
        {"success":false,"error":{"code":"INVALID_SUBJECT","message":"근거 대상을 확인해 주세요."}}
        """;

    static final String SUBJECT_NOT_FOUND = """
        {"success":false,"error":{"code":"SUBJECT_NOT_FOUND","message":"근거 대상이 없습니다."}}
        """;

    static final String NOTICE_NOT_FOUND = """
        {"success":false,"error":{"code":"NOTICE_NOT_FOUND","message":"공고가 없습니다."}}
        """;

    static final String FILE_NOT_FOUND = """
        {"success":false,"error":{"code":"FILE_NOT_FOUND","message":"파일이 없습니다."}}
        """;

    private NoticeEvidenceExamples() {
    }
}
