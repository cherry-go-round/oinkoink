import { listPhotoSlides } from './photoSlides';
import type { FloorPlanItem } from './types';

function createPlan(
  fileId: string,
  houseType: string | null,
  imageUrl: string | null,
): FloorPlanItem {
  return {
    fileId,
    houseType,
    complexName: null,
    fileName: `${fileId}.jpg`,
    sourceName: 'LH청약플러스',
    sourceUrl: `https://src/${fileId}.jpg`,
    imageUrl,
    expiresAt: null,
  };
}

describe('listPhotoSlides', () => {
  it('puts the complex photo first and then floor plans with house type and source', () => {
    const slides = listPhotoSlides(
      { fileId: 'DOC-photo', label: '전경사진', url: 'https://s3/photo.jpg', expiresAt: null },
      [
        createPlan('plan-26', '26A', 'https://s3/26.jpg'),
        createPlan('plan-all', null, 'https://s3/all.jpg'),
      ],
    );

    expect(slides.map((slide) => slide.key)).toEqual(['DOC-photo', 'plan-26', 'plan-all']);
    expect(slides[0]).toMatchObject({ label: '전경사진', caption: null, fit: 'cover' });
    expect(slides[1]).toMatchObject({
      label: '26A 평면도',
      caption: '26A 평면도 · 출처: LH청약플러스',
      fit: 'contain',
    });
    expect(slides[2].label).toBe('단지 평면도');
  });

  it('drops a photo or floor plan without an image address', () => {
    const slides = listPhotoSlides({ fileId: 'DOC-photo', label: '전경사진', url: null }, [
      createPlan('plan-missing', '26A', null),
    ]);

    expect(slides).toEqual([]);
  });

  it('works without a photo', () => {
    expect(listPhotoSlides(null, [createPlan('plan-26', '26A', 'https://s3/26.jpg')])).toHaveLength(
      1,
    );
  });
});
