package com.oinkoink.domain.member.savedplace.application;

import org.springframework.stereotype.Service;

import com.oinkoink.domain.member.savedplace.application.dto.response.PlaceSearchResponse;
import com.oinkoink.domain.member.savedplace.application.exception.PlaceSearchUnavailableException;
import com.oinkoink.domain.member.savedplace.domain.SavedPlace;
import com.oinkoink.domain.member.savedplace.infrastructure.client.KakaoLocalClient;
import com.oinkoink.domain.member.savedplace.infrastructure.client.KakaoLocalException;

/**
 * 내 장소를 이름으로 찾기(명세 U10, -627). 카카오 로컬 키워드 검색을 대신 불러, 앱에 카카오 REST 키를 두지 않는다.
 * 검색어와 결과는 저장하지 않는다.
 */
@Service
public class PlaceSearchService {

    private final KakaoLocalClient kakaoLocalClient;

    public PlaceSearchService(KakaoLocalClient kakaoLocalClient) {
        this.kakaoLocalClient = kakaoLocalClient;
    }

    /**
     * 검색어로 장소를 찾는다. 국내 좌표 범위(U7과 같음) 밖의 결과는 저장할 수 없어 뺀다.
     *
     * @throws PlaceSearchUnavailableException 검색 키가 없거나 카카오가 실패했을 때
     */
    public PlaceSearchResponse searchPlaces(String query) {
        try {
            return new PlaceSearchResponse(kakaoLocalClient.searchKeyword(query.strip()).stream()
                .filter(place -> SavedPlace.isDomestic(place.latitude(), place.longitude()))
                .map(place -> new PlaceSearchResponse.Candidate(place.name(), place.address(), place.latitude(),
                    place.longitude(), place.category()))
                .toList());
        } catch (KakaoLocalException exception) {
            throw new PlaceSearchUnavailableException(exception);
        }
    }
}
