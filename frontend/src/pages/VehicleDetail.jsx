import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import API, { setToken } from '../utils/api';
import RecordList from '../components/RecordList';
import MapSearch from '../components/MapSearch';

export default function VehicleDetail() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [vehicle, setVehicle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [problem, setProblem] = useState('');
  const [analysis, setAnalysis] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);

  const token = localStorage.getItem('token');

  useEffect(() => {
    if (!token) {
      navigate('/login');
      return;
    }

    setToken(token);
    setLoading(true);
    setError(null);

    API.get(`/vehicles/${id}`)
      .then(res => {
        setVehicle(res.data);
        setLoading(false);
      })
      .catch(err => {
        if (err.response) {
          console.error("Backend error:", err.response.data);
          setError(err.response.data.message || 'Failed to load vehicle');
        } else if (err.request) {
          console.error("No response from server:", err.request);
          setError('No response from server. Is the backend running?');
        } else {
          console.error("Error:", err.message);
          setError('Error: ' + err.message);
        }
        setLoading(false);
      });
  }, [id, token, navigate]);

  const handleAnalyze = async (e) => {
    e.preventDefault();
    if (!problem.trim()) return;

    setAnalyzing(true);
    setError(null);

    try {
      const res = await API.post('/diagnostics/analyze', {
        problem: problem.trim(),
        vehicle_details: {
          make: vehicle.make,
          model: vehicle.model,
          year: vehicle.year,
          plate_number: vehicle.plate_number || '',
        },
      });
      setAnalysis(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to analyze problem');
    } finally {
      setAnalyzing(false);
    }
  };

  if (loading) return <div className="app-shell">Loading vehicle...</div>;
  if (error) return <div className="app-shell"><p className="error-banner">{error}</p></div>;

  return (
    <div className="app-shell">
      <div className="screen-card" style={{ padding: 18 }}>
      <h2 className="hero-title">{vehicle.nickname || `${vehicle.make} ${vehicle.model}`}</h2>
      <p className="hero-subtitle">{vehicle.year} {vehicle.plate_number ? `- ${vehicle.plate_number}` : ''}</p>
      {vehicle.image_url && (
        <img
          src={vehicle.image_url}
          alt={`${vehicle.make} ${vehicle.model}`}
          style={{ width: '100%', maxWidth: 420, borderRadius: 14, marginBottom: 14, border: '1px solid rgba(146, 195, 255, 0.3)' }}
        />
      )}
      <RecordList vehicleId={id} />
      <div className="panel" style={{ marginTop: 12 }}>
      <h3 className="panel-title">Vehicle Diagnostics</h3>
      <form onSubmit={handleAnalyze} className="grid" style={{ marginBottom: 12 }}>
        <textarea
          className="textarea"
          rows={3}
          placeholder="Describe your car problem (e.g., engine light is on and car shakes)"
          value={problem}
          onChange={(e) => setProblem(e.target.value)}
        />
        <div>
          <button className="btn" type="submit" disabled={analyzing}>
            {analyzing ? 'Analyzing...' : 'Analyze Problem'}
          </button>
        </div>
      </form>
      {analysis && (
        <div style={{ marginBottom: 16 }}>
          <div className="diagnostics-meter">
          <p><strong>Urgency:</strong> {analysis.urgency}</p>
          {analysis.source && <p><strong>Source:</strong> {analysis.source}</p>}
          </div>
          {(analysis.possible_causes || []).map((cause, idx) => (
            <div key={`${cause.issue}-${idx}`} className="panel" style={{ marginBottom: 8 }}>
              <p><strong>Possible issue:</strong> {cause.issue}</p>
              <ul>
                {(cause.actions || []).map((action, actionIdx) => (
                  <li key={`${cause.issue}-${actionIdx}`}>{action}</li>
                ))}
              </ul>
            </div>
          ))}
          {analysis.disclaimer && <p><em>{analysis.disclaimer}</em></p>}
        </div>
      )}
      </div>
      <div className="panel">
        <h3 className="panel-title">Find Services</h3>
        <MapSearch />
      </div>
      </div>
    </div>
  );
}
