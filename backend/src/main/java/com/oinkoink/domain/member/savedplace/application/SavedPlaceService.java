package com.oinkoink.domain.member.savedplace.application;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.member.savedplace.application.dto.request.SavedPlaceServiceRequest;
import com.oinkoink.domain.member.savedplace.application.dto.response.SavedPlaceResponse;
import com.oinkoink.domain.member.savedplace.application.dto.response.SavedPlacesResponse;
import com.oinkoink.domain.member.savedplace.domain.SavedPlace;
import com.oinkoink.domain.member.savedplace.domain.SavedPlaceLabelDuplicatedException;
import com.oinkoink.domain.member.savedplace.domain.SavedPlaceNotFoundException;
import com.oinkoink.domain.member.savedplace.domain.SavedPlaces;
import com.oinkoink.domain.member.savedplace.infrastructure.SavedPlacesRepository;

/**
 * 내 장소 목록·추가·수정·삭제(명세 U6~U9, -508). 출퇴근 경로(A29)의 도착 장소다. 좌표는 FE가 장소 검색으로 얻어 보낸다.
 *
 * <p>개수 상한·칩 이름·소유 여부는 {@link SavedPlaces}가 판단하고, 여기서는 읽기 → 판단 → 저장의 순서만 정한다.
 */
@Service
public class SavedPlaceService {

    private final SavedPlacesRepository savedPlacesRepository;

    public SavedPlaceService(SavedPlacesRepository savedPlacesRepository) {
        this.savedPlacesRepository = savedPlacesRepository;
    }

    @Transactional(readOnly = true)
    public SavedPlacesResponse findPlaces(long memberId) {
        return new SavedPlacesResponse(savedPlacesRepository.findSavedPlaces(memberId).places().stream()
            .map(SavedPlaceResponse::from)
            .toList());
    }

    /** 장소를 하나 더한다. 회원당 상한을 넘거나 칩 이름이 겹치면 실패한다. 회원 행을 잠근 뒤 목록을 읽는다(-673) */
    @Transactional
    public SavedPlaceResponse createPlace(long memberId, SavedPlaceServiceRequest request) {
        savedPlacesRepository.lockMember(memberId);
        savedPlacesRepository.findSavedPlaces(memberId).verifyCanAdd(request.label());
        try {
            return SavedPlaceResponse.from(savedPlacesRepository.save(memberId, request.label(), request.name(),
                request.address(), request.latitude(), request.longitude()));
        } catch (DuplicateKeyException exception) {
            throw new SavedPlaceLabelDuplicatedException();
        }
    }

    /** 장소 하나를 보낸 값으로 통째 바꾼다. 칩 이름이 다른 장소와 겹치면 409, 없거나 남의 장소면 404다 */
    @Transactional
    public SavedPlaceResponse updatePlace(long memberId, String placeId, SavedPlaceServiceRequest request) {
        long id = parsePlaceId(placeId);
        savedPlacesRepository.findSavedPlaces(memberId).verifyCanChange(id, request.label());
        try {
            return savedPlacesRepository.update(memberId, id, request.label(), request.name(), request.address(),
                    request.latitude(), request.longitude())
                .map(SavedPlaceResponse::from)
                .orElseThrow(SavedPlaceNotFoundException::new);
        } catch (DuplicateKeyException exception) {
            throw new SavedPlaceLabelDuplicatedException();
        }
    }

    @Transactional
    public void deletePlace(long memberId, String placeId) {
        if (!savedPlacesRepository.delete(memberId, parsePlaceId(placeId))) {
            throw new SavedPlaceNotFoundException();
        }
    }

    /** 회원의 장소 하나. 없거나 남의 장소면 404다(A29 도착 장소) */
    @Transactional(readOnly = true)
    public SavedPlace getPlace(long memberId, String placeId) {
        return savedPlacesRepository.findSavedPlaces(memberId).getPlace(parsePlaceId(placeId));
    }

    /** 숫자가 아닌 장소 ID는 없는 장소와 같게 본다 */
    private static long parsePlaceId(String placeId) {
        try {
            return Long.parseLong(placeId);
        } catch (NumberFormatException exception) {
            throw new SavedPlaceNotFoundException();
        }
    }
}
