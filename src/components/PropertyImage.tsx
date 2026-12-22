import { useState } from 'react';
import { Building2 } from 'lucide-react';

interface PropertyImageProps {
  src: string;
  alt: string;
  title?: string;
  neighborhood?: string;
  className?: string;
}

export function PropertyImage({
  src,
  alt,
  title,
  neighborhood,
  className = 'w-full h-44',
}: PropertyImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center bg-[#E8EEF3] text-[#475569] px-4 text-center overflow-hidden ${className}`}
        role="img"
        aria-label={alt}
      >
        <Building2 className="w-7 h-7 text-[#147D8C] mb-1.5" strokeWidth={1.6} />
        {neighborhood && (
          <span className="text-xs font-medium text-[#0B192C] truncate max-w-full">
            {neighborhood}
          </span>
        )}
        {title && (
          <span className="text-[11px] text-[#475569] truncate max-w-full mt-0.5">
            {title}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover bg-[#E8EEF3] ${className}`}
      loading="lazy"
    />
  );
}
