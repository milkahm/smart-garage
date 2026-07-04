import React, { useState } from 'react';
import API from '../utils/api'; 

export default function MapSearch({ lat, lng }) {
  const [places, setPlaces] = useState([]);
  const [origin, setOrigin] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const getCurrentLocation = () => {
    return new Promise((resolve, reject) => {
      if (lat && lng) {
        resolve({ lat, lng });
        return;
      }

      if (!navigator.geolocation) {
        reject(new Error('Geolocation is not supported by this browser'));
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          });
        },
        () => reject(new Error('Location permission denied or unavailable')),
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });
  };

  const search = async (type) => {
    setError('');
    setLoading(true);
    try {
      const coords = await getCurrentLocation();
      setOrigin(coords);
      const res = await API.get(`/places/nearby?lat=${coords.lat}&lng=${coords.lng}&type=${type}`);
      setPlaces(res.data.results || []);
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.message || err.message || 'Failed to load nearby places');
    } finally {
      setLoading(false);
    }
  };

  const openDirections = (place) => {
    const hasDestinationCoords = typeof place.lat === 'number' && typeof place.lng === 'number';
    const destination = hasDestinationCoords
      ? `${place.lat},${place.lng}`
      : `${place.name || ''} ${place.vicinity || ''}`.trim();

    if (!destination) {
      setError('No destination details available for this location');
      return;
    }

    const params = new URLSearchParams({
      api: '1',
      destination,
      travelmode: 'driving',
    });

    if (origin?.lat && origin?.lng) {
      params.set('origin', `${origin.lat},${origin.lng}`);
    }

    window.open(`https://www.google.com/maps/dir/?${params.toString()}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div>
      <div className="map-actions">
        <button className="btn" onClick={() => search('mechanic')} disabled={loading}>Find Mechanics</button>
        <button className="btn-soft" onClick={() => search('gas_station')} disabled={loading}>Find Petrol Stations</button>
      </div>
      {error && <p className="error-banner">{error}</p>}
      {loading && <p className="minor-note">Searching nearby places...</p>}
      <ul className="link-list">
        {places.map((p) => (
          <li key={p.place_id}>
            <button
              className="place-link"
              type="button"
              onClick={() => openDirections(p)}
            >
              {p.name} - {p.vicinity}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
