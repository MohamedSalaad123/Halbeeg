interface BrandLogoProps {
  size?: number;
  variant?: 'light' | 'dark';
}

export function BrandLogo({ size = 36, variant = 'light' }: BrandLogoProps) {
  // 'light' variant sits on dark #064E3B surfaces (white squircle, #064E3B H, #059669 arrow)
  // 'dark' variant sits on light surfaces (#059669 squircle, white H, #FBBF24 gold arrow)
  const bg = variant === 'light' ? '#FFFFFF' : '#059669';
  const pillar = variant === 'light' ? '#064E3B' : '#FFFFFF';
  const arrow = variant === 'light' ? '#059669' : '#FBBF24';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="40" height="40" rx="11" fill={bg} />
      {/* Left vertical pillar of H */}
      <rect x="10.2" y="9.2" width="4.8" height="21.6" rx="2.2" fill={pillar} />
      {/* Right vertical pillar of H */}
      <rect x="23.8" y="9.2" width="4.8" height="21.6" rx="2.2" fill={pillar} />
      {/* Forward Cargo Arrow forming the crossbar of H */}
      <rect x="14.2" y="17.2" width="10.6" height="5.6" rx="1" fill={arrow} />
      <polygon points="24,13.6 32.6,20 24,26.4" fill={arrow} />
    </svg>
  );
}
