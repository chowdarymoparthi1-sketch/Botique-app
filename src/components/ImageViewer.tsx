import { X } from 'lucide-react';

interface ImageViewerProps {
  images: { id: string; url: string }[];
  index: number | null;
  onClose: () => void;
  onNavigate: (index: number) => void;
}

// Full-screen in-app viewer for reference images. Replaces the old pattern of
// opening the image's raw storage URL in the system browser (target="_blank"),
// which is what made photos look like they were "opening in a website" instead
// of staying inside the app.
export default function ImageViewer({ images, index, onClose, onNavigate }: ImageViewerProps) {
  if (index === null) return null;
  const img = images[index];
  if (!img) return null;

  return (
    <div
      className="fixed inset-0 z-[100] bg-black flex flex-col"
      onClick={onClose}
    >
      <div className="flex items-center justify-between px-4 py-3 shrink-0" onClick={(e) => e.stopPropagation()}>
        <span className="text-white/70 text-sm">{index + 1} / {images.length}</span>
        <button onClick={onClose} className="text-white p-1">
          <X className="w-6 h-6" />
        </button>
      </div>
      <div className="flex-1 flex items-center justify-center overflow-hidden px-2">
        <img
          src={img.url}
          alt=""
          className="max-w-full max-h-full object-contain"
          onClick={(e) => e.stopPropagation()}
        />
      </div>
      {images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto px-4 py-3 shrink-0" onClick={(e) => e.stopPropagation()}>
          {images.map((thumb, i) => (
            <button
              key={thumb.id}
              onClick={() => onNavigate(i)}
              className={`w-14 h-14 rounded-lg overflow-hidden shrink-0 border-2 ${i === index ? 'border-gold' : 'border-transparent opacity-60'}`}
            >
              <img src={thumb.url} alt="" className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
