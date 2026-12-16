export function parseNullableCoord(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'string' && raw.trim() === '') return null;
  const num = typeof raw === 'number' ? raw : Number(String(raw).trim());
  return Number.isFinite(num) ? num : null;
}

export function isValidLatLng(lat, lng) {
  const nLat = parseNullableCoord(lat);
  const nLng = parseNullableCoord(lng);
  if (nLat === null || nLng === null) return false;
  if (nLat < -90 || nLat > 90) return false;
  if (nLng < -180 || nLng > 180) return false;
  if (nLat === 0 && nLng === 0) return false;
  return true;
}

export function formatLatLng(lat, lng) {
  const nLat = parseNullableCoord(lat);
  const nLng = parseNullableCoord(lng);
  if (!isValidLatLng(nLat, nLng)) return '';
  return `${nLat.toFixed(6)}, ${nLng.toFixed(6)}`;
}
