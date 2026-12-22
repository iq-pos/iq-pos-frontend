import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  HiMapPin,
  HiXMark,
  HiCheck,
  HiExclamationTriangle,
  HiCheckCircle,
} from 'react-icons/hi2';
import { loadGoogleMapsJs } from '../utils/googleMapsLoader';

function hasCoord(lat, lng) {
  return (
    lat !== null &&
    lat !== undefined &&
    lat !== '' &&
    lng !== null &&
    lng !== undefined &&
    lng !== '' &&
    Number.isFinite(Number(lat)) &&
    Number.isFinite(Number(lng))
  );
}

/**
 * Requests browser GPS with a high-accuracy first attempt and an automatic
 * standard-accuracy fallback so Windows laptops and indoor devices still resolve.
 */
function requestBrowserPosition() {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject({ code: 0, message: 'Geolocation is not supported by your browser.' });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => resolve(pos),
      (err) => {
        // Don't retry if user explicitly denied permission.
        if (err && err.code === 1) {
          reject(err);
          return;
        }
        navigator.geolocation.getCurrentPosition(
          (fallbackPos) => resolve(fallbackPos),
          (fallbackErr) => reject(fallbackErr || err),
          { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 }
        );
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    );
  });
}

function formatGeolocationError(err) {
  if (!err) return 'Unable to detect your current location.';
  if (err.code === 1) {
    return 'Location permission denied. Allow location access in your browser site settings, or click the map to place a pin.';
  }
  if (err.code === 2) {
    return 'Location unavailable. Check that Windows/device Location Services are turned ON, or search your address above.';
  }
  if (err.code === 3) {
    return 'GPS request timed out. Try again or search your address above.';
  }
  return err.message || 'Unable to detect your current location.';
}

export default function CustomerLocationPickerModal({
  open,
  initialLatitude = null,
  initialLongitude = null,
  initialAddress = '',
  initialPlaceId = null,
  saving = false,
  onClose,
  onSave,
}) {
  const mapElRef = useRef(null);
  const searchHostRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerRef = useRef(null);
  const markerCtorRef = useRef(null);
  const geocoderRef = useRef(null);
  const pendingGpsRef = useRef(null);

  const [loadingMap, setLoadingMap] = useState(true);
  const [mapError, setMapError] = useState('');
  const [gpsStatus, setGpsStatus] = useState('');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [selected, setSelected] = useState(() => ({
    latitude: hasCoord(initialLatitude, initialLongitude) ? Number(initialLatitude) : null,
    longitude: hasCoord(initialLatitude, initialLongitude) ? Number(initialLongitude) : null,
    place_id: initialPlaceId || null,
    formatted_address: initialAddress || '',
  }));

  const reverseGeocode = useCallback((lat, lng, fallbackLabel = '') => {
    const geocoder = geocoderRef.current;
    if (!geocoder) return;
    geocoder.geocode({ location: { lat, lng } }, (results, status) => {
      if (status === 'OK' && results && results[0]) {
        setSelected((prev) => ({
          ...prev,
          latitude: Number(lat.toFixed(7)),
          longitude: Number(lng.toFixed(7)),
          place_id: results[0].place_id || prev.place_id || null,
          formatted_address: results[0].formatted_address || prev.formatted_address || fallbackLabel,
        }));
      } else if (fallbackLabel) {
        setSelected((prev) => ({
          ...prev,
          formatted_address: prev.formatted_address || fallbackLabel,
        }));
      }
    });
  }, []);

  const placePinOnMap = useCallback(
    (
      lat,
      lng,
      {
        centerMap = true,
        zoom = 17,
        geocode = true,
        placeId = null,
        formatted = '',
        fallbackLabel = '',
      } = {}
    ) => {
      const map = mapInstanceRef.current;
      const gmaps = window.google?.maps;
      const cleanLat = Number(lat.toFixed(7));
      const cleanLng = Number(lng.toFixed(7));

      setSelected({
        latitude: cleanLat,
        longitude: cleanLng,
        place_id: placeId,
        formatted_address: formatted || fallbackLabel || '',
      });

      if (!map || !gmaps) {
        pendingGpsRef.current = { lat: cleanLat, lng: cleanLng, zoom, geocode, placeId, formatted, fallbackLabel };
        return;
      }

      const pos = { lat: cleanLat, lng: cleanLng };
      if (!markerRef.current) {
        const MarkerCtor = markerCtorRef.current || gmaps.Marker;
        const mk = new MarkerCtor({
          position: pos,
          map,
          draggable: true,
          title: 'Delivery Location',
        });
        mk.addListener('dragend', (ev) => {
          const p = ev.latLng;
          setGpsStatus('');
          placePinOnMap(p.lat(), p.lng(), {
            centerMap: false,
            geocode: true,
            placeId: null,
            formatted: '',
          });
        });
        markerRef.current = mk;
      } else {
        markerRef.current.setPosition(pos);
      }

      if (centerMap) {
        map.panTo(pos);
        map.setZoom(zoom);
      }

      if (geocode) {
        reverseGeocode(cleanLat, cleanLng, fallbackLabel);
      }
    },
    [reverseGeocode]
  );

  useEffect(() => {
    if (!open) return;
    setSelected({
      latitude: hasCoord(initialLatitude, initialLongitude) ? Number(initialLatitude) : null,
      longitude: hasCoord(initialLatitude, initialLongitude) ? Number(initialLongitude) : null,
      place_id: initialPlaceId || null,
      formatted_address: initialAddress || '',
    });
    setMapError('');
    setGpsStatus('');
    setLoadingMap(true);
    pendingGpsRef.current = null;

    let cancelled = false;
    let searchEl = null;

    async function init() {
      try {
        const gmaps = await loadGoogleMapsJs();
        if (cancelled || !mapElRef.current || !mapElRef.current.isConnected) return;

        // Import libraries using Google's recommended loading=async API
        const [{ Map }, markerLib, placesLib, geocodingLib] = await Promise.all([
          typeof gmaps.importLibrary === 'function'
            ? gmaps.importLibrary('maps')
            : Promise.resolve({ Map: gmaps.Map }),
          typeof gmaps.importLibrary === 'function'
            ? gmaps.importLibrary('marker')
            : Promise.resolve({ Marker: gmaps.Marker }),
          typeof gmaps.importLibrary === 'function'
            ? gmaps.importLibrary('places')
            : Promise.resolve(gmaps.places || {}),
          typeof gmaps.importLibrary === 'function'
            ? gmaps.importLibrary('geocoding')
            : Promise.resolve({ Geocoder: gmaps.Geocoder }),
        ]);

        // Re-check connectedness after async imports (prevents IntersectionObserver errors)
        if (cancelled || !mapElRef.current || !mapElRef.current.isConnected) return;

        const initHasCoords = hasCoord(initialLatitude, initialLongitude);
        const center = initHasCoords
          ? { lat: Number(initialLatitude), lng: Number(initialLongitude) }
          : { lat: 13.0827, lng: 80.2707 };

        markerCtorRef.current = markerLib?.Marker || gmaps.Marker;
        const GeocoderCtor = geocodingLib?.Geocoder || gmaps.Geocoder;
        geocoderRef.current = GeocoderCtor ? new GeocoderCtor() : null;

        const map = new Map(mapElRef.current, {
          center,
          zoom: initHasCoords ? 16 : 12,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
        });
        mapInstanceRef.current = map;

        if (pendingGpsRef.current) {
          const p = pendingGpsRef.current;
          pendingGpsRef.current = null;
          placePinOnMap(p.lat, p.lng, {
            centerMap: true,
            zoom: p.zoom || 17,
            geocode: p.geocode,
            placeId: p.placeId,
            formatted: p.formatted,
            fallbackLabel: p.fallbackLabel,
          });
        } else if (initHasCoords) {
          placePinOnMap(center.lat, center.lng, {
            centerMap: false,
            geocode: !initialAddress,
            placeId: initialPlaceId || null,
            formatted: initialAddress || '',
          });
        }

        map.addListener('click', (ev) => {
          setGpsStatus('');
          placePinOnMap(ev.latLng.lat(), ev.latLng.lng(), {
            centerMap: false,
            geocode: true,
            placeId: null,
            formatted: '',
          });
        });

        // Mount modern PlaceAutocompleteElement (required for new Google Cloud projects post-March 2025)
        const host = searchHostRef.current;
        if (host && host.isConnected) {
          host.innerHTML = '';
          const PlaceAutocompleteElement = placesLib?.PlaceAutocompleteElement;
          if (PlaceAutocompleteElement) {
            searchEl = new PlaceAutocompleteElement({});
            searchEl.style.width = '100%';
            searchEl.style.display = 'block';
            searchEl.style.colorScheme = 'light';
            searchEl.setAttribute('placeholder', 'Search street, landmark, or area...');

            const handlePlaceEvent = async (ev) => {
              try {
                const place = ev?.placePrediction
                  ? ev.placePrediction.toPlace()
                  : ev?.place;
                if (!place) return;
                if (typeof place.fetchFields === 'function') {
                  await place.fetchFields({
                    fields: ['displayName', 'formattedAddress', 'location', 'id'],
                  });
                }
                const loc = place.location;
                if (!loc) return;
                const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
                const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
                if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
                setGpsStatus('');
                setMapError('');
                placePinOnMap(lat, lng, {
                  centerMap: true,
                  zoom: 17,
                  geocode: false,
                  placeId: place.id || null,
                  formatted: place.formattedAddress || place.displayName || '',
                });
              } catch (err) {
                setMapError(err?.message || 'Could not load selected place details.');
              }
            };

            searchEl.addEventListener('gmp-select', handlePlaceEvent);
            searchEl.addEventListener('gmp-placeselect', handlePlaceEvent);
            host.appendChild(searchEl);
          } else {
            const fallbackInput = document.createElement('input');
            fallbackInput.type = 'text';
            fallbackInput.placeholder = 'Search unavailable — click map or use GPS';
            fallbackInput.disabled = true;
            fallbackInput.style.cssText =
              'width:100%;height:40px;padding:0 12px;border-radius:10px;border:1.5px solid #cbd5e1;background:#f1f5f9;font-size:13px;box-sizing:border-box;';
            host.appendChild(fallbackInput);
          }
        }

        setLoadingMap(false);
      } catch (err) {
        if (cancelled) return;
        setMapError(err?.message || 'Unable to load Google Maps.');
        setLoadingMap(false);
      }
    }

    init();

    return () => {
      cancelled = true;
      if (searchEl && searchEl.parentNode) {
        searchEl.parentNode.removeChild(searchEl);
      }
      markerRef.current = null;
      mapInstanceRef.current = null;
    };
  }, [open, initialLatitude, initialLongitude, initialAddress, initialPlaceId, placePinOnMap]);

  if (!open) return null;

  const handleUseCurrentLocation = async () => {
    setGpsLoading(true);
    setMapError('');
    setGpsStatus('');
    try {
      const pos = await requestBrowserPosition();
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      const accuracy = Math.round(pos.coords.accuracy || 0);
      setGpsLoading(false);
      placePinOnMap(lat, lng, {
        centerMap: true,
        zoom: 17,
        geocode: true,
        placeId: null,
        formatted: '',
        fallbackLabel: 'Current GPS location',
      });
      setGpsStatus(
        accuracy > 0
          ? `Current location detected (±${accuracy} m). Drag the pin if needed.`
          : 'Current location detected. Drag the pin if needed.'
      );
    } catch (err) {
      setGpsLoading(false);
      setMapError(formatGeolocationError(err));
    }
  };

  const canSave = hasCoord(selected.latitude, selected.longitude) && !saving;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Select Delivery Location"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.58)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '14px',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '640px',
          maxHeight: '92vh',
          background: '#ffffff',
          borderRadius: '20px',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 24px 64px rgba(15, 23, 42, 0.28)',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '14px 18px',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            background: '#f0fdf4',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '11px',
                background: '#ffffff',
                border: '1px solid #bbf7d0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <HiMapPin size={20} color="#16a34a" />
            </div>
            <div>
              <div style={{ fontSize: '15.5px', fontWeight: 800, color: '#0f172a' }}>
                Select Delivery Location
              </div>
              <div style={{ fontSize: '12px', color: '#475569' }}>
                Search your address, tap Use GPS, or drag the pin
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              border: '1px solid #e2e8f0',
              background: '#ffffff',
              color: '#475569',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <HiXMark size={18} />
          </button>
        </div>

        {/* Search Toolbar (PlaceAutocompleteElement host + Use GPS) */}
        <div
          style={{
            padding: '10px 14px',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            gap: '8px',
            alignItems: 'center',
            flexWrap: 'wrap',
            background: '#ffffff',
            zIndex: 5,
          }}
        >
          <div ref={searchHostRef} style={{ flex: '1 1 220px', minHeight: '40px' }} />
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={gpsLoading}
            style={{
              height: '40px',
              padding: '0 14px',
              borderRadius: '10px',
              border: '1.5px solid #16a34a',
              background: '#f0fdf4',
              color: '#15803d',
              fontSize: '12.5px',
              fontWeight: 700,
              cursor: gpsLoading ? 'not-allowed' : 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            {gpsLoading ? 'Locating…' : 'Use GPS'}
          </button>
        </div>

        {/* Map Canvas */}
        <div style={{ position: 'relative', flex: 1, minHeight: '320px', background: '#f1f5f9' }}>
          <div ref={mapElRef} style={{ width: '100%', height: '340px' }} />
          {loadingMap && !mapError && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'rgba(248, 250, 252, 0.92)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '13.5px',
                fontWeight: 600,
                color: '#475569',
              }}
            >
              Loading Google Maps…
            </div>
          )}
          {gpsStatus && !mapError && (
            <div
              style={{
                position: 'absolute',
                left: '12px',
                right: '12px',
                bottom: '12px',
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                color: '#166534',
                borderRadius: '10px',
                padding: '8px 12px',
                fontSize: '12px',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '7px',
              }}
            >
              <HiCheckCircle size={17} style={{ flexShrink: 0 }} />
              <span>{gpsStatus}</span>
            </div>
          )}
          {mapError && (
            <div
              style={{
                position: 'absolute',
                left: '12px',
                right: '12px',
                bottom: '12px',
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                borderRadius: '12px',
                padding: '10px 12px',
                fontSize: '12.5px',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <HiExclamationTriangle size={18} style={{ flexShrink: 0 }} />
              <span>{mapError}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '12px 16px',
            borderTop: '1px solid #e2e8f0',
            background: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ flex: '1 1 220px', minWidth: 0 }}>
            <div
              style={{
                fontSize: '13px',
                fontWeight: 700,
                color: '#0f172a',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {selected.formatted_address ||
                (hasCoord(selected.latitude, selected.longitude)
                  ? 'Pin placed on map'
                  : 'Tap, search, or use GPS to select a pin')}
            </div>
            <div style={{ fontSize: '11.5px', color: '#64748b' }}>
              {hasCoord(selected.latitude, selected.longitude)
                ? `${Number(selected.latitude).toFixed(6)}, ${Number(selected.longitude).toFixed(6)}`
                : 'Location is optional — you can still order without saving'}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              style={{
                height: '40px',
                padding: '0 14px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#334155',
                fontSize: '13px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canSave}
              onClick={() => onSave(selected)}
              style={{
                height: '40px',
                padding: '0 16px',
                borderRadius: '10px',
                border: 'none',
                background: canSave ? '#16a34a' : '#94a3b8',
                color: '#ffffff',
                fontSize: '13px',
                fontWeight: 700,
                cursor: canSave ? 'pointer' : 'not-allowed',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <HiCheck size={16} />
              <span>{saving ? 'Saving…' : 'Save Location'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
