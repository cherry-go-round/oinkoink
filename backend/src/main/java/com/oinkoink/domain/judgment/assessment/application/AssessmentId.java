package com.oinkoink.domain.judgment.assessment.application;

import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 신청 구분 하나의 판정을 가리키는 id {@code "{판정 기록 id}:{trackId}"}(-352). 판정 기록은 공고당 한 행이고 모든 신청 구분의
 * 결과가 그 안에 있어서, 기록 id와 신청 구분 id를 잇는다. FE는 이 값을 해석하지 않는다.
 *
 * @param recordId 판정 기록 id({@code assessment_record_id})
 * @param trackId 추출 계약의 신청 구분 id
 */
public record AssessmentId(long recordId, String trackId) {

    /** API 경로 검사에도 쓰는 모양. 신청 구분 id는 추출 계약 id 문자(영문·숫자·_·.·-)다 */
    public static final String PATTERN = "^[0-9]{1,19}:[A-Za-z0-9_.-]{1,128}$";

    private static final Pattern FORMAT = Pattern.compile("^([0-9]{1,19}):([A-Za-z0-9_.-]{1,128})$");

    /**
     * 모양이 틀리거나 기록 id가 long 범위를 넘으면 비어 있다.
     */
    public static Optional<AssessmentId> parse(String value) {
        Matcher matcher = FORMAT.matcher(value);
        if (!matcher.matches()) {
            return Optional.empty();
        }
        try {
            return Optional.of(new AssessmentId(Long.parseLong(matcher.group(1)), matcher.group(2)));
        } catch (NumberFormatException exception) {
            return Optional.empty();
        }
    }

    public String format() {
        return recordId + ":" + trackId;
    }
}
