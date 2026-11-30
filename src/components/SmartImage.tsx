import { useEffect, useMemo, useState } from 'react';
import { Package } from 'lucide-react';
import { sanitizeHttpUrl } from '../services/sheetsApi';

interface SmartImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

function extractDriveFileId(url: string): string | null {
  const lh3Match = url.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/);
  if (lh3Match?.[1]) return lh3Match[1];

  const ucMatch = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (ucMatch?.[1]) return ucMatch[1];

  const fileMatch = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch?.[1]) return fileMatch[1];

  return null;
}

export function SmartImage({ src, alt, className = '', fallbackTitle }: SmartImageProps) {
  const safeUrl = useMemo(() => sanitizeHttpUrl(src), [src]);
  const [attemptIndex, setAttemptIndex] = useState(0);

  const candidates = useMemo(() => {
    if (!safeUrl) return [];
    const list = [safeUrl];
    const driveId = extractDriveFileId(safeUrl);
    if (driveId) {
      const thumbUrl = `https://drive.google.com/thumbnail?id=${driveId}&sz=w1200`;
      const lh3Url = `https://lh3.googleusercontent.com/d/${driveId}=w1200`;
      if (!list.includes(lh3Url)) list.push(lh3Url);
      if (!list.includes(thumbUrl)) list.push(thumbUrl);
    }
    return list;
  }, [safeUrl]);

  useEffect(() => {
    setAttemptIndex(0);
  }, [safeUrl]);

  const currentSrc = candidates[attemptIndex];

  if (!currentSrc) {
    return (
      <div
        className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-slate-50 to-slate-100 p-4 text-center text-slate-400 ${className}`}
        role="img"
        aria-label={alt || fallbackTitle || 'Product image'}
      >
        <Package className="mb-2 h-8 w-8 stroke-[1.5] text-slate-300" />
        <span className="line-clamp-2 max-w-[16ch] text-xs font-medium text-slate-500">
          {fallbackTitle || 'Smart Buy Product'}
        </span>
      </div>
    );
  }

  return (
    <img
      src={currentSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => {
        setAttemptIndex((prev) => prev + 1);
      }}
      className={className}
    />
  );
}
