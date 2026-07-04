import React, { useEffect, useMemo, useState } from 'react';
import API from '../../utils/api';
import VehicleCard from '../VehicleCard';
import MapSearch from '../MapSearch';

const serviceTypes = ['Oil change', 'Full inspection', 'Repair'];
const bookingTimes = ['09:00 AM', '11:30 AM', '02:00 PM'];
const trackingStages = ['Received', 'Accepted', 'Diagnosing', 'Repairing', 'Done'];
const garages = ['Smart Garage Downtown', 'TurboFix Westlands', 'City Auto Care'];

export default function UserDashboardSection({
  userName,
  activeUserSection,
  setActiveUserSection,
  customerReminders,
  handleAddVehicle,
  newVehicle,
  setNewVehicle,
  yearOptions,
  fileInputRef,
  handleImageChange,
  saving,
  vehicles,
  handleEditVehicle,
  handleDeleteVehicle,
  handleAnalyzeProblem,
  diagnosticVehicle,
  setDiagnosticVehicle,
  problemText,
  setProblemText,
  diagnosing,
  diagnosticsResult,
}) {
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [selectedServiceType, setSelectedServiceType] = useState(serviceTypes[0]);
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedTime, setSelectedTime] = useState(bookingTimes[0]);
  const [garageView, setGarageView] = useState('list');
  const [selectedGarage, setSelectedGarage] = useState(garages[0]);
  const [issueDescription, setIssueDescription] = useState('');
  const [customerLocation, setCustomerLocation] = useState('');
  const [bookingStatus, setBookingStatus] = useState('');
  const [chatDraft, setChatDraft] = useState('');
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState('Visa ending in 4021');
  const [paymentStatus, setPaymentStatus] = useState('');
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [darkModeAuto, setDarkModeAuto] = useState(true);
  const [bookings, setBookings] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [payments, setPayments] = useState([]);

  const getTabClass = (section) => `chip-btn ${activeUserSection === section ? 'active' : ''}`;
  const vehicleCount = vehicles.length;
  const reminderCount = customerReminders.length;
  const primaryVehicle = vehicles[0] || null;
  const selectedVehicle = vehicles.find((vehicle) => String(vehicle.id) === String(selectedVehicleId)) || primaryVehicle;
  const currentBooking = bookings[0] || null;
  const trackingIndex = currentBooking ? trackingStages.indexOf(currentBooking.status) : -1;
  const pendingAmount = currentBooking?.estimated_cost || 8500;

  useEffect(() => {
    if (vehicles.length > 0 && !selectedVehicleId) {
      setSelectedVehicleId(String(vehicles[0].id));
    }
  }, [vehicles, selectedVehicleId]);

  useEffect(() => {
    const loadUserData = async () => {
      try {
        const [bookingsRes, paymentsRes] = await Promise.all([
          API.get('/bookings'),
          API.get('/payments'),
        ]);
        setBookings(bookingsRes.data || []);
        setPayments(paymentsRes.data || []);
      } catch (error) {
        console.error('Failed to load user booking/payment data', error);
      }
    };

    loadUserData();
  }, []);

  useEffect(() => {
    const loadMessages = async () => {
      if (!currentBooking?.id) {
        setChatMessages([]);
        return;
      }

      try {
        const res = await API.get(`/bookings/${currentBooking.id}/messages`);
        setChatMessages(res.data || []);
      } catch (error) {
        console.error('Failed to load booking messages', error);
      }
    };

    loadMessages();
  }, [currentBooking?.id]);

  const historyItems = useMemo(
    () => [
      ...payments.map((payment) => ({
        id: payment.id,
        date: payment.paid_at ? new Date(payment.paid_at).toLocaleDateString() : 'Pending',
        service: `${payment.service_type || 'Service'} at ${payment.garage || 'Garage'}`,
        cost: `KES ${Number(payment.amount || 0).toLocaleString()}`,
      })),
      ...customerReminders.slice(0, 4).map((reminder) => ({
        id: `reminder-${reminder.id}`,
        date: reminder.sent_at ? new Date(reminder.sent_at).toLocaleDateString() : 'Pending',
        service: reminder.message,
        cost: 'TBD',
      })),
    ],
    [customerReminders, payments],
  );

  const notificationItems = useMemo(
    () => [
      ...customerReminders.slice(0, 3).map((reminder) => ({
        id: `reminder-${reminder.id}`,
        icon: '[!]',
        text: reminder.message,
      })),
      ...bookings.slice(0, 2).map((booking) => ({
        id: `booking-${booking.id}`,
        icon: '[cal]',
        text: `${booking.service_type} booked for ${booking.date} at ${booking.time}.`,
      })),
      ...payments.slice(0, 1).map((payment) => ({
        id: `payment-${payment.id}`,
        icon: '[pay]',
        text: `Payment received for ${payment.service_type}. Receipt ${payment.receipt_number}.`,
      })),
    ],
    [bookings, customerReminders, payments],
  );

  const quickActions = [
    { label: 'Book Service', target: 'book' },
    { label: 'Run Diagnostics', target: 'diagnostics' },
    { label: 'Track My Car', target: 'tracking' },
    { label: 'Emergency Help', target: 'services' },
  ];

  const refreshBookings = async () => {
    const res = await API.get('/bookings');
    setBookings(res.data || []);
  };

  const refreshPayments = async () => {
    const res = await API.get('/payments');
    setPayments(res.data || []);
  };

  const refreshMessages = async (bookingId) => {
    if (!bookingId) return;
    const res = await API.get(`/bookings/${bookingId}/messages`);
    setChatMessages(res.data || []);
  };

  const handleConfirmBooking = async () => {
    if (!selectedVehicle) {
      setBookingStatus('Please select a vehicle first.');
      return;
    }
    if (!selectedDate) {
      setBookingStatus('Please choose a booking date.');
      return;
    }

    try {
      const estimatedCost =
        selectedServiceType === 'Repair' ? 8500 :
        selectedServiceType === 'Full inspection' ? 4200 : 2500;

      await API.post('/bookings', {
        vehicle_id: selectedVehicle.id,
        service_type: selectedServiceType,
        date: selectedDate,
        time: selectedTime,
        garage: selectedGarage,
        issue_description: issueDescription,
        customer_location: customerLocation,
        estimated_cost: estimatedCost,
      });

      await refreshBookings();
      setBookingStatus('Booking confirmed successfully.');
      setIssueDescription('');
      setCustomerLocation('');
      setActiveUserSection('tracking');
    } catch (error) {
      setBookingStatus(error.response?.data?.message || 'Failed to create booking.');
    }
  };

  const handleSendChat = async () => {
    if (!chatDraft.trim() || !currentBooking?.id) return;

    try {
      await API.post(`/bookings/${currentBooking.id}/messages`, {
        message: chatDraft.trim(),
      });
      setChatDraft('');
      await refreshMessages(currentBooking.id);
    } catch (error) {
      console.error('Failed to send message', error);
    }
  };

  const handleQuickReply = async (replyText) => {
    if (!currentBooking?.id) return;

    try {
      await API.post(`/bookings/${currentBooking.id}/messages`, {
        message: replyText,
      });
      await refreshMessages(currentBooking.id);
    } catch (error) {
      console.error('Failed to send quick reply', error);
    }
  };

  const handlePayNow = async () => {
    if (!currentBooking?.id) {
      setPaymentStatus('Create a booking first before paying.');
      return;
    }

    try {
      await API.post('/payments', {
        booking_id: currentBooking.id,
        method: selectedPaymentMethod,
        amount: pendingAmount,
      });
      await refreshPayments();
      setPaymentStatus(`Payment successful using ${selectedPaymentMethod}.`);
    } catch (error) {
      setPaymentStatus(error.response?.data?.message || 'Failed to complete payment.');
    }
  };

  return (
    <>
      <section className="user-home-hero">
        <div className="user-home-copy">
          <p className="user-home-eyebrow">Home</p>
          <h3>Hi {userName}</h3>
          <p>Your garage at a glance, with fast access to service, tracking, and support.</p>
        </div>
        <div className="user-home-side">
          <div className="user-home-pill">{vehicleCount} Vehicles</div>
          <div className="user-home-pill">{reminderCount} Reminders</div>
        </div>
      </section>

      <div className="section-tabs user-app-tabs">
        <button type="button" className={getTabClass('home')} onClick={() => setActiveUserSection('home')}>Home</button>
        <button type="button" className={getTabClass('vehicles')} onClick={() => setActiveUserSection('vehicles')}>My Vehicles</button>
        <button type="button" className={getTabClass('diagnostics')} onClick={() => setActiveUserSection('diagnostics')}>Diagnostics</button>
        <button type="button" className={getTabClass('book')} onClick={() => setActiveUserSection('book')}>Book Service</button>
        <button type="button" className={getTabClass('tracking')} onClick={() => setActiveUserSection('tracking')}>Tracking</button>
        <button type="button" className={getTabClass('chat')} onClick={() => setActiveUserSection('chat')}>Chat</button>
        <button type="button" className={getTabClass('history')} onClick={() => setActiveUserSection('history')}>History</button>
        <button type="button" className={getTabClass('notifications')} onClick={() => setActiveUserSection('notifications')}>Notifications</button>
        <button type="button" className={getTabClass('payments')} onClick={() => setActiveUserSection('payments')}>Payments</button>
        <button type="button" className={getTabClass('settings')} onClick={() => setActiveUserSection('settings')}>Settings</button>
        <button type="button" className={getTabClass('services')} onClick={() => setActiveUserSection('services')}>Find Services</button>
      </div>

      {activeUserSection === 'home' && (
        <div className="user-screen-stack">
          <section className="user-home-grid">
            <article className="panel user-main-vehicle-card">
              <div className="user-card-head">
                <div>
                  <p className="user-card-label">Main Vehicle</p>
                  <h3>{primaryVehicle ? `${primaryVehicle.make} ${primaryVehicle.model}` : 'No vehicle added yet'}</h3>
                </div>
                <span className={`user-status-badge ${reminderCount > 0 ? 'due' : 'good'}`}>
                  {reminderCount > 0 ? 'Service due' : 'All good'}
                </span>
              </div>
              <div className="user-vehicle-metrics">
                <div>
                  <span>Mileage</span>
                  <strong>{primaryVehicle ? '84,200 km' : '--'}</strong>
                </div>
                <div>
                  <span>Plate</span>
                  <strong>{primaryVehicle?.plate_number || '--'}</strong>
                </div>
                <div>
                  <span>Focus</span>
                  <strong>{reminderCount > 0 ? 'Routine service' : 'No urgent issues'}</strong>
                </div>
              </div>
              <div className="user-quick-actions">
                {quickActions.map((action) => (
                  <button key={action.target} type="button" className="user-quick-btn" onClick={() => setActiveUserSection(action.target)}>
                    {action.label}
                  </button>
                ))}
              </div>
            </article>

            <article className="panel user-home-side-panel">
              <h3 className="panel-title">Upcoming Bookings</h3>
              {bookings.length === 0 && <p className="minor-note">No upcoming bookings yet.</p>}
              {bookings.map((booking) => (
                <div key={booking.id} className="user-mini-card">
                  <strong>{booking.vehicle || 'Vehicle booking'}</strong>
                  <span>{booking.garage}</span>
                  <span>{booking.issue_description || booking.service_type}</span>
                  <span>{booking.date} at {booking.time}</span>
                  <span>Status: {booking.status}</span>
                </div>
              ))}
            </article>
          </section>

          <section className="panel user-home-reminders">
            <h3 className="panel-title">Reminders</h3>
            {customerReminders.length === 0 && <p className="minor-note">No reminders right now.</p>}
            <div className="user-reminder-grid">
              {customerReminders.slice(0, 3).map((reminder) => (
                <article key={reminder.id} className="user-reminder-card">
                  <strong>{reminder.vehicle}</strong>
                  <span>{reminder.message}</span>
                  <em>{reminder.sent_at ? new Date(reminder.sent_at).toLocaleDateString() : 'Unknown date'}</em>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {activeUserSection === 'vehicles' && (
        <div className="user-screen-stack">
          <section className="user-section-heading">
            <div>
              <h3>My Vehicles</h3>
              <p>Manage all your cars in one place.</p>
            </div>
            <button type="button" className="btn" onClick={() => fileInputRef.current?.focus()}>
              + Add Vehicle
            </button>
          </section>

          <div className="grid two user-garage-grid">
            <article className="panel user-form-panel">
              <h3 className="panel-title">Add Your Car</h3>
              <form onSubmit={handleAddVehicle} className="grid">
                <input className="input" placeholder="Make" value={newVehicle.make} onChange={(e) => setNewVehicle((prev) => ({ ...prev, make: e.target.value }))} required />
                <input className="input" placeholder="Model" value={newVehicle.model} onChange={(e) => setNewVehicle((prev) => ({ ...prev, model: e.target.value }))} required />
                <select className="select" value={newVehicle.year} onChange={(e) => setNewVehicle((prev) => ({ ...prev, year: e.target.value }))} required>
                  <option value="">Year</option>
                  {yearOptions.map((year) => (
                    <option key={year} value={year}>{year}</option>
                  ))}
                </select>
                <input className="input" placeholder="Plate Number" value={newVehicle.plate_number} onChange={(e) => setNewVehicle((prev) => ({ ...prev, plate_number: e.target.value }))} required />
                <input className="input" ref={fileInputRef} type="file" accept="image/*" onChange={handleImageChange} />
                <button className="btn" type="submit" disabled={saving}>
                  {saving ? 'Adding...' : '+ Add Vehicle'}
                </button>
              </form>
            </article>

            <article className="panel user-vehicle-summary-panel">
              <h3 className="panel-title">Your Garage Summary</h3>
              <div className="user-mini-card">
                <strong>{vehicleCount} vehicles saved</strong>
                <span>{reminderCount} reminder items active</span>
                <span>Tap any vehicle card to open the detailed page.</span>
              </div>
            </article>
          </div>

          {vehicles.length === 0 && <div className="user-empty-state">No vehicles yet. Add your first car to get started.</div>}
          <div className="vehicle-list user-vehicle-list">
            {vehicles.map((vehicle) => (
              <VehicleCard key={vehicle.id} vehicle={vehicle} canManage onEdit={handleEditVehicle} onDelete={handleDeleteVehicle} />
            ))}
          </div>
        </div>
      )}

      {activeUserSection === 'book' && (
        <div className="user-screen-stack">
          <section className="panel user-flow-panel">
            <h3 className="panel-title">Book Service</h3>
            <div className="booking-step-grid">
              <article className="booking-step-card">
                <span className="booking-step-number">1</span>
                <h4>Select vehicle</h4>
                <select className="select" value={selectedVehicleId} onChange={(e) => setSelectedVehicleId(e.target.value)}>
                  <option value="">Choose vehicle</option>
                  {vehicles.map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.id}>{vehicle.make} {vehicle.model} - {vehicle.plate_number}</option>
                  ))}
                </select>
              </article>
              <article className="booking-step-card">
                <span className="booking-step-number">2</span>
                <h4>Choose service type</h4>
                <div className="booking-choice-row">
                  {serviceTypes.map((serviceType) => (
                    <button key={serviceType} type="button" className={`booking-choice ${selectedServiceType === serviceType ? 'active' : ''}`} onClick={() => setSelectedServiceType(serviceType)}>
                      {serviceType}
                    </button>
                  ))}
                </div>
              </article>
              <article className="booking-step-card">
                <span className="booking-step-number">3</span>
                <h4>Describe the problem</h4>
                <div className="grid">
                  <textarea
                    className="textarea"
                    rows={3}
                    placeholder="Example: car won't start, flat tire, engine overheating"
                    value={issueDescription}
                    onChange={(e) => setIssueDescription(e.target.value)}
                  />
                  <input
                    className="input"
                    placeholder="Customer location"
                    value={customerLocation}
                    onChange={(e) => setCustomerLocation(e.target.value)}
                  />
                </div>
              </article>
              <article className="booking-step-card">
                <span className="booking-step-number">4</span>
                <h4>Choose date and time</h4>
                <div className="booking-inline-fields">
                  <input className="input" type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} />
                  <select className="select" value={selectedTime} onChange={(e) => setSelectedTime(e.target.value)}>
                    {bookingTimes.map((time) => (
                      <option key={time} value={time}>{time}</option>
                    ))}
                  </select>
                </div>
              </article>
              <article className="booking-step-card">
                <span className="booking-step-number">5</span>
                <h4>Select garage</h4>
                <div className="booking-toggle-row">
                  <button type="button" className={`chip-btn ${garageView === 'map' ? 'active' : ''}`} onClick={() => setGarageView('map')}>Map</button>
                  <button type="button" className={`chip-btn ${garageView === 'list' ? 'active' : ''}`} onClick={() => setGarageView('list')}>List</button>
                </div>
                {garageView === 'map' ? (
                  <div className="booking-map-placeholder">Map view enabled for nearby garages</div>
                ) : (
                  <div className="booking-garage-list">
                    {garages.map((garage) => (
                      <button key={garage} type="button" className={`booking-garage-item ${selectedGarage === garage ? 'active' : ''}`} onClick={() => setSelectedGarage(garage)}>
                        {garage}
                      </button>
                    ))}
                  </div>
                )}
              </article>
              <article className="booking-step-card booking-confirm-card">
                <span className="booking-step-number">6</span>
                <h4>Confirm booking</h4>
                <p>{selectedVehicle ? `${selectedVehicle.make} ${selectedVehicle.model}` : 'Choose a vehicle'} - {selectedServiceType}</p>
                <p>{selectedDate || 'Pick a date'} - {selectedTime} - {selectedGarage}</p>
                <p>{issueDescription || 'Add a problem description'} - {customerLocation || 'Add your location'}</p>
                <button type="button" className="btn" onClick={handleConfirmBooking}>Confirm Booking</button>
                {bookingStatus && <p className="minor-note booking-status-text">{bookingStatus}</p>}
              </article>
            </div>
          </section>
        </div>
      )}

      {activeUserSection === 'tracking' && (
        <div className="user-screen-stack">
          <section className="panel">
            <h3 className="panel-title">Tracking</h3>
            {!currentBooking && <p className="minor-note">Book a service to start tracking progress here.</p>}
            <div className="tracking-progress">
              {trackingStages.map((stage, index) => (
                <div key={stage} className={`tracking-step ${index <= trackingIndex ? 'active' : ''}`}>
                  <div className="tracking-icon">{index === 0 ? '[R]' : index === 1 ? '[D]' : index === 2 ? '[W]' : '[OK]'}</div>
                  <span>{stage}</span>
                </div>
              ))}
            </div>
            <div className="tracking-bar">
              <div className="tracking-bar-fill" style={{ width: `${trackingIndex >= 0 ? ((trackingIndex + 1) / trackingStages.length) * 100 : 0}%` }} />
            </div>
            <div className="tracking-map-card">
              <strong>Garage location</strong>
              <span>{currentBooking ? `${currentBooking.garage} - ${currentBooking.date} at ${currentBooking.time}` : 'Live location map appears here when tracking is enabled.'}</span>
            </div>
            <div className="tracking-actions">
              <button type="button" className="btn" onClick={() => setActiveUserSection('chat')}>Chat with Mechanic</button>
            </div>
          </section>
        </div>
      )}

      {activeUserSection === 'chat' && (
        <div className="user-screen-stack">
          <section className="panel chat-panel">
            <h3 className="panel-title">Chat</h3>
            {!currentBooking && <p className="minor-note">Create a booking first to open chat.</p>}
            <div className="chat-thread">
              {chatMessages.map((message) => (
                <div key={message.id} className={`chat-bubble ${message.sender_role === 'mechanic' ? 'mechanic' : 'user'}`}>
                  <strong>{message.author_name}</strong>
                  <span>{message.message}</span>
                </div>
              ))}
            </div>
            <div className="chat-quick-actions">
              <button type="button" className="btn" onClick={() => handleQuickReply('Approve repair')} disabled={!currentBooking}>Approve repair</button>
              <button type="button" className="btn-soft" onClick={() => handleQuickReply('Decline')} disabled={!currentBooking}>Decline</button>
            </div>
            <div className="chat-compose">
              <input className="input" placeholder="Type a message" value={chatDraft} onChange={(e) => setChatDraft(e.target.value)} disabled={!currentBooking} />
              <button type="button" className="btn" onClick={handleSendChat} disabled={!currentBooking}>Send</button>
            </div>
          </section>
        </div>
      )}

      {activeUserSection === 'history' && (
        <div className="user-screen-stack">
          <section className="panel">
            <h3 className="panel-title">Service History</h3>
            {historyItems.length === 0 && <p className="minor-note">Your service timeline will appear here after your first visit.</p>}
            <div className="history-timeline">
              {historyItems.map((item) => (
                <article key={item.id} className="history-entry">
                  <div className="history-dot" />
                  <div className="history-content">
                    <strong>{item.date}</strong>
                    <span>{item.service}</span>
                    <em>Cost: {item.cost}</em>
                    <button type="button" className="btn-soft history-link">View report / invoice</button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {activeUserSection === 'notifications' && (
        <div className="user-screen-stack">
          <section className="panel">
            <h3 className="panel-title">Notifications</h3>
            <div className="notification-list">
              {notificationItems.map((item) => (
                <article key={item.id} className="notification-card">
                  <span className="notification-icon">{item.icon}</span>
                  <p>{item.text}</p>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {activeUserSection === 'payments' && (
        <div className="user-screen-stack">
          <section className="panel payments-layout">
            <div className="payments-column">
              <h3 className="panel-title">Payments</h3>
              <div className="payment-method-card">
                <strong>Saved methods</strong>
                <label className="payment-option">
                  <input type="radio" name="payment_method" checked={selectedPaymentMethod === 'Visa ending in 4021'} onChange={() => setSelectedPaymentMethod('Visa ending in 4021')} />
                  <span>Visa ending in 4021</span>
                </label>
                <label className="payment-option">
                  <input type="radio" name="payment_method" checked={selectedPaymentMethod === 'M-Pesa linked'} onChange={() => setSelectedPaymentMethod('M-Pesa linked')} />
                  <span>M-Pesa linked</span>
                </label>
              </div>
            </div>
            <div className="payments-column">
              <h3 className="panel-title">Summary</h3>
              <div className="payment-summary-card">
                <span>Service estimate</span>
                <strong>KES {Number(pendingAmount).toLocaleString()}</strong>
                <span>Receipt available after payment</span>
                <button type="button" className="btn" onClick={handlePayNow}>Pay Now</button>
                {paymentStatus && <span className="payment-status">{paymentStatus}</span>}
              </div>
              {payments.length > 0 && (
                <div className="payment-receipt-list">
                  {payments.slice(0, 2).map((payment) => (
                    <div key={payment.id} className="user-mini-card">
                      <strong>{payment.receipt_number}</strong>
                      <span>{payment.service_type || 'Service'} - KES {Number(payment.amount || 0).toLocaleString()}</span>
                      <span>{payment.paid_at ? new Date(payment.paid_at).toLocaleString() : 'Pending'}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {activeUserSection === 'settings' && (
        <div className="user-screen-stack">
          <section className="panel settings-grid">
            <div className="setting-card">
              <h3 className="panel-title">Personal Info</h3>
              <p>{userName}</p>
              <p>{primaryVehicle ? `${primaryVehicle.make} ${primaryVehicle.model}` : 'No default vehicle yet'}</p>
            </div>
            <div className="setting-card">
              <h3 className="panel-title">Vehicles</h3>
              <p>{vehicleCount} vehicles saved</p>
              <button type="button" className="btn-soft" onClick={() => setActiveUserSection('vehicles')}>Manage vehicles</button>
            </div>
            <div className="setting-card">
              <h3 className="panel-title">Payment Methods</h3>
              <p>Card and mobile money setup</p>
            </div>
            <div className="setting-card">
              <h3 className="panel-title">App Preferences</h3>
              <label className="settings-toggle">
                <input type="checkbox" checked={notificationsEnabled} onChange={(e) => setNotificationsEnabled(e.target.checked)} />
                <span>Notifications: {notificationsEnabled ? 'On' : 'Off'}</span>
              </label>
              <label className="settings-toggle">
                <input type="checkbox" checked={darkModeAuto} onChange={(e) => setDarkModeAuto(e.target.checked)} />
                <span>Dark mode: {darkModeAuto ? 'Auto' : 'Manual off'}</span>
              </label>
            </div>
          </section>
        </div>
      )}

      {activeUserSection === 'diagnostics' && (
        <div className="panel user-diagnostics-panel" style={{ marginBottom: 20 }}>
          <h3 className="panel-title">Vehicle Diagnostics</h3>
          <form onSubmit={handleAnalyzeProblem} className="grid">
            <input className="input" placeholder="Vehicle Make" value={diagnosticVehicle.make} onChange={(e) => setDiagnosticVehicle((prev) => ({ ...prev, make: e.target.value }))} required />
            <input className="input" placeholder="Vehicle Model" value={diagnosticVehicle.model} onChange={(e) => setDiagnosticVehicle((prev) => ({ ...prev, model: e.target.value }))} required />
            <select className="select" value={diagnosticVehicle.year} onChange={(e) => setDiagnosticVehicle((prev) => ({ ...prev, year: e.target.value }))} required>
              <option value="">Vehicle Year</option>
              {yearOptions.map((year) => (
                <option key={year} value={year}>{year}</option>
              ))}
            </select>
            <input className="input" placeholder="Plate Number (optional)" value={diagnosticVehicle.plate_number} onChange={(e) => setDiagnosticVehicle((prev) => ({ ...prev, plate_number: e.target.value }))} />
            <textarea className="textarea" rows={3} placeholder="Describe your car problem..." value={problemText} onChange={(e) => setProblemText(e.target.value)} />
            <button className="btn" type="submit" disabled={diagnosing}>
              {diagnosing ? 'Analyzing...' : 'Analyze Problem'}
            </button>
          </form>
          {diagnosticsResult && (
            <div className="diagnostics-meter">
              <p><strong>Urgency:</strong> {diagnosticsResult.urgency}</p>
              {diagnosticsResult.source && <p><strong>Source:</strong> {diagnosticsResult.source}</p>}
            </div>
          )}
          {diagnosticsResult && (
            <div style={{ marginTop: 10 }}>
              {(diagnosticsResult.possible_causes || []).map((cause, index) => (
                <div key={`${cause.issue}-${index}`}>
                  <p><strong>Possible issue:</strong> {cause.issue}</p>
                  <ul>
                    {(cause.actions || []).map((action, actionIndex) => (
                      <li key={`${cause.issue}-${actionIndex}`}>{action}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeUserSection === 'services' && (
        <div className="panel user-services-panel" style={{ marginBottom: 20 }}>
          <h3 className="panel-title">Emergency Help and Nearby Services</h3>
          <MapSearch />
        </div>
      )}
    </>
  );
}
