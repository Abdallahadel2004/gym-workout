import { useState } from 'react';
import { Dumbbell, Maximize2 } from 'lucide-react';
import { PhotoViewer } from './PhotoViewer.tsx';

interface ExercisePhotoProps {
  images: readonly string[];
  name: string;
  station: string;
  variant?: 'thumb' | 'fill' | 'detail';
  zoomable?: boolean;
}

export function ExercisePhoto({
  images,
  name,
  station,
  variant = 'fill',
  zoomable = false,
}: ExercisePhotoProps) {
  const [brokenPath, setBrokenPath] = useState<string | null>(null);
  const [viewedPath, setViewedPath] = useState<string | null>(null);
  const path = images[0];
  const boxClass = `photo-box photo-box-${variant}`;

  if (!path || brokenPath === path) {
    return (
      <div className={boxClass}>
        <div className="photo-fallback">
          <Dumbbell size={variant === 'thumb' ? 16 : 24} strokeWidth={1.5} aria-hidden="true" />
          {variant !== 'thumb' && <span>Photo unavailable</span>}
        </div>
      </div>
    );
  }

  const src = `${import.meta.env.BASE_URL}exercise-photos/${path}`;
  const photo = (
    <img
      src={src}
      alt={variant === 'thumb' ? '' : `${name} · ${station}`}
      loading={variant === 'detail' ? 'eager' : 'lazy'}
      decoding="async"
      className="photo-img"
      onError={() => setBrokenPath(path)}
    />
  );

  return (
    <div className={boxClass}>
      {zoomable ? (
        <button
          type="button"
          className="photo-open"
          aria-label={`View ${name} photo full screen`}
          onClick={() => setViewedPath(path)}
        >
          {photo}
          <span className="photo-zoom-badge" aria-hidden="true">
            <Maximize2 size={16} strokeWidth={1.8} />
          </span>
        </button>
      ) : photo}
      {viewedPath === path && (
        <PhotoViewer src={src} name={name} station={station} onClose={() => setViewedPath(null)} />
      )}
    </div>
  );
}
