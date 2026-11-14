package com.oinkoink.domain.notice.detail.domain;

import java.util.Collections;
import java.util.List;
import java.util.Objects;
import java.util.OptionalInt;

import org.jspecify.annotations.Nullable;

/**
 * 공고의 단지 이미지 중 찜 카드에 보일 단지 사진 한 장을 고른다(-608).
 *
 * <p>LH 상세 API 단지 이미지의 기관 분류 중 「전경사진」을 먼저, 없으면 「단지조감도」를 쓴다. 단지배치도·위치도·토지이용계획도·
 * 평면도 등은 단지 사진이 아니다. 공고의 기관 단지가 하나면 그 공고 이미지 전부에서 고른다. 단지가 여럿이면 이미지 문서의
 * 단지명(783 {@code payload_json.complex_name}, 기관 단지명과 같은 글자)이 그 단지 이름과 같은 이미지에서만 고른다(-785).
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
        return findPhotoIndex(complexCount, null, Collections.nCopies(imageLabels.size(), null),
            imageLabels);
    }

    /**
     * 단지 하나의 사진(-785). 단지가 하나면 모든 이미지에서, 여럿이면 단지명이 그 단지 이름과 같은 이미지에서 고른다.
     *
     * @param complexCount 공고 버전의 기관 단지 수
     * @param complexName 사진을 고를 단지의 기관 단지명. 모르면 null(단지가 여럿이면 고르지 않는다)
     * @param imageComplexNames 받은 단지 이미지의 단지명, 저장 순서. 모르면 null
     * @param imageLabels 받은 단지 이미지의 기관 분류 이름, 저장 순서
     * @return 고른 이미지의 순번({@code imageLabels}와 같은 순서). 그 단지 사진이 없으면 비어 있다
     */
    public static OptionalInt findPhotoIndex(int complexCount, @Nullable String complexName,
        List<@Nullable String> imageComplexNames, List<String> imageLabels) {
        if (complexCount < 1 || (complexCount > 1 && complexName == null)) {
            return OptionalInt.empty();
        }
        for (String photoLabel : PHOTO_LABELS) {
            for (int index = 0; index < imageLabels.size(); index++) {
                boolean ofComplex = complexCount == 1 || Objects.equals(complexName, imageComplexNames.get(index));
                if (ofComplex && photoLabel.equals(imageLabels.get(index))) {
                    return OptionalInt.of(index);
                }
            }
        }
        return OptionalInt.empty();
    }
}
