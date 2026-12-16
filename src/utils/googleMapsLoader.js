import { fetchMapsConfig } from '../api/api';

let cachedPromise = null;
let cachedApiKey = null;

export async function resolveGoogleMapsApiKey() {
  const envKey =
    typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_GOOGLE_MAPS_API_KEY
      ? String(import.meta.env.VITE_GOOGLE_MAPS_API_KEY).trim()
      : '';
  if (envKey) return envKey;
  if (cachedApiKey) return cachedApiKey;

  try {
    const res = await fetchMapsConfig();
    const key = res?.google_maps_api_key ? String(res.google_maps_api_key).trim() : '';
    if (key) {
      cachedApiKey = key;
      return key;
    }
  } catch {
    // handled gracefully by caller
  }
  return '';
}

export function loadGoogleMapsApi() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Browser window is unavailable.'));
  }
  if (window.google && window.google.maps) {
    return Promise.resolve(window.google);
  }
  if (cachedPromise) return cachedPromise;

  cachedPromise = (async () => {
    const apiKey = await resolveGoogleMapsApiKey();
    if (!apiKey) {
      cachedPromise = null;
      const err = new Error('MISSING_API_KEY');
      err.code = 'MISSING_API_KEY';
      throw err;
    }

    return new Promise((resolve, reject) => {
      const existingScript = document.querySelector('script[data-iqpos-gmaps="true"]');
      if (existingScript && window.google && window.google.maps) {
        resolve(window.google);
        return;
      }

      const prevAuthFail = window.gm_authFailure;
      window.gm_authFailure = () => {
        cachedPromise = null;
        if (typeof prevAuthFail === 'function') prevAuthFail();
        reject(new Error('Google Maps API authentication failed. Please verify the API key.'));
      };

      const script = existingScript || document.createElement('script');
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places`;
      script.async = true;
      script.defer = true;
      script.dataset.iqposGmaps = 'true';

      script.onload = () => {
        if (window.google && window.google.maps) {
          resolve(window.google);
        } else {
          cachedPromise = null;
          reject(new Error('Google Maps failed to initialize.'));
        }
      };

      script.onerror = () => {
        cachedPromise = null;
        reject(new Error('Failed to load Google Maps JavaScript API.'));
      };

      if (!existingScript) {
        document.head.appendChild(script);
      }
    });
  })();

  return cachedPromise;
}
