import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import API, { setToken } from '../utils/api';
import UserDashboardSection from '../components/dashboard/UserDashboardSection';
import MechanicDashboardSection from '../components/dashboard/MechanicDashboardSection';

export default function Dashboard() {
  const [vehicles, setVehicles] = useState([]);
  const [servicedRecords, setServicedRecords] = useState([]);
  const [customerReminders, setCustomerReminders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [mechanicReminderStatus, setMechanicReminderStatus] = useState('');
  const [newVehicle, setNewVehicle] = useState({
    make: '',
    model: '',
    year: '',
    plate_number: '',
    image_url: '',
  });
  const [newServiceRecord, setNewServiceRecord] = useState({
    plate_number: '',
    customer_email: '',
    title: '',
    description: '',
    cost: '',
  });
  const [saving, setSaving] = useState(false);
  const [problemText, setProblemText] = useState('');
  const [diagnosticVehicle, setDiagnosticVehicle] = useState({
    make: '',
    model: '',
    year: '',
    plate_number: '',
  });
  const [diagnosticsResult, setDiagnosticsResult] = useState(null);
  const [diagnosing, setDiagnosing] = useState(false);
  const [activeUserSection, setActiveUserSection] = useState('home');
  const fileInputRef = useRef(null);

  const token = localStorage.getItem('token');
  const role = localStorage.getItem('role') || 'user';
  const userName = localStorage.getItem('user_name') || 'Driver';
  const userEmail = localStorage.getItem('last_email') || '';
  const navigate = useNavigate();
  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 50 }, (_, index) => currentYear - index);
  const alternateRole = role === 'mechanic' ? 'user' : 'mechanic';

  const normalizePlate = useCallback(
    (value) => String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, ''),
    [],
  );

  const fetchVehicles = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const res = await API.get('/vehicles');
      setVehicles(res.data);
    } catch (err) {
      if (err.response) {
        console.error("Backend error:", err.response.data);
        setError(err.response.data.message || 'Failed to load vehicles');
      } else if (err.request) {
        console.error("No response from server:", err.request);
        setError('No response from server. Is the backend running?');
      } else {
        console.error("Error:", err.message);
        setError('Error: ' + err.message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchCustomerReminders = useCallback(async () => {
    try {
      const res = await API.get('/reminders/me');
      setCustomerReminders(res.data || []);
    } catch (err) {
      console.error('Failed to load reminders', err);
    }
  }, []);

  const fetchServicedRecords = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const res = await API.get('/records/me');
      setServicedRecords(res.data);
    } catch (err) {
      if (err.response) {
        setError(err.response.data.message || 'Failed to load serviced records');
      } else if (err.request) {
        setError('No response from server. Is the backend running?');
      } else {
        setError('Error: ' + err.message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const generateMonthlyReminders = useCallback(async () => {
    try {
      const res = await API.post('/reminders/generate-monthly');
      const created = res.data?.created ?? 0;
      const emailed = res.data?.emailed ?? 0;
      setMechanicReminderStatus(`Automated reminders created: ${created}. Emails sent: ${emailed}.`);
    } catch (err) {
      const message = err.response?.data?.message || 'Failed to generate monthly reminders';
      setMechanicReminderStatus(message);
    }
  }, []);

  useEffect(() => {
    if (!token) {
      navigate('/login');
      return;
    }

    setToken(token);
    if (role === 'mechanic') {
      fetchServicedRecords();
      generateMonthlyReminders();
    } else {
      fetchVehicles();
      fetchCustomerReminders();
    }
  }, [token, role, navigate, fetchVehicles, fetchServicedRecords, fetchCustomerReminders, generateMonthlyReminders]);

  useEffect(() => {
    if (role !== 'mechanic') return;
    if (!newServiceRecord.plate_number.trim()) return;
    if (newServiceRecord.customer_email.trim()) return;

    const normalizedPlate = normalizePlate(newServiceRecord.plate_number);
    const previousRecord = servicedRecords.find(
      (record) => normalizePlate(record.plate_number) === normalizedPlate && record.customer_email
    );

    if (previousRecord?.customer_email) {
      setNewServiceRecord((prev) => {
        if (prev.customer_email.trim()) {
          return prev;
        }
        return { ...prev, customer_email: previousRecord.customer_email };
      });
    }
  }, [role, newServiceRecord.plate_number, newServiceRecord.customer_email, servicedRecords, normalizePlate]);

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) {
      setNewVehicle((prev) => ({ ...prev, image_url: '' }));
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        setNewVehicle((prev) => ({ ...prev, image_url: reader.result }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddVehicle = async (e) => {
    e.preventDefault();
    setError(null);
    setSaving(true);

    try {
      const payload = {
        ...newVehicle,
        year: Number(newVehicle.year),
        image_url: newVehicle.image_url || null,
      };

      await API.post('/vehicles', payload);
      await fetchVehicles();

      setNewVehicle({
        make: '',
        model: '',
        year: '',
        plate_number: '',
        image_url: '',
      });
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add vehicle');
    } finally {
      setSaving(false);
    }
  };

  const handleEditVehicle = async (vehicle) => {
    setError(null);
    const make = window.prompt('Make', vehicle.make);
    if (make === null) return;
    const model = window.prompt('Model', vehicle.model);
    if (model === null) return;
    const yearText = window.prompt('Year', String(vehicle.year));
    if (yearText === null) return;
    const plateNumber = window.prompt('Plate Number', vehicle.plate_number);
    if (plateNumber === null) return;

    const year = Number(yearText);
    if (!Number.isInteger(year)) {
      setError('Year must be a valid number');
      return;
    }

    try {
      await API.put(`/vehicles/${vehicle.id}`, {
        make: make.trim(),
        model: model.trim(),
        year,
        plate_number: plateNumber.trim(),
        image_url: vehicle.image_url || null,
      });
      await fetchVehicles();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update vehicle');
    }
  };

  const handleDeleteVehicle = async (vehicle) => {
    setError(null);
    const shouldDelete = window.confirm(`Delete ${vehicle.make} ${vehicle.model}?`);
    if (!shouldDelete) return;

    try {
      await API.delete(`/vehicles/${vehicle.id}`);
      await fetchVehicles();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete vehicle');
    }
  };

  const handleCreateServiceRecord = async (e) => {
    e.preventDefault();
    setError(null);

    try {
      await API.post('/records', {
        plate_number: newServiceRecord.plate_number,
        customer_email: newServiceRecord.customer_email,
        title: newServiceRecord.title,
        description: newServiceRecord.description || null,
        cost: newServiceRecord.cost === '' ? null : newServiceRecord.cost,
      });

      setNewServiceRecord({
        plate_number: '',
        customer_email: '',
        title: '',
        description: '',
        cost: '',
      });
      await fetchServicedRecords();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create service record');
    }
  };

  const handleServicePlateChange = (value) => {
    const normalizedPlate = normalizePlate(value);
    const previousRecord = servicedRecords.find(
      (record) => normalizePlate(record.plate_number) === normalizedPlate && record.customer_email
    );

    setNewServiceRecord((prev) => ({
      ...prev,
      plate_number: value,
      customer_email: previousRecord?.customer_email || prev.customer_email,
    }));
  };

  const handleSwitchMode = () => {
    const preferredEmail = localStorage.getItem('last_email') || '';
    const preferredName = localStorage.getItem('user_name') || '';
    const preferredGarageName = localStorage.getItem('garage_name') || '';
    localStorage.removeItem('token');
    localStorage.removeItem('role');
    setToken(null);
    navigate('/login', {
      state: {
        preferredRole: alternateRole,
        preferredEmail,
        preferredName,
        preferredGarageName,
      },
    });
  };

  const handleEditServiceRecord = async (record) => {
    setError(null);

    const customerEmail = window.prompt('Customer Email', record.customer_email || '');
    if (customerEmail === null) return;
    const plateNumber = window.prompt('Plate Number', record.plate_number || '');
    if (plateNumber === null) return;
    const title = window.prompt('Service Title', record.title || '');
    if (title === null) return;
    const description = window.prompt('Description', record.description || '');
    if (description === null) return;
    const cost = window.prompt('Cost', record.cost ?? '');
    if (cost === null) return;

    try {
      await API.put(`/records/${record.id}`, {
        customer_email: customerEmail.trim(),
        plate_number: plateNumber.trim(),
        title: title.trim(),
        description: description.trim(),
        cost: cost.trim() === '' ? null : cost.trim(),
      });
      await fetchServicedRecords();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update service record');
    }
  };

  const handleAnalyzeProblem = async (e) => {
    e.preventDefault();
    if (!problemText.trim()) return;
    if (!diagnosticVehicle.make.trim() || !diagnosticVehicle.model.trim() || !diagnosticVehicle.year) {
      setError('Vehicle make, model, and year are required for diagnostics');
      return;
    }

    setError(null);
    setDiagnosing(true);
    try {
      const res = await API.post('/diagnostics/analyze', {
        problem: problemText.trim(),
        vehicle_details: {
          make: diagnosticVehicle.make.trim(),
          model: diagnosticVehicle.model.trim(),
          year: Number(diagnosticVehicle.year),
          plate_number: diagnosticVehicle.plate_number.trim(),
        },
      });
      setDiagnosticsResult(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to analyze problem');
    } finally {
      setDiagnosing(false);
    }
  };

  if (loading) return <div>Loading vehicles...</div>;

  return (
    <div className="app-shell">
      <div className="screen-card" style={{ padding: 18 }}>
      <div className="top-row">
        <div>
          <h2 className="hero-title">Welcome, {userName}</h2>
          <p className="hero-subtitle">{role === 'mechanic' ? 'Mechanic dashboard' : 'Your driver dashboard'}</p>
        </div>
        <button
          type="button"
          className="mode-switch-btn"
          onClick={handleSwitchMode}
          title={`Switch to ${alternateRole}`}
          aria-label={`Switch to ${alternateRole}`}
        >
          <span className="mode-switch-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" focusable="false">
              <path d="M7 7h10l-2.5-2.5L16 3l5 5-5 5-1.5-1.5L17 9H7V7Zm10 10H7l2.5 2.5L8 21l-5-5 5-5 1.5 1.5L7 15h10v2Z" />
            </svg>
          </span>
          <span className="mode-switch-copy">{role === 'mechanic' ? 'User View' : 'Mechanic View'}</span>
        </button>
      </div>
      {error && <p className="error-banner">{error}</p>}
      {role === 'user' ? (
        <UserDashboardSection
          userName={userName}
          userEmail={userEmail}
          activeUserSection={activeUserSection}
          setActiveUserSection={setActiveUserSection}
          customerReminders={customerReminders}
          handleAddVehicle={handleAddVehicle}
          newVehicle={newVehicle}
          setNewVehicle={setNewVehicle}
          yearOptions={yearOptions}
          fileInputRef={fileInputRef}
          handleImageChange={handleImageChange}
          saving={saving}
          vehicles={vehicles}
          handleEditVehicle={handleEditVehicle}
          handleDeleteVehicle={handleDeleteVehicle}
          handleAnalyzeProblem={handleAnalyzeProblem}
          diagnosticVehicle={diagnosticVehicle}
          setDiagnosticVehicle={setDiagnosticVehicle}
          problemText={problemText}
          setProblemText={setProblemText}
          diagnosing={diagnosing}
          diagnosticsResult={diagnosticsResult}
        />
      ) : (
        <MechanicDashboardSection
          mechanicReminderStatus={mechanicReminderStatus}
          handleCreateServiceRecord={handleCreateServiceRecord}
          handleEditServiceRecord={handleEditServiceRecord}
          handleServicePlateChange={handleServicePlateChange}
          newServiceRecord={newServiceRecord}
          setNewServiceRecord={setNewServiceRecord}
          servicedRecords={servicedRecords}
        />
      )}
      </div>
    </div>
  );
}
