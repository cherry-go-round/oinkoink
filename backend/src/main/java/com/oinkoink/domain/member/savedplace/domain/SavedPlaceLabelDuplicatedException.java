package com.oinkoink.domain.member.savedplace.domain;

/**
 * 같은 칩 이름의 장소가 이미 있다(명세 U7·U8 {@code PLACE_LABEL_DUPLICATED}). presentation에서 409로 변환한다.
 */
public class SavedPlaceLabelDuplicatedException extends RuntimeException {

    public SavedPlaceLabelDuplicatedException() {
        super("같은 이름의 장소가 이미 있습니다.");
    }
}
