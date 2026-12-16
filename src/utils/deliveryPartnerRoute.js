export function parseDeliveryPartnerRoute(pathname = '') {
  const clean = String(pathname || '').replace(/\/+$/, '');
  const match = /^\/delivery\/partner(?:\/([^/]+))?(?:\/([^/]+))?$/i.exec(clean);
  if (!match) return null;
  return {
    businessId: match[1] ? decodeURIComponent(match[1]).trim() : '',
    locationId: match[2] ? decodeURIComponent(match[2]).trim() : '',
  };
}

export function isDeliveryPartnerPath(pathname = '') {
  return /^\/delivery\/partner(?:\/|$)/i.test(String(pathname || ''));
}
