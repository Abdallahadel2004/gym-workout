import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Minus, Plus, X } from 'lucide-react';

interface PhotoViewerProps {
  src: string;
  name: string;
  station: string;
  onClose: () => void;
}

export function PhotoViewer({ src, name, station, onClose }: PhotoViewerProps) {
  const [zoomed, setZoomed] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  useLayoutEffect(() => {
    const view = scrollRef.current;
    if (view && zoomed) {
      view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2;
      view.scrollTop = (view.scrollHeight - view.clientHeight) / 2;
    }
  }, [zoomed]);

  return createPortal(
    <dialog
      ref={dialogRef}
      className="photo-viewer"
      aria-label={`${name} photo`}
      onClose={onClose}
      onClick={(event) => event.stopPropagation()}
    >
      <header className="photo-viewer-header">
        <div>
          <h2 className="section-title">{name}</h2>
          <p className="secondary-text">{station}</p>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-icon photo-viewer-close"
          aria-label="Close photo"
          onClick={() => dialogRef.current?.close()}
        >
          <X size={22} strokeWidth={1.8} />
        </button>
      </header>

      <div ref={scrollRef} className={`photo-viewer-scroll ${zoomed ? 'is-zoomed' : ''}`}>
        <img src={src} alt={`${name} · ${station}`} className="photo-viewer-img" />
      </div>

      <footer className="photo-viewer-footer">
        <button type="button" className="btn btn-secondary" onClick={() => setZoomed((prev) => !prev)}>
          {zoomed ? <Minus size={16} /> : <Plus size={16} />}
          {zoomed ? 'Zoom out' : 'Zoom in'}
        </button>
      </footer>
    </dialog>,
    document.body,
  );
}
