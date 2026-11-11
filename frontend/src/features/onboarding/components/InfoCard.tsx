import { InfoBox } from '@/components/InfoBox';

interface InfoCardProps {
  title: string;
  body: string;
}

/**
 * 안내 카드(Figma Info Card `4:55` Tone=Info). 온보딩의 '잘 모르겠다면'·'확인이 필요한 정보가 있어요'에 쓴다.
 * 11/11 홈 기준으로 그라데이션을 빼고 하늘 단색(color/bg/info)이 됐다.
 */
export function InfoCard({ title, body }: InfoCardProps) {
  return <InfoBox tone="info" title={title} body={body} />;
}
