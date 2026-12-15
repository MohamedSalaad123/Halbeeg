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
      <rect width="40" height="40" rx="9.4" fill={bg} />
      {/* Left vertical pillar of H */}
      <rect x="10.3" y="10" width="4.4" height="20" rx="1.6" fill={pillar} />
      {/* Right vertical pillar of H */}
      <rect x="25" y="10" width="4.4" height="20" rx="1.6" fill={pillar} />
      {/* Forward Cargo Arrow forming the crossbar of H */}
      <rect x="14.7" y="17.5" width="10.6" height="5" rx="0.4" fill={arrow} />
      <polygon points="24.5,14.8 33,20 24.5,25.2" fill={arrow} />
    </svg>
  );
}
