package com.oinkoink.domain.member.savedplace.infrastructure;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;

import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.member.savedplace.domain.SavedPlace;
import com.oinkoink.domain.member.savedplace.domain.SavedPlaces;

/**
 * 회원 장소({@code member_place})의 DB 접근(-508). 모든 읽기·쓰기는 회원 id를 조건에 넣어 남의 장소를 건드리지 못한다.
 */
@Repository
public class SavedPlacesRepository {

    private static final String COLUMNS = "place_id, label, name, address, latitude, longitude";

    private final JdbcClient jdbcClient;

    public SavedPlacesRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    /** 회원의 장소 전부를 저장한 순서로 읽어 애그리거트로 복원한다 */
    public SavedPlaces findSavedPlaces(long memberId) {
        List<SavedPlace> places = jdbcClient.sql("select " + COLUMNS + """
                 from housing.member_place where member_id = :memberId order by created_at, place_id
                """)
            .param("memberId", memberId)
            .query(SavedPlacesRepository::mapPlace)
            .list();
        return new SavedPlaces(memberId, places);
    }

    /** 같은 회원의 장소 추가를 트랜잭션이 끝날 때까지 직렬화한다. */
    public void lockMember(long memberId) {
        jdbcClient.sql("select member_id from housing.member where member_id = :memberId for update")
            .param("memberId", memberId)
            .query(Long.class)
            .optional();
    }

    /** 장소를 새로 저장하고 저장한 행을 돌려준다 */
    public SavedPlace save(long memberId, String label, String name, @Nullable String address, double latitude,
        double longitude) {
        return jdbcClient.sql("""
                insert into housing.member_place (member_id, label, name, address, latitude, longitude)
                values (:memberId, :label, :name, :address, :latitude, :longitude)
                returning
                """ + " " + COLUMNS)
            .param("memberId", memberId)
            .param("label", label)
            .param("name", name)
            .param("address", address)
            .param("latitude", latitude)
            .param("longitude", longitude)
            .query(SavedPlacesRepository::mapPlace)
            .single();
    }

    /** 회원의 장소 하나를 보낸 값으로 바꾼다. 바꾼 행이 없으면(없거나 남의 장소) 비어 있다 */
    public Optional<SavedPlace> update(long memberId, long placeId, String label, String name,
        @Nullable String address, double latitude, double longitude) {
        return jdbcClient.sql("""
                update housing.member_place
                set label = :label, name = :name, address = :address, latitude = :latitude, longitude = :longitude
                where member_id = :memberId and place_id = :placeId
                returning
                """ + " " + COLUMNS)
            .param("memberId", memberId)
            .param("placeId", placeId)
            .param("label", label)
            .param("name", name)
            .param("address", address)
            .param("latitude", latitude)
            .param("longitude", longitude)
            .query(SavedPlacesRepository::mapPlace)
            .optional();
    }

    /** 회원의 장소 하나를 지운다. 지웠으면 true */
    public boolean delete(long memberId, long placeId) {
        return jdbcClient.sql("delete from housing.member_place where member_id = :memberId and place_id = :placeId")
            .param("memberId", memberId)
            .param("placeId", placeId)
            .update() > 0;
    }

    private static SavedPlace mapPlace(ResultSet rs, int rowNum) throws SQLException {
        return new SavedPlace(
            rs.getLong("place_id"),
            rs.getString("label"),
            rs.getString("name"),
            rs.getString("address"),
            rs.getDouble("latitude"),
            rs.getDouble("longitude"));
    }
}
