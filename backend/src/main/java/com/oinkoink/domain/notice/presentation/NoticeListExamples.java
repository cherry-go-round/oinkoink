package com.oinkoink.domain.notice.presentation;

public final class NoticeListExamples {

    public static final String EMPTY = """
        {"success":true,"data":{"items":[],"page":0,"size":20,"totalElements":0,"hasNext":false,
        "unknownRegionCount":0,"judgmentAvailability":"NOT_EVALUATED","resultFilterEnabled":false,
        "judgmentMessage":"프로필을 등록하면 쓸 수 있어요","filterContext":{"regions":[],"applicantTypes":[]}}}
        """;

    private NoticeListExamples() {
    }
}
