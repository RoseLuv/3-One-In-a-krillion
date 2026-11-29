/** The endpoint renders the SVG, so no QR library ships to the browser. */
export function qrUrl(data: string, scale = 6): string {
  return `/api/qr.svg?data=${encodeURIComponent(data)}&scale=${scale}`;
}
