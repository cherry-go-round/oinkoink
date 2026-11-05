package com.oinkoink.domain.housingapplication.presentation;

/** B14 OpenAPI 예시. */
final class NoticeMultipleApplicationExamples {
    static final String NOTICES = """
        {"success":true,"data":{"totalCount":1,"items":[{"applicationId":"1024","restrictionId":"DX-M08-01",
        "restrictionCode":"DOC_SUBMITTED","label":"CURRENT_RESTRICTION",
        "message":"제주 청년 매입임대 때문에 11.20 발표까지 이 공고는 신청할 수 없어요",
        "sourceNoticeId":"N-M08"}]}}
        """;

    private NoticeMultipleApplicationExamples() {
    }
}
