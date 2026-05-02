export function getPdfTitle(url) {
  try {
    const parsed = new URL(url);
    const pathname = decodeURIComponent(parsed.pathname);
    const filename = pathname.split("/").filter(Boolean).pop();
    return filename || "PDF";
  } catch {
    return "PDF";
  }
}
