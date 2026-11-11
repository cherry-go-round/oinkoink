package com.oinkoink.domain.housingapplication.domain;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * 공고의 지금 버전·규칙 차수가 내놓은 주택(모집단위 × 주택형)과 모집단위 이름표(-534, ADR 0021).
 *
 * <p>찜({@link LikedHouse})과 신청 기록의 실제 신청 대상({@link AppliedHouse})은 차수와 무관한 주택 키(이름표 × 주택형)로
 * 저장한다. 이 객체가 화면이 보낸 지금 차수의 주택을 찜한 주택으로, 저장된 주택 키를 지금 차수의 주택으로 바꾼다. 이름표가 없어졌거나
 * 그 주택형 배정이 없으면 그 주택은 지금 공고에 없는 것으로 보고 화면에서 숨긴다(지우지 않는다).
 */
public final class CurrentHouses {
    private final Map<String, String> keysById;
    private final Map<String, String> idsByKey;
    private final Set<House> offered;

    /**
     * @param keysById 지금 차수의 추출 모집단위 id → 이름표
     * @param offered 지금 차수에서 공급 배정이 있는 주택. 신청 구분으로 거를 때는 그 신청 구분 배정만 넣는다
     */
    public CurrentHouses(Map<String, String> keysById, Set<House> offered) {
        this.keysById = Map.copyOf(keysById);
        Map<String, String> ids = new HashMap<>();
        keysById.forEach((id, key) -> ids.putIfAbsent(key, id));
        this.idsByKey = Map.copyOf(ids);
        this.offered = Set.copyOf(offered);
    }

    /** 공고에 아직 공개한 분석 결과가 없을 때. 모든 찜이 숨겨진다 */
    public static CurrentHouses none() {
        return new CurrentHouses(Map.of(), Set.of());
    }

    /**
     * 화면이 보낸 지금 차수의 주택을 찜한 주택으로 바꾼다.
     *
     * @return 지금 차수에 그 모집단위가 있고 그 주택형 배정이 있으면 찜한 주택
     */
    public Optional<LikedHouse> findLikedHouse(House house) {
        if (!offered.contains(house)) {
            return Optional.empty();
        }
        return Optional.ofNullable(keysById.get(house.recruitUnitId()))
            .map(naturalKey -> new LikedHouse(naturalKey, house.houseType()));
    }

    /**
     * 저장된 찜한 주택을 지금 차수의 주택으로 바꾼다.
     *
     * @return 이름표가 지금 차수에 있고 그 주택형 배정이 있으면 지금 차수의 주택
     */
    public Optional<House> findHouse(LikedHouse likedHouse) {
        return findHouse(likedHouse.naturalKey(), likedHouse.houseType());
    }

    /**
     * 신청 기록에 적어 둔 실제 신청 대상을 지금 차수의 주택으로 바꾼다(찜과 같은 기준).
     *
     * @return 이름표가 지금 차수에 있고 그 주택형 배정이 있으면 지금 차수의 주택
     */
    public Optional<House> findHouse(AppliedHouse appliedHouse) {
        return findHouse(appliedHouse.naturalKey(), appliedHouse.houseType());
    }

    private Optional<House> findHouse(String naturalKey, String houseType) {
        return Optional.ofNullable(idsByKey.get(naturalKey))
            .map(id -> new House(id, houseType))
            .filter(offered::contains);
    }

    /**
     * 지금 차수의 주택 하나. 화면(A15·A17·F1~F3)이 주고받는 id다.
     *
     * @param recruitUnitId 지금 차수의 추출 모집단위 id(A15 {@code recruitUnitId})
     * @param houseType 주택형 원문(예: 29S)
     */
    public record House(String recruitUnitId, String houseType) {
    }
}
