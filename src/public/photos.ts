export function publicPhotoUrl(path?: string | null): string | null {
  const base = import.meta.env.VITE_SUPABASE_URL;
  if (!path || !base) return null;
  const encoded = path
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");
  return `${String(base).replace(/\/$/, "")}/storage/v1/object/public/product-photos/${encoded}`;
}
