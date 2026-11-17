import { listPhotoSlides, listUnitPlansWithComplex } from './photoSlides';
import type { FloorPlanItem } from './types';

function createPlan(
  fileId: string,
  houseType: string | null,
  imageUrl: string | null,
  complexName: string | null = null,
): FloorPlanItem {
  return {
    fileId,
    houseType,
    complexName,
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

describe('listUnitPlansWithComplex', () => {
  it('uses plans the server linked to the complex before matching names (-785)', () => {
    const dongtanPlans = [
      {
        ...createPlan('a41-26a', '26A', 'https://s3/a41.jpg', '화성동탄2 A4-1블록 행복주택'),
        complexIndex: 0,
      },
      {
        ...createPlan('a53-26a', '26A', 'https://s3/a53.jpg', '화성동탄2 A-53블록 행복주택'),
        complexIndex: 1,
      },
    ];

    expect(
      listUnitPlansWithComplex(
        dongtanPlans,
        'A53블록',
        { name: '화성동탄2 A-53블록 행복주택', complexIndex: 1 },
        ['26A'],
      ).map((plan) => plan.fileId),
    ).toEqual(['a53-26a']);
  });

  const plans = [
    createPlan('plan-ochi', '26A', 'https://s3/ochi.jpg', '광주 오치1'),
    createPlan('plan-other', '26A', 'https://s3/other.jpg', '광주 두암4'),
  ];

  it('falls back to the joined complex name when the unit name does not match', () => {
    const complex = { name: '광주 오치1' };

    expect(
      listUnitPlansWithComplex(plans, '영구임대주택 (서하로194번길 6)', complex).map(
        (plan) => plan.fileId,
      ),
    ).toEqual(['plan-ochi']);
  });

  it('keeps only the unit house types among the joined complex plans', () => {
    const ochiPlans = [
      createPlan('ochi-26a', '26A', 'https://s3/ochi-26a.jpg', '광주 오치1'),
      createPlan('ochi-31a', '31A', 'https://s3/ochi-31a.jpg', '광주 오치1'),
    ];

    expect(
      listUnitPlansWithComplex(
        ochiPlans,
        '영구임대주택 (서하로194번길 6)',
        { name: '광주 오치1' },
        ['31A'],
      ).map((plan) => plan.fileId),
    ).toEqual(['ochi-31a']);
  });

  it('keeps the name match first and is empty without a complex', () => {
    expect(listUnitPlansWithComplex(plans, '광주 두암4', { name: '광주 오치1' })).toHaveLength(1);
    expect(listUnitPlansWithComplex(plans, '영구임대주택', null)).toEqual([]);
  });
});
