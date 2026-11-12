package com.oinkoink.domain.notice.detail.domain;

import java.util.List;
import java.util.OptionalInt;

/**
 * 공고의 단지 이미지 중 찜 카드에 보일 단지 사진 한 장을 고른다(-608).
 *
 * <p>LH 상세 API 단지 이미지의 기관 분류 중 「전경사진」을 먼저, 없으면 「단지조감도」를 쓴다. 단지배치도·위치도·토지이용계획도·
 * 평면도 등은 단지 사진이 아니다. 이미지가 어느 단지 것인지는 저장돼 있지 않아(파일명에만 있다) 공고의 기관 단지가 하나일 때만
 * 그 단지의 사진으로 고른다.
 */
public final class ComplexPhotoRule {
    /** 앞에 있을수록 먼저 고르는 분류 */
    private static final List<String> PHOTO_LABELS = List.of("전경사진", "단지조감도");

    private ComplexPhotoRule() {
    }

    /**
     * @param complexCount 공고 버전의 기관 단지 수
     * @param imageLabels 받은 단지 이미지의 기관 분류 이름, 저장 순서
     * @return 고른 이미지의 순번({@code imageLabels}와 같은 순서). 단지가 하나가 아니거나 사진이 없으면 비어 있다
     */
    public static OptionalInt findPhotoIndex(int complexCount, List<String> imageLabels) {
        if (complexCount != 1) {
            return OptionalInt.empty();
        }
        for (String photoLabel : PHOTO_LABELS) {
            int index = imageLabels.indexOf(photoLabel);
            if (index >= 0) {
                return OptionalInt.of(index);
            }
        }
        return OptionalInt.empty();
    }
}
