import React, { useEffect, useState } from 'react';
import API from '../utils/api';

export default function RecordList({ vehicleId }) {
  const [records, setRecords] = useState([]);

  useEffect(() => {
    API.get(`/vehicles/${vehicleId}/records`)
      .then(res => setRecords(res.data))
      .catch(err => console.error(err));
  }, [vehicleId]);

  return (
    <div className="panel">
      <h3 className="panel-title">Service Records</h3>
      {records.length === 0 && <p>No records yet.</p>}
      <ul className="record-list">
        {records.map(r => (
          <li key={r.id}>
            {r.title} - {r.created_at ? new Date(r.created_at).toLocaleString() : 'Unknown date'} - ${r.cost ?? 'N/A'}
            {r.mechanic_email ? ` - by ${r.mechanic_email}` : ''}
          </li>
        ))}
      </ul>
    </div>
  );
}
