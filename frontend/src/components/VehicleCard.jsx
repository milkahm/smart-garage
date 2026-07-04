import React from 'react';
import { useNavigate } from 'react-router-dom';

export default function VehicleCard({ vehicle, onEdit, onDelete, canManage = true }) {
  const navigate = useNavigate();

  return (
    <div className="vehicle-card" onClick={() => navigate(`/vehicle/${vehicle.id}`)}>
      {vehicle.image_url && (
        <img
          src={vehicle.image_url}
          alt={`${vehicle.make} ${vehicle.model}`}
        />
      )}
      <div className="vehicle-card-body">
        <h4>{vehicle.make} {vehicle.model}</h4>
        <p>Year: {vehicle.year}</p>
        <p>Plate: {vehicle.plate_number || 'Not set'}</p>
        {canManage && (
          <div className="vehicle-actions">
            <button
              className="btn-soft"
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit?.(vehicle);
            }}
          >
            Edit
          </button>
          <button
              className="btn"
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete?.(vehicle);
            }}
          >
            Delete
          </button>
          </div>
        )}
      </div>
    </div>
  );
}
