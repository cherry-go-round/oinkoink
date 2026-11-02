package com.oinkoink.domain.notice.application;

import java.util.List;

/** A12. 노출 기간 안에 공고가 있는 선택지만 고정 순서로 제공한다. */
public record NoticeFilterChoices(List<String> agencies, List<String> displayTypes, List<String> applicantTypes) {
}
