package com.oinkoink.domain.member.savedplace.infrastructure.client;

import java.net.URI;
import java.net.http.HttpClient;
import java.util.ArrayList;
import java.util.List;

import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.util.UriComponentsBuilder;

import com.oinkoink.domain.member.savedplace.infrastructure.config.KakaoLocalProperties;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * 카카오 로컬 키워드 검색 클라이언트(-627). 검색어만 보내고 장소 이름·주소·좌표를 받는다.
 *
 * <p>키가 없거나 카카오가 실패하면 {@link KakaoLocalException}을 던진다. 결과가 없는 것과 검색하지 못한 것을 구별하려고
 * 실패를 빈 목록으로 바꾸지 않는다. 검색어는 회사 이름일 수 있어 로그에 남기지 않는다.
 */
public class KakaoLocalClient {

    private static final Logger log = LoggerFactory.getLogger(KakaoLocalClient.class);
    private static final JsonMapper MAPPER = JsonMapper.builder().build();
    /** 한 번에 받는 결과 수. 시트 한 화면에 보일 만큼이다 */
    static final int RESULT_SIZE = 10;

    private final KakaoLocalProperties properties;
    private final RestClient restClient;

    public KakaoLocalClient(KakaoLocalProperties properties) {
        this.properties = properties;
        HttpClient httpClient = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(properties.connectTimeout())
            .build();
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(properties.readTimeout());
        this.restClient = RestClient.builder().requestFactory(requestFactory).build();
    }

    /**
     * 검색어로 장소를 찾는다.
     *
     * @param query 검색어(앞뒤 공백을 뺀 값)
     * @return 카카오가 준 순서의 장소. 결과가 없으면 빈 목록
     * @throws KakaoLocalException 키가 없거나 카카오가 실패했을 때
     */
    public List<KakaoPlace> searchKeyword(String query) {
        if (!StringUtils.hasText(properties.restApiKey())) {
            throw new KakaoLocalException("카카오 로컬 검색 키가 없다");
        }
        String uri = UriComponentsBuilder.fromUriString(properties.keywordUri())
            .queryParam("query", query)
            .queryParam("size", RESULT_SIZE)
            .encode()
            .toUriString();
        try {
            String response = restClient.get()
                .uri(URI.create(uri))
                .header("Authorization", "KakaoAK " + properties.restApiKey())
                .retrieve()
                .body(String.class);
            if (response == null) {
                throw new KakaoLocalException("카카오 로컬 검색 응답이 비었다");
            }
            return parsePlaces(response);
        } catch (RestClientException | JacksonException exception) {
            // 검색어는 회사 이름일 수 있어 남기지 않는다
            log.warn("카카오 로컬 검색 실패: {}", exception.getClass().getSimpleName());
            throw new KakaoLocalException("카카오 로컬 검색 실패", exception);
        }
    }

    /** 카카오 응답 → 장소. 좌표가 없는 문서는 뺀다 */
    static List<KakaoPlace> parsePlaces(String response) {
        List<KakaoPlace> places = new ArrayList<>();
        for (JsonNode document : MAPPER.readTree(response).path("documents")) {
            Double latitude = readDouble(document.path("y"));
            Double longitude = readDouble(document.path("x"));
            String name = readText(document.path("place_name"));
            if (latitude == null || longitude == null || name == null) {
                continue;
            }
            String roadAddress = readText(document.path("road_address_name"));
            places.add(new KakaoPlace(
                name,
                roadAddress != null ? roadAddress : readText(document.path("address_name")),
                latitude,
                longitude,
                readText(document.path("category_group_name"))));
        }
        return List.copyOf(places);
    }

    private static @Nullable String readText(JsonNode node) {
        if (node.isMissingNode() || node.isNull()) {
            return null;
        }
        String text = node.asString("");
        return text.isBlank() ? null : text;
    }

    private static @Nullable Double readDouble(JsonNode node) {
        String text = readText(node);
        if (text == null) {
            return null;
        }
        try {
            return Double.valueOf(text);
        } catch (NumberFormatException exception) {
            return null;
        }
    }

    /**
     * 검색 결과 장소 하나.
     *
     * @param name 장소 이름
     * @param address 도로명주소(없으면 지번). 둘 다 없으면 null
     * @param latitude WGS84 위도
     * @param longitude WGS84 경도
     * @param category 카카오 분류 이름(예: 지하철역). 없으면 null
     */
    public record KakaoPlace(
        String name,
        @Nullable String address,
        double latitude,
        double longitude,
        @Nullable String category) {
    }
}
