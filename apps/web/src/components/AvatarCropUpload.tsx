"use client";

import { useCallback, useState } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { cropToAvatarWebp } from "../lib/cropImage";

type Props = {
  disabled?: boolean;
  onFileReady: (file: File) => void;
};

/**
 * Round 1:1 cropper → 512 WebP File for Appwrite Storage `avatars` bucket.
 */
export default function AvatarCropUpload({ disabled, onFileReady }: Props) {
  const [src, setSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<string | null>(null);

  const onFile = useCallback((file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setHint("Choose an image file");
      return;
    }
    setHint(null);
    const url = URL.createObjectURL(file);
    setSrc((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setArea(null);
  }, []);

  async function applyCrop() {
    if (!src || !area) return;
    setBusy(true);
    setHint(null);
    try {
      const file = await cropToAvatarWebp(src, area, 512);
      onFileReady(file);
      setHint("Crop ready — Save changes to upload");
    } catch (err) {
      setHint(err instanceof Error ? err.message : "Crop failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="avatar-crop">
      <label className="profile-ghost-btn inline-flex cursor-pointer">
        Choose photo
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          disabled={disabled || busy}
          onChange={(e) => onFile(e.target.files?.[0] ?? null)}
        />
      </label>

      {src ? (
        <>
          <div className="avatar-crop-stage">
            <Cropper
              image={src}
              crop={crop}
              zoom={zoom}
              aspect={1}
              cropShape="round"
              showGrid={false}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={(_, pixels) => setArea(pixels)}
            />
          </div>
          <label className="avatar-crop-zoom">
            Zoom
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              disabled={disabled || busy}
            />
          </label>
          <button
            type="button"
            className="vx-cta !px-3.5 !py-2 !text-[0.78rem]"
            onClick={applyCrop}
            disabled={disabled || busy || !area}
          >
            {busy ? "Cropping…" : "Apply crop"}
          </button>
        </>
      ) : (
        <p className="mt-3 text-sm text-[#64748B]">
          Upload a square-friendly photo, then crop to a circle. Saved as 512
          WebP to the Appwrite <code>avatars</code> bucket.
        </p>
      )}
      {hint && (
        <p className="mt-2 text-sm text-[#A5B4FC]" role="status">
          {hint}
        </p>
      )}
    </div>
  );
}
