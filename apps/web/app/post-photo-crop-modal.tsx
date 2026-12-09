"use client";

import { useCallback, useRef, useState } from "react";
import Cropper from "react-easy-crop";
import type { Area, MediaSize } from "react-easy-crop";
import { Modal } from "./modal";
import { getCroppedImageBlob } from "@/lib/crop-image";

// Feed photos render much larger than an avatar ever does, so this needs a
// cap generous enough to still look sharp full-width — but still a real
// cap, since an uncropped phone photo can be 4000px+ per side and
// react-easy-crop's output is full source resolution with no downscaling of
// its own.
const MAX_POST_PHOTO_OUTPUT_SIZE = 1920;

// react-easy-crop doesn't support dragging an arbitrary free-form rectangle —
// the crop window is always a fixed aspect ratio that the photo pans/zooms
// inside. "Original" isn't a special free-form mode, just that ratio set to
// the photo's own natural dimensions, so nothing is forced unless the poster
// actively picks Square or Portrait.
const ASPECT_OPTIONS = [
  { label: "Original", value: null },
  { label: "Square", value: 1 },
  { label: "Portrait", value: 4 / 5 },
] as const;

export function PostPhotoCropModal({
  imageSrc,
  onCancel,
  onSave,
}: {
  imageSrc: string;
  onCancel: () => void;
  onSave: (blob: Blob) => void | Promise<void>;
}) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [naturalAspect, setNaturalAspect] = useState(1);
  const [aspectChoice, setAspectChoice] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const effectiveAspect = aspectChoice ?? naturalAspect;

  // Same ref-based (not state-based) pattern as AvatarCropModal — onCropComplete
  // isn't guaranteed to have fired yet by the time someone taps "Use photo"
  // (depends on the image's own load/layout pass), and a `disabled` button
  // swallows that first fast tap entirely rather than just being briefly stale.
  const croppedAreaRef = useRef<Area | null>(null);
  const handleCropComplete = useCallback((_area: Area, areaPixels: Area) => {
    croppedAreaRef.current = areaPixels;
  }, []);

  function handleMediaLoaded(size: MediaSize) {
    setNaturalAspect(size.naturalWidth / size.naturalHeight);
  }

  function waitForCropArea(): Promise<Area> {
    if (croppedAreaRef.current) return Promise.resolve(croppedAreaRef.current);
    return new Promise((resolve, reject) => {
      const start = Date.now();
      const check = () => {
        if (croppedAreaRef.current) {
          resolve(croppedAreaRef.current);
        } else if (Date.now() - start > 5000) {
          reject(new Error("Photo is still loading — try again in a moment"));
        } else {
          requestAnimationFrame(check);
        }
      };
      check();
    });
  }

  async function handleSave() {
    setError(null);
    setSaving(true);
    try {
      const area = await waitForCropArea();
      const blob = await getCroppedImageBlob(imageSrc, area, 0, MAX_POST_PHOTO_OUTPUT_SIZE);
      await onSave(blob);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onCancel} widthClassName="max-w-md">
      <h2 className="mb-4 text-lg font-semibold text-foreground">Crop photo</h2>

      <div className="relative h-80 w-full overflow-hidden rounded-xl bg-black">
        <Cropper
          image={imageSrc}
          crop={crop}
          zoom={zoom}
          aspect={effectiveAspect}
          showGrid
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onCropComplete={handleCropComplete}
          onMediaLoaded={handleMediaLoaded}
        />
      </div>

      <div className="mt-3 flex gap-2">
        {ASPECT_OPTIONS.map((option) => (
          <button
            key={option.label}
            type="button"
            onClick={() => setAspectChoice(option.value)}
            className={`rounded-full border px-3 py-1 text-xs ${
              (aspectChoice ?? null) === option.value
                ? "border-olive-dark bg-input text-foreground"
                : "border-card-border text-muted hover:text-foreground"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <label className="mt-4 flex items-center gap-3 text-sm">
        <span className="w-14 text-muted">Zoom</span>
        <input
          type="range"
          min={1}
          max={3}
          step={0.01}
          value={zoom}
          onChange={(e) => setZoom(Number(e.target.value))}
          className="flex-1 accent-olive-dark"
        />
      </label>

      {error && <p className="mt-2 text-sm text-danger">{error}</p>}

      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 rounded-xl border border-card-border px-4 py-2 text-sm text-muted hover:text-foreground"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="flex-1 rounded-xl bg-olive-dark px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {saving ? "Saving…" : "Use photo"}
        </button>
      </div>
    </Modal>
  );
}
