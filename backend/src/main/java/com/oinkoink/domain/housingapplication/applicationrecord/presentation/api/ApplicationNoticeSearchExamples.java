package com.oinkoink.domain.housingapplication.applicationrecord.presentation.api;


final class ApplicationNoticeSearchExamples {

    static final String RESULT = """
        {"success":true,"data":{"page":0,"size":20,"hasNext":false,"totalCount":1,"items":[
        {"noticeId":"N-M08","title":"[제주지역본부-제주시] 청년 매입임대주택 예비입주자 모집 공고","agency":"LH",
        "region":{"nationwide":false,"first":{"province":"제주","district":"제주시"},"otherCount":0},
        "noticeDate":"2026-10-02","canceled":false,"recordedCount":0}]}}
        """;

    private ApplicationNoticeSearchExamples() {
    }
}
