package com.oinkoink.domain.housingapplication.applicationrecord.domain.house;

/**
 * 신청 기록의 실제 신청 대상 주택(VO, {@code housing_application_record.actual_target_json}). 찜한 주택
 * ({@code wishlist}의 {@code LikedHouse})과 같은 주택 키(이름표 × 주택형)를 쓰지만 뜻이 달라 타입을 나눈다. 지금은 신청 기록을
 * 등록(B10)할 때 그 공고에 저장한 주택을 한 번 옮겨 적은 값이다(-535). 지금 차수의 주택으로 바꾸는 일은 {@link CurrentHouses}가
 * 한다.
 *
 * @param naturalKey 모집단위 이름표({@code recruitment_unit.natural_key}, 「이름|시·군·구」)
 * @param houseType 주택형 원문(예: 29S)
 */
public record AppliedHouse(String naturalKey, String houseType) {
}
