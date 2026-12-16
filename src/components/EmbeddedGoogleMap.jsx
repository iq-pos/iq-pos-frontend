import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { HiMagnifyingGlass, HiOutlineMapPin } from 'react-icons/hi2';
import { searchMapLocations } from '../api/api';
import { loadGoogleMapsApi, resolveGoogleMapsApiKey } from '../utils/googleMapsLoader';
import { formatLatLng, isValidLatLng, parseNullableCoord } from '../utils/geo';

function createLeafletPinIcon(color = '#059669', label = '') {
  const safeLabel = String(label || '').replace(/[<>&"]/g, '');
  return L.divIcon({
    className: 'iqpos-leaflet-pin',
    html: `<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;background:${color};border:2.5px solid #ffffff;box-shadow:0 3px 10px rgba(15,23,42,0.35);transform:rotate(-45deg);display:flex;align-items:center;justify-content:center;"><span style="transform:rotate(45deg);color:#ffffff;font-weight:800;font-size:11px;line-height:1;">${safeLabel}</span></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 28],
    popupAnchor: [0, -28],
  });
}

function escapeHtml(raw) {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Embedded Map React component (zero external browser/Maps redirects, zero routing/navigation).
 * Automatically uses Google Maps JS API if an API key is configured, or key-free
 * embedded Leaflet + CARTO basemaps + OpenStreetMap search when no API key is set.
 * - mode="picker": search address/place, click map or drag marker to select exact lat/lng.
 * - mode="viewer": read-only interactive map centered on saved marker coordinates.
 */
export default function EmbeddedGoogleMap({
  mode = 'picker',
  latitude = null,
  longitude = null,
  markerTitle = 'Selected Location',
  onLocationSelect,
  height = 340,
  searchPlaceholder = 'Search street, area, or landmark...',
}) {
  const mapContainerRef = useRef(null);
  const searchInputRef = useRef(null);

  // Engine refs ('google' | 'leaflet')
  const engineRef = useRef('leaflet');
  const googleMapRef = useRef(null);
  const googleMarkerRef = useRef(null);
  const googleGeocoderRef = useRef(null);
  const leafletMapRef = useRef(null);
  const leafletMarkerRef = useRef(null);

  const onSelectRef = useRef(onLocationSelect);
  useEffect(() => {
    onSelectRef.current = onLocationSelect;
  }, [onLocationSelect]);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [searchText, setSearchText] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [searchError, setSearchError] = useState('');
  const [selectedCoords, setSelectedCoords] = useState(() => {
    const lat = parseNullableCoord(latitude);
    const lng = parseNullableCoord(longitude);
    return isValidLatLng(lat, lng) ? { lat, lng } : null;
  });

  const moveSelectedPin = (lat, lng, shouldPan = true) => {
    const cleanLat = Number(Number(lat).toFixed(7));
    const cleanLng = Number(Number(lng).toFixed(7));
    if (!isValidLatLng(cleanLat, cleanLng)) return;

    if (engineRef.current === 'google' && googleMapRef.current && window.google?.maps) {
      const pos = { lat: cleanLat, lng: cleanLng };
      if (!googleMarkerRef.current) {
        googleMarkerRef.current = new window.google.maps.Marker({
          position: pos,
          map: googleMapRef.current,
          draggable: mode === 'picker',
          title: markerTitle,
        });
        if (mode === 'picker') {
          googleMarkerRef.current.addListener('dragend', (ev) => {
            if (!ev?.latLng) return;
            moveSelectedPin(ev.latLng.lat(), ev.latLng.lng(), false);
          });
        }
      } else {
        googleMarkerRef.current.setPosition(pos);
      }
      if (shouldPan) {
        googleMapRef.current.panTo(pos);
        if (googleMapRef.current.getZoom() < 15) googleMapRef.current.setZoom(16);
      }
    } else if (engineRef.current === 'leaflet' && leafletMapRef.current) {
      const pos = [cleanLat, cleanLng];
      if (!leafletMarkerRef.current) {
        leafletMarkerRef.current = L.marker(pos, {
          draggable: mode === 'picker',
          icon: createLeafletPinIcon(mode === 'picker' ? '#059669' : '#dc2626', mode === 'picker' ? '•' : 'C'),
          title: markerTitle,
        }).addTo(leafletMapRef.current);

        if (mode === 'picker') {
          leafletMarkerRef.current.on('dragend', () => {
            const ll = leafletMarkerRef.current?.getLatLng();
            if (!ll) return;
            moveSelectedPin(ll.lat, ll.lng, false);
          });
        } else {
          leafletMarkerRef.current.bindPopup(
            `<div style="font-size:12.5px;font-weight:700;color:#0f172a;">${escapeHtml(markerTitle || 'Customer Location')}</div>`
          );
        }
      } else {
        leafletMarkerRef.current.setLatLng(pos);
      }
      if (shouldPan) {
        const nextZoom = Math.max(leafletMapRef.current.getZoom() || 0, 16);
        leafletMapRef.current.setView(pos, nextZoom);
      }
    }

    setSelectedCoords({ lat: cleanLat, lng: cleanLng });
    if (mode === 'picker') {
      onSelectRef.current?.(cleanLat, cleanLng);
    }
  };

  useEffect(() => {
    let cancelled = false;
    let resizeTimer = null;

    const cleanupInstances = () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
      }
      leafletMarkerRef.current = null;
      googleMarkerRef.current = null;
      googleMapRef.current = null;
    };

    async function setupMap() {
      if (mode === 'viewer' && !isValidLatLng(latitude, longitude)) {
        setLoading(false);
        setErrorMsg('Saved coordinates are unavailable.');
        return;
      }

      setLoading(true);
      setErrorMsg('');

      const initLat = parseNullableCoord(latitude);
      const initLng = parseNullableCoord(longitude);
      const hasInitial = isValidLatLng(initLat, initLng);

      const apiKey = await resolveGoogleMapsApiKey();
      if (cancelled || !mapContainerRef.current) return;

      if (apiKey) {
        try {
          const google = await loadGoogleMapsApi();
          if (cancelled || !mapContainerRef.current) return;

          engineRef.current = 'google';
          const initialCenter = hasInitial
            ? { lat: initLat, lng: initLng }
            : { lat: 20.5937, lng: 78.9629 };

          const map = new google.maps.Map(mapContainerRef.current, {
            center: initialCenter,
            zoom: hasInitial ? 16 : 4,
            streetViewControl: false,
            fullscreenControl: false,
            mapTypeControl: true,
          });
          googleMapRef.current = map;
          googleGeocoderRef.current = new google.maps.Geocoder();

          if (hasInitial) {
            moveSelectedPin(initLat, initLng, false);
          }

          if (mode === 'picker') {
            map.addListener('click', (ev) => {
              if (!ev?.latLng) return;
              setSearchError('');
              moveSelectedPin(ev.latLng.lat(), ev.latLng.lng(), false);
            });

            if (searchInputRef.current && google.maps.places?.Autocomplete) {
              const autocomplete = new google.maps.places.Autocomplete(searchInputRef.current);
              autocomplete.bindTo('bounds', map);
              autocomplete.addListener('place_changed', () => {
                const place = autocomplete.getPlace();
                if (place?.geometry?.location) {
                  setSearchError('');
                  setSearchResults([]);
                  moveSelectedPin(
                    place.geometry.location.lat(),
                    place.geometry.location.lng(),
                    true
                  );
                }
              });
            }
          } else if (googleMarkerRef.current) {
            const infoWin = new google.maps.InfoWindow({
              content: `<div style="font-size:12.5px;font-weight:700;color:#0f172a;">${escapeHtml(markerTitle || 'Customer Location')}</div>`,
            });
            googleMarkerRef.current.addListener('click', () => infoWin.open(map, googleMarkerRef.current));
          }

          setLoading(false);
          return;
        } catch {
          if (cancelled || !mapContainerRef.current) return;
          // Fall through cleanly to key-free Leaflet map if Google JS fails
        }
      }

      // Key-free embedded Leaflet + CARTO basemap
      engineRef.current = 'leaflet';
      const initialCenter = hasInitial ? [initLat, initLng] : [20.5937, 78.9629];
      const map = L.map(mapContainerRef.current, {
        center: initialCenter,
        zoom: hasInitial ? 16 : 4,
        zoomControl: true,
      });

      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; OpenStreetMap &copy; CARTO',
        subdomains: 'abcd',
        maxZoom: 20,
      }).addTo(map);

      // Keep users inside the React app if attribution links are clicked
      map.getContainer().addEventListener('click', (ev) => {
        const link = ev.target?.closest?.('.leaflet-control-attribution a');
        if (link) ev.preventDefault();
      });

      leafletMapRef.current = map;

      if (hasInitial) {
        moveSelectedPin(initLat, initLng, false);
      }

      if (mode === 'picker') {
        map.on('click', (ev) => {
          if (!ev?.latlng) return;
          setSearchError('');
          setSearchResults([]);
          moveSelectedPin(ev.latlng.lat, ev.latlng.lng, false);
        });
      }

      resizeTimer = setTimeout(() => {
        try {
          map.invalidateSize();
        } catch {
          // ignore
        }
      }, 150);

      setLoading(false);
    }

    setupMap();
    return () => {
      cancelled = true;
      cleanupInstances();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, latitude, longitude, markerTitle]);

  const handleAddressSearch = async (e) => {
    e?.preventDefault();
    const q = searchText.trim();
    if (!q) return;
    setSearchError('');
    setSearchResults([]);

    if (engineRef.current === 'google' && googleGeocoderRef.current) {
      setSearching(true);
      googleGeocoderRef.current.geocode({ address: q }, (results, status) => {
        setSearching(false);
        if (status === 'OK' && results?.[0]?.geometry?.location) {
          const loc = results[0].geometry.location;
          moveSelectedPin(loc.lat(), loc.lng(), true);
        } else {
          setSearchError('No matching location found. Try a broader address or tap directly on the map.');
        }
      });
      return;
    }

    if (q.length < 2) {
      setSearchError('Please enter at least 2 characters to search.');
      return;
    }

    setSearching(true);
    try {
      const results = await searchMapLocations(q);
      if (results.length > 0) {
        setSearchResults(results);
        moveSelectedPin(results[0].latitude, results[0].longitude, true);
      } else {
        setSearchError('No matching location found. Try a nearby landmark or tap directly on the map.');
      }
    } catch {
      setSearchError('Search is temporarily unavailable. Tap directly on the map to place the pin.');
    } finally {
      setSearching(false);
    }
  };

  if (errorMsg) {
    return (
      <div
        style={{
          padding: '20px',
          borderRadius: '14px',
          background: '#fef2f2',
          border: '1px solid #fecaca',
          color: '#991b1b',
          textAlign: 'center',
          fontSize: '13px',
          fontWeight: 600,
        }}
      >
        {errorMsg}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%' }}>
      {mode === 'picker' && (
        <div>
          <form
            onSubmit={handleAddressSearch}
            style={{
              display: 'flex',
              gap: '8px',
              alignItems: 'center',
              background: '#ffffff',
              border: '1.5px solid #cbd5e1',
              borderRadius: '12px',
              padding: '6px 8px',
            }}
          >
            <HiMagnifyingGlass size={18} color="#64748b" style={{ flexShrink: 0 }} />
            <input
              ref={searchInputRef}
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={searchPlaceholder}
              style={{
                flex: 1,
                border: 'none',
                outline: 'none',
                fontSize: '13.5px',
                fontWeight: 600,
                color: '#0f172a',
                background: 'transparent',
                minWidth: 0,
              }}
            />
            <button
              type="submit"
              disabled={searching}
              style={{
                border: 'none',
                background: '#059669',
                color: '#ffffff',
                borderRadius: '8px',
                padding: '7px 12px',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: searching ? 'wait' : 'pointer',
                opacity: searching ? 0.75 : 1,
                flexShrink: 0,
              }}
            >
              {searching ? 'Searching...' : 'Search'}
            </button>
          </form>

          {searchResults.length > 0 && (
            <div
              style={{
                marginTop: '6px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                maxHeight: '145px',
                overflowY: 'auto',
              }}
            >
              {searchResults.map((item, idx) => (
                <button
                  key={`${item.latitude}-${item.longitude}-${idx}`}
                  type="button"
                  onClick={() => {
                    moveSelectedPin(item.latitude, item.longitude, true);
                    setSearchResults([]);
                  }}
                  style={{
                    display: 'block',
                    width: '100%',
                    textAlign: 'left',
                    padding: '8px 10px',
                    background: 'transparent',
                    border: 'none',
                    borderBottom: idx < searchResults.length - 1 ? '1px solid #f1f5f9' : 'none',
                    fontSize: '12.5px',
                    fontWeight: 600,
                    color: '#0f172a',
                    cursor: 'pointer',
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}

          {searchError && (
            <div style={{ marginTop: '6px', fontSize: '12px', color: '#dc2626', fontWeight: 600 }}>
              {searchError}
            </div>
          )}
        </div>
      )}

      <div
        style={{
          position: 'relative',
          width: '100%',
          height: `${height}px`,
          borderRadius: '14px',
          overflow: 'hidden',
          border: '1.5px solid #cbd5e1',
          background: '#f8fafc',
        }}
      >
        {loading && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'rgba(248, 250, 252, 0.9)',
              zIndex: 500,
              fontSize: '13px',
              fontWeight: 700,
              color: '#475569',
            }}
          >
            Loading Map...
          </div>
        )}
        <div ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          fontSize: '12.5px',
          fontWeight: 700,
          color: selectedCoords ? '#065f46' : '#64748b',
          background: selectedCoords ? '#ecfdf5' : '#f8fafc',
          border: `1px solid ${selectedCoords ? '#a7f3d0' : '#e2e8f0'}`,
          borderRadius: '10px',
          padding: '8px 10px',
        }}
      >
        <HiOutlineMapPin size={16} style={{ flexShrink: 0 }} />
        <span>
          {selectedCoords
            ? mode === 'picker'
              ? `Pinned Coordinates: ${formatLatLng(selectedCoords.lat, selectedCoords.lng)} (drag marker to adjust)`
              : `Saved Location: ${formatLatLng(selectedCoords.lat, selectedCoords.lng)}`
            : 'Search or tap on the map to place your location marker'}
        </span>
      </div>
    </div>
  );
}
