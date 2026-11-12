package com.oinkoink.domain.member.profile.domain.field;

/**
 * 프로필 항목 값의 자료형. 카탈로그 타입과 DB 칼럼 타입의 대응이다.
 */
public enum ProfileValueType {
    /** DATE → {@code date}, Java {@code LocalDate} */
    DATE,
    /** BOOL → {@code boolean} */
    BOOLEAN,
    /** LONG(원) → {@code bigint}, 0 이상 */
    LONG,
    /** INT → {@code integer}, 0 이상 */
    INTEGER,
    /** 비율 → {@code numeric(9,4)}, Java {@code BigDecimal}, 0 이상 */
    DECIMAL,
    /** STRING·코드 → {@code varchar(128)} */
    TEXT,
    /** {@code ENUM[]} → {@code text[]}, Java {@code List<String>} */
    CODES,
    /** 관계별 인원 {@code MAP<관계, INT>} → 정수 칼럼 4개, Java {@code Map<String, Integer>} */
    COUNTS
}
