import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { ImagePlus, RotateCcw, Loader2 } from "lucide-react";

const AUTH_KEY = "leverify-circle-admin-auth";
const MAX_WIDTH = 1920;
const QUALITY = 0.82;

function loadLocalOverrides(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try { return JSON.parse(localStorage.getItem("leverify-image-overrides") || "{}"); } catch { return {}; }
}

function saveLocalOverride(id: string, value: string | null) {
  const all = loadLocalOverrides();
  if (value === null) delete all[id]; else all[id] = value;
  try {
    localStorage.setItem("leverify-image-overrides", JSON.stringify(all));
  } catch (err) {
    console.error("Image storage full — try a smaller image", err);
    alert("Storage limit reached. Try a smaller image.");
  }
  window.dispatchEvent(new Event("leverify-image-overrides"));
}

export function useIsAdmin() {
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    const check = () => setAdmin(typeof window !== "undefined" && sessionStorage.getItem(AUTH_KEY) === "ok");
    check();
    const onStorage = () => check();
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", check);
    window.addEventListener("leverify-admin-auth", check);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", check);
      window.removeEventListener("leverify-admin-auth", check);
    };
  }, []);
  return admin;
}

async function processImage(file: File): Promise<Blob> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = dataUrl;
  });

  const scale = Math.min(1, MAX_WIDTH / img.width);
  const width = Math.round(img.width * scale);
  const height = Math.round(img.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Unable to get canvas context.");
  ctx.drawImage(img, 0, 0, width, height);

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Image conversion failed."));
    }, "image/jpeg", QUALITY);
  });
}

type Props = {
  id: string;
  src: string;
  alt: string;
  className?: string;
  width?: number;
  height?: number;
  loading?: "lazy" | "eager";
};

function addCacheBuster(url: string) {
  try {
    const parsed = new URL(url);
    parsed.searchParams.set("v", Date.now().toString());
    return parsed.toString();
  } catch {
    return url;
  }
}

export function EditableImage({ id, src, alt, className, width, height, loading }: Props) {
  const isAdmin = useIsAdmin();
  const [override, setOverride] = useState<string | null>(null);
  const [overridePath, setOverridePath] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const previewRef = useRef<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const isSupabaseConfigured = Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY);

  useEffect(() => {
    const sync = async () => {
      const localOverride = loadLocalOverrides()[id] ?? null;
      setOverride(localOverride);
      setOverridePath(null);

      if (!isSupabaseConfigured) {
        return;
      }

      try {
        const response = await fetch(`/api/image-override?id=${encodeURIComponent(id)}`);
        if (response.ok) {
          const data = await response.json();
          if (data?.url) {
            const url = addCacheBuster(data.url);
            setOverride(url);
            setOverridePath(data.path ?? null);
            saveLocalOverride(id, url);
            return;
          }
        }
      } catch {
        // keep local override if fetch fails
      }
    };

    sync();
    const handleStorage = () => sync();
    window.addEventListener("leverify-image-overrides", handleStorage);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("leverify-image-overrides", handleStorage);
      window.removeEventListener("storage", handleStorage);
    };
  }, [id, isSupabaseConfigured]);

  async function onPick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);

    try {
      const blob = await processImage(file);
      // show an immediate local preview while upload happens
      try {
        const previewUrl = URL.createObjectURL(blob);
        previewRef.current = previewUrl;
        setOverride(previewUrl);
      } catch {}
      if (isSupabaseConfigured) {
        const formData = new FormData();
        formData.append("file", blob, `${id}.jpg`);

        const response = await fetch(`/api/upload-image?id=${encodeURIComponent(id)}`, {
          method: "POST",
          body: formData,
        });

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(errorText || "Upload failed");
        }

        const result = await response.json();
        const url = addCacheBuster(result.url);
        setOverride(url);
        saveLocalOverride(id, url);
        setOverridePath(result.path ?? `${id}.jpg`);
        // cleanup preview object URL if we created one
        if (previewRef.current) {
          try { URL.revokeObjectURL(previewRef.current); } catch {}
          previewRef.current = null;
        }
      } else {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
        saveLocalOverride(id, dataUrl);
        setOverride(dataUrl);
      }
    } catch (err) {
      console.error(err);
      const message = err instanceof Error ? err.message : JSON.stringify(err);
      alert(`Failed to upload image: ${message}`);
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  async function resetImage() {
    if (isSupabaseConfigured && overridePath) {
      const response = await fetch(`/api/image-override?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || "Reset failed");
      }
      saveLocalOverride(id, null);
      setOverride(null);
      setOverridePath(null);
    } else {
      saveLocalOverride(id, null);
      setOverride(null);
    }
  }

  const finalSrc = override ?? src;

  return (
    <>
      <img
        src={finalSrc}
        alt={alt}
        className={className}
        width={width}
        height={height}
        loading={loading}
      />
      {isAdmin && (
        <div className="absolute top-3 right-3 z-20 flex gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-full bg-foreground/90 text-background text-xs font-semibold px-3 py-1.5 shadow-elegant hover:bg-foreground disabled:opacity-60"
            title="Replace image (auto-resized and compressed)"
          >
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <ImagePlus className="size-3.5" />}
            {busy ? "Optimizing…" : "Edit"}
          </button>
          {finalSrc !== src && !busy && (
            <button
              type="button"
              onClick={resetImage}
              className="inline-flex items-center justify-center size-7 rounded-full bg-background/90 text-foreground shadow-elegant hover:bg-background"
              title="Reset to original"
            >
              <RotateCcw className="size-3.5" />
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={onPick} />
        </div>
      )}
    </>
  );
}
