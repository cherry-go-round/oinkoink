package com.oinkoink.domain.housingapplication.wishlist.domain;



/**
 * 찜한 주택(애그리거트 구조 「공고별 찜」의 VO, 용어사전 「찜」, ADR 0021). 회원이 한 공고에서 찜한 주택을 차수와 무관하게
 * 가리키는 키다. 같은 회원·공고에서 같은 찜한 주택은 하나다(표의 UNIQUE).
 *
 * <p>추출 모집단위 id는 재추출·정정 때마다 바뀌거나 다른 단지를 가리킬 수 있어 쓰지 않는다. 지금 차수의 주택으로 바꾸는 일은
 * {@link CurrentHouses}가 한다.
 *
 * @param naturalKey 모집단위 이름표({@code recruitment_unit.natural_key}, 「이름|시·군·구」)
 * @param houseType 주택형 원문(예: 29S)
 */
public record LikedHouse(String naturalKey, String houseType) {
}
