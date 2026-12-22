let mapsPromise = null;

export function getGoogleMapsApiKey() {
  if (typeof import.meta !== 'undefined' && import.meta.env) {
    return String(import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  }
  return '';
}

/**
 * Lazy-loads the Google Maps JavaScript API using Google's recommended
 * `loading=async` pattern so libraries (`maps`, `places`, `geocoding`) are
 * imported on demand only when Add Location / View Location is opened.
 */
export function loadGoogleMapsJs() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Maps requires a browser environment.'));
  }
  if (window.google?.maps?.importLibrary) {
    return Promise.resolve(window.google.maps);
  }
  if (mapsPromise) return mapsPromise;

  const apiKey = getGoogleMapsApiKey();
  if (!apiKey) {
    return Promise.reject(
      new Error('Google Maps API key is not configured (set VITE_GOOGLE_MAPS_API_KEY).')
    );
  }

  mapsPromise = new Promise((resolve, reject) => {
    const callbackName = '__iqPosGoogleMapsInit';
    window[callbackName] = () => {
      if (window.google?.maps) {
        resolve(window.google.maps);
      } else {
        mapsPromise = null;
        reject(new Error('Google Maps failed to initialize.'));
      }
      try {
        delete window[callbackName];
      } catch {
        // ignore
      }
    };

    const existing = document.querySelector('script[data-iqpos-google-maps="1"]');
    if (existing) {
      if (window.google?.maps?.importLibrary) {
        resolve(window.google.maps);
      }
      return;
    }

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places&loading=async&callback=${callbackName}`;
    script.async = true;
    script.defer = true;
    script.setAttribute('data-iqpos-google-maps', '1');
    script.onerror = () => {
      mapsPromise = null;
      reject(new Error('Unable to load Google Maps JavaScript API. Please check your connection and API key.'));
    };
    document.head.appendChild(script);
  });

  return mapsPromise;
}
