package com.oinkoink.domain.member.application;

import org.jspecify.annotations.Nullable;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.member.application.dto.request.MemberPlaceServiceRequest;
import com.oinkoink.domain.member.application.dto.response.MemberPlaceResponse;
import com.oinkoink.domain.member.application.dto.response.MemberPlacesResponse;
import com.oinkoink.domain.member.application.exception.MemberPlaceLabelDuplicatedException;
import com.oinkoink.domain.member.application.exception.MemberPlaceLimitExceededException;
import com.oinkoink.domain.member.application.exception.MemberPlaceNotFoundException;
import com.oinkoink.domain.member.domain.place.MemberPlace;
import com.oinkoink.domain.member.infrastructure.persistence.MemberPlaceRepository;

/**
 * 내 장소 목록·추가·수정·삭제(명세 U6~U9, -508). 출퇴근 경로(A29)의 도착 장소다. 좌표는 FE가 장소 검색으로 얻어 보낸다.
 */
@Service
public class MemberPlaceService {

    private final MemberPlaceRepository memberPlaceRepository;

    public MemberPlaceService(MemberPlaceRepository memberPlaceRepository) {
        this.memberPlaceRepository = memberPlaceRepository;
    }

    @Transactional(readOnly = true)
    public MemberPlacesResponse findPlaces(long memberId) {
        return new MemberPlacesResponse(memberPlaceRepository.findPlaces(memberId).stream()
            .map(MemberPlaceResponse::from)
            .toList());
    }

    /** 장소를 하나 더한다. 회원당 상한을 넘거나 칩 이름이 겹치면 실패한다 */
    @Transactional
    public MemberPlaceResponse createPlace(long memberId, MemberPlaceServiceRequest request) {
        memberPlaceRepository.lockMember(memberId);
        if (MemberPlace.isLimitReached(memberPlaceRepository.countPlaces(memberId))) {
            throw new MemberPlaceLimitExceededException();
        }
        checkLabelAvailable(memberId, request.label(), null);
        try {
            return MemberPlaceResponse.from(memberPlaceRepository.save(memberId, request.label(), request.name(),
                request.address(), request.latitude(), request.longitude()));
        } catch (DuplicateKeyException exception) {
            throw new MemberPlaceLabelDuplicatedException();
        }
    }

    /** 장소 하나를 보낸 값으로 통째 바꾼다. 없거나 남의 장소면 404, 칩 이름이 다른 장소와 겹치면 409다 */
    @Transactional
    public MemberPlaceResponse updatePlace(long memberId, String placeId, MemberPlaceServiceRequest request) {
        long id = parsePlaceId(placeId);
        checkLabelAvailable(memberId, request.label(), id);
        try {
            return memberPlaceRepository.update(memberId, id, request.label(), request.name(), request.address(),
                    request.latitude(), request.longitude())
                .map(MemberPlaceResponse::from)
                .orElseThrow(MemberPlaceNotFoundException::new);
        } catch (DuplicateKeyException exception) {
            throw new MemberPlaceLabelDuplicatedException();
        }
    }

    @Transactional
    public void deletePlace(long memberId, String placeId) {
        if (!memberPlaceRepository.delete(memberId, parsePlaceId(placeId))) {
            throw new MemberPlaceNotFoundException();
        }
    }

    /** 회원의 장소 하나. 없거나 남의 장소면 404다(A29 도착 장소) */
    @Transactional(readOnly = true)
    public MemberPlace getPlace(long memberId, String placeId) {
        return memberPlaceRepository.findPlace(memberId, parsePlaceId(placeId))
            .orElseThrow(MemberPlaceNotFoundException::new);
    }

    private void checkLabelAvailable(long memberId, String label, @Nullable Long exceptPlaceId) {
        if (memberPlaceRepository.existsLabel(memberId, label, exceptPlaceId)) {
            throw new MemberPlaceLabelDuplicatedException();
        }
    }

    /** 숫자가 아닌 장소 ID는 없는 장소와 같게 본다 */
    private static long parsePlaceId(String placeId) {
        try {
            return Long.parseLong(placeId);
        } catch (NumberFormatException exception) {
            throw new MemberPlaceNotFoundException();
        }
    }
}
