interface BrandMarkProps {
  variant?: 'light' | 'dark';
  showSlogan?: boolean;
  compact?: boolean;
}

export function BrandMark({
  variant = 'light',
  showSlogan = false,
  compact = false,
}: BrandMarkProps) {
  const textColor = variant === 'light' ? 'text-white' : 'text-[#0B192C]';
  const sloganColor = variant === 'light' ? 'text-slate-400' : 'text-[#475569]';
  const accentColor = '#147D8C';

  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className={`flex items-center justify-center rounded-lg shrink-0 ${
          variant === 'light' ? 'bg-white/10' : 'bg-[#0B192C]'
        } ${compact ? 'h-8 w-8' : 'h-9 w-9'}`}
        aria-hidden="true"
      >
        <svg
          width={compact ? '18' : '20'}
          height={compact ? '18' : '20'}
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M4.5 5.5L11.2 18.5C11.55 19.18 12.45 19.18 12.8 18.5L19.5 5.5"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M12 13.2L16.2 5.5"
            stroke={accentColor}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <div className="min-w-0 leading-none">
        <div
          className={`font-display font-extrabold tracking-tight ${textColor} ${
            compact ? 'text-[19px]' : 'text-[22px]'
          }`}
        >
          veyra<span className="text-[#147D8C]">.</span>
        </div>
        {showSlogan && (
          <p className={`mt-1 text-[11px] leading-tight truncate ${sloganColor}`}>
            Cada conversa, uma oportunidade.
          </p>
        )}
      </div>
    </div>
  );
}
