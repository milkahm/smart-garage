import React, { useEffect, useMemo, useState } from 'react';
import API from '../../utils/api';

const trackingStages = ['Received', 'Accepted', 'Diagnosing', 'Repairing', 'Done', 'Declined', 'Cancelled'];

export default function MechanicDashboardSection({
  mechanicReminderStatus,
  handleCreateServiceRecord,
  handleEditServiceRecord,
  handleServicePlateChange,
  newServiceRecord,
  setNewServiceRecord,
  servicedRecords,
}) {
  const [activeSection, setActiveSection] = useState('home');
  const [bookings, setBookings] = useState([]);
  const [payments, setPayments] = useState([]);
  const [activeBookingId, setActiveBookingId] = useState(null);
  const [bookingMessages, setBookingMessages] = useState([]);
  const [mechanicDraft, setMechanicDraft] = useState('');
  const [etaMinutes, setEtaMinutes] = useState('15');
  const [profile, setProfile] = useState({
    name: localStorage.getItem('user_name') || '',
    garage_name: localStorage.getItem('garage_name') || '',
    skills: '',
    service_area: '',
    photo_url: '',
    availability: 'offline',
    rating: 5,
  });

  const matchingRecord = servicedRecords.find(
    (record) =>
      String(record.plate_number || '').replace(/[^a-z0-9]/gi, '').toUpperCase() ===
        String(newServiceRecord.plate_number || '').replace(/[^a-z0-9]/gi, '').toUpperCase() &&
      record.customer_email
  );

  const activeBooking = bookings.find((booking) => booking.id === activeBookingId) || bookings[0] || null;
  const jobRequests = bookings.filter((booking) => booking.status === 'Received');
  const activeJobs = bookings.filter((booking) => ['Accepted', 'Diagnosing', 'Repairing'].includes(booking.status));
  const completedJobs = bookings.filter((booking) => booking.status === 'Done');
  const cancelledJobs = bookings.filter((booking) => ['Declined', 'Cancelled'].includes(booking.status));
  const earningsTotal = payments.reduce((total, payment) => total + Number(payment.amount || 0), 0);

  const loadBookings = async () => {
    try {
      const res = await API.get('/bookings');
      const nextBookings = res.data || [];
      setBookings(nextBookings);
      setActiveBookingId((prev) => prev || nextBookings[0]?.id || null);
    } catch (error) {
      console.error('Failed to load bookings', error);
    }
  };

  const loadPayments = async () => {
    try {
      const res = await API.get('/payments');
      setPayments(res.data || []);
    } catch (error) {
      console.error('Failed to load payments', error);
    }
  };

  const loadProfile = async () => {
    try {
      const res = await API.get('/auth/me');
      setProfile({
        name: res.data.name || '',
        garage_name: res.data.garage_name || '',
        skills: res.data.skills || '',
        service_area: res.data.service_area || '',
        photo_url: res.data.photo_url || '',
        availability: res.data.availability || 'offline',
        rating: res.data.rating || 5,
      });
      localStorage.setItem('user_name', res.data.name || '');
      localStorage.setItem('garage_name', res.data.garage_name || '');
    } catch (error) {
      console.error('Failed to load mechanic profile', error);
    }
  };

  const loadMessages = async (bookingId) => {
    if (!bookingId) {
      setBookingMessages([]);
      return;
    }

    try {
      const res = await API.get(`/bookings/${bookingId}/messages`);
      setBookingMessages(res.data || []);
    } catch (error) {
      console.error('Failed to load booking messages', error);
    }
  };

  useEffect(() => {
    loadBookings();
    loadPayments();
    loadProfile();
  }, []);

  useEffect(() => {
    loadMessages(activeBookingId);
  }, [activeBookingId]);

  const updateBookingStatus = async (bookingId, status, nextEta = '') => {
    try {
      await API.put(`/bookings/${bookingId}/status`, {
        status,
        eta_minutes: nextEta === '' ? undefined : Number(nextEta),
      });
      await loadBookings();
      await loadMessages(bookingId);
    } catch (error) {
      console.error('Failed to update booking status', error);
    }
  };

  const sendMechanicMessage = async (messageText = mechanicDraft) => {
    if (!activeBooking?.id || !String(messageText).trim()) return;

    try {
      await API.post(`/bookings/${activeBooking.id}/messages`, {
        message: String(messageText).trim(),
      });
      setMechanicDraft('');
      await loadMessages(activeBooking.id);
    } catch (error) {
      console.error('Failed to send mechanic message', error);
    }
  };

  const handleAvailabilityToggle = async () => {
    const nextAvailability = profile.availability === 'online' ? 'offline' : 'online';
    try {
      const res = await API.put('/auth/me', {
        availability: nextAvailability,
      });
      setProfile((prev) => ({ ...prev, availability: res.data.user.availability }));
    } catch (error) {
      console.error('Failed to update availability', error);
    }
  };

  const handleSaveProfile = async () => {
    try {
      const res = await API.put('/auth/me', {
        name: profile.name,
        garage_name: profile.garage_name,
        skills: profile.skills,
        service_area: profile.service_area,
        photo_url: profile.photo_url,
      });
      setProfile((prev) => ({
        ...prev,
        ...res.data.user,
      }));
      localStorage.setItem('user_name', res.data.user.name || '');
      localStorage.setItem('garage_name', res.data.user.garage_name || '');
    } catch (error) {
      console.error('Failed to save mechanic profile', error);
    }
  };

  const nearbyRequests = useMemo(() => jobRequests.slice(0, 3), [jobRequests]);

  return (
    <>
      <section className="mechanic-home-hero">
        <div>
          <div className="mechanic-badge">Mechanic Control Center</div>
          <h3>{profile.name || 'Mechanic'} - {profile.garage_name || 'Garage'}</h3>
          <p className="hero-subtitle">Manage requests, guide customers, and track the day from one dashboard.</p>
        </div>
        <button
          type="button"
          className={`availability-toggle ${profile.availability === 'online' ? 'online' : 'offline'}`}
          onClick={handleAvailabilityToggle}
        >
          {profile.availability === 'online' ? 'Online' : 'Offline'}
        </button>
      </section>

      <div className="section-tabs mechanic-app-tabs">
        <button type="button" className={`chip-btn ${activeSection === 'home' ? 'active' : ''}`} onClick={() => setActiveSection('home')}>Dashboard</button>
        <button type="button" className={`chip-btn ${activeSection === 'requests' ? 'active' : ''}`} onClick={() => setActiveSection('requests')}>Job Requests</button>
        <button type="button" className={`chip-btn ${activeSection === 'chat' ? 'active' : ''}`} onClick={() => setActiveSection('chat')}>Chat</button>
        <button type="button" className={`chip-btn ${activeSection === 'map' ? 'active' : ''}`} onClick={() => setActiveSection('map')}>Map</button>
        <button type="button" className={`chip-btn ${activeSection === 'jobs' ? 'active' : ''}`} onClick={() => setActiveSection('jobs')}>Jobs</button>
        <button type="button" className={`chip-btn ${activeSection === 'earnings' ? 'active' : ''}`} onClick={() => setActiveSection('earnings')}>Earnings</button>
        <button type="button" className={`chip-btn ${activeSection === 'profile' ? 'active' : ''}`} onClick={() => setActiveSection('profile')}>Profile</button>
        <button type="button" className={`chip-btn ${activeSection === 'records' ? 'active' : ''}`} onClick={() => setActiveSection('records')}>Records</button>
      </div>

      {activeSection === 'home' && (
        <div className="mechanic-screen-stack">
          <section className="mechanic-control-grid">
            <article className="panel mechanic-control-card">
              <h3 className="panel-title">New Job Requests</h3>
              <strong>{jobRequests.length}</strong>
              <p>{jobRequests.length > 0 ? 'Customers are waiting for a response.' : 'No new requests right now.'}</p>
            </article>
            <article className="panel mechanic-control-card">
              <h3 className="panel-title">Jobs Today</h3>
              <strong>{activeJobs.length + completedJobs.length}</strong>
              <p>Active and completed jobs for today.</p>
            </article>
            <article className="panel mechanic-control-card">
              <h3 className="panel-title">Earnings</h3>
              <strong>KES {earningsTotal.toLocaleString()}</strong>
              <p>Payments received across completed jobs.</p>
            </article>
            <article className="panel mechanic-control-card">
              <h3 className="panel-title">Rating</h3>
              <strong>{Number(profile.rating || 5).toFixed(1)}</strong>
              <p>Customer score based on your current profile.</p>
            </article>
          </section>

          <section className="mechanic-split-grid">
            <article className="panel">
              <h3 className="panel-title">Nearby Customers Needing Help</h3>
              {nearbyRequests.length === 0 && <p className="minor-note">No nearby requests available.</p>}
              <div className="mechanic-request-list">
                {nearbyRequests.map((booking) => (
                  <div key={booking.id} className="mechanic-request-card">
                    <strong>{booking.user_name || booking.user_email}</strong>
                    <span>{booking.issue_description || booking.service_type}</span>
                    <span>{booking.customer_location || 'Location not shared yet'}</span>
                    <span>{booking.created_at ? new Date(booking.created_at).toLocaleString() : 'Just now'}</span>
                  </div>
                ))}
              </div>
            </article>
            <article className="panel mechanic-intro">
              <h3 className="panel-title">Automation Status</h3>
              <p className="hero-subtitle">Garage assignment keeps chats routed only to your team.</p>
              {mechanicReminderStatus && (
                <div className="mechanic-status-banner">{mechanicReminderStatus}</div>
              )}
            </article>
          </section>
        </div>
      )}

      {activeSection === 'requests' && (
        <section className="panel">
          <div className="mechanic-records-header">
            <div>
              <h3 className="panel-title">Job Requests</h3>
              <p className="hero-subtitle">Accept the right jobs for your garage and decline the rest.</p>
            </div>
            <div className="mechanic-record-count">{jobRequests.length} open</div>
          </div>
          <div className="mechanic-request-list">
            {jobRequests.length === 0 && <div className="mechanic-empty">No job requests at the moment.</div>}
            {jobRequests.map((booking) => (
              <article key={booking.id} className="mechanic-request-card">
                <div className="mechanic-record-top">
                  <div>
                    <h4>{booking.user_name || booking.user_email}</h4>
                    <p>{booking.issue_description || booking.service_type}</p>
                  </div>
                  <span className="mechanic-distance-pill">Nearby</span>
                </div>
                <div className="mechanic-meta">
                  <span>Location: {booking.customer_location || 'Not shared'}</span>
                  <span>Garage: {booking.garage}</span>
                  <span>Distance: ~4.2 km</span>
                  <span>Posted: {booking.created_at ? new Date(booking.created_at).toLocaleString() : 'Now'}</span>
                </div>
                <div className="mechanic-request-actions">
                  <button type="button" className="btn" onClick={() => { setActiveBookingId(booking.id); updateBookingStatus(booking.id, 'Accepted', etaMinutes); }}>
                    Accept
                  </button>
                  <button type="button" className="btn-soft" onClick={() => updateBookingStatus(booking.id, 'Declined')}>
                    Decline
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {activeSection === 'chat' && (
        <section className="panel">
          <div className="mechanic-bookings-grid">
            <div className="mechanic-booking-list">
              {activeJobs.length === 0 && <div className="mechanic-empty">Accept a job to start chatting.</div>}
              {activeJobs.map((booking) => (
                <button
                  key={booking.id}
                  type="button"
                  className={`mechanic-booking-item ${activeBooking?.id === booking.id ? 'active' : ''}`}
                  onClick={() => setActiveBookingId(booking.id)}
                >
                  <strong>{booking.user_name || booking.user_email}</strong>
                  <span>{booking.issue_description || booking.service_type}</span>
                  <span>{booking.status}</span>
                </button>
              ))}
            </div>

            <div className="mechanic-booking-detail">
              {!activeBooking && <div className="mechanic-empty">Select an active job to open chat.</div>}
              {activeBooking && (
                <>
                  <div className="mechanic-booking-summary">
                    <h4>{activeBooking.user_name || activeBooking.user_email}</h4>
                    <p>{activeBooking.customer_location || activeBooking.garage}</p>
                    <p>{activeBooking.issue_description || activeBooking.service_type}</p>
                  </div>

                  <div className="mechanic-chat-thread">
                    {bookingMessages.map((message) => (
                      <div key={message.id} className={`chat-bubble ${message.sender_role === 'mechanic' ? 'user' : 'mechanic'}`}>
                        <strong>{message.author_name}</strong>
                        <span>{message.message}</span>
                      </div>
                    ))}
                  </div>

                  <div className="chat-quick-actions">
                    <button type="button" className="btn" onClick={() => sendMechanicMessage("I'm on my way")}>I'm on my way</button>
                    <button type="button" className="btn-soft" onClick={() => sendMechanicMessage(`ETA is about ${etaMinutes} minutes.`)}>Share ETA</button>
                  </div>

                  <div className="chat-compose">
                    <input className="input" placeholder="Message customer" value={mechanicDraft} onChange={(e) => setMechanicDraft(e.target.value)} />
                    <button type="button" className="btn" onClick={() => sendMechanicMessage()}>Send</button>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>
      )}

      {activeSection === 'map' && (
        <section className="panel">
          <h3 className="panel-title">Map and Navigation</h3>
          {!activeBooking && <p className="minor-note">Accept a job to view route details.</p>}
          {activeBooking && (
            <div className="mechanic-map-panel">
              <div className="mechanic-booking-summary">
                <h4>{activeBooking.user_name || activeBooking.user_email}</h4>
                <p>Customer location: {activeBooking.customer_location || 'Not shared yet'}</p>
                <p>Route to garage: {activeBooking.garage}</p>
              </div>
              <div className="mechanic-map-placeholder">
                Google Maps route preview can open from the button below.
              </div>
              {activeBooking.customer_location && (
                <a
                  className="btn"
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(activeBooking.customer_location)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open in Google Maps
                </a>
              )}
            </div>
          )}
        </section>
      )}

      {activeSection === 'jobs' && (
        <section className="panel">
          <h3 className="panel-title">Jobs Management</h3>
          <div className="mechanic-jobs-board">
            <article className="mechanic-job-column">
              <h4>Active Jobs</h4>
              {activeJobs.map((booking) => (
                <div key={booking.id} className="mechanic-request-card compact">
                  <strong>{booking.user_name || booking.user_email}</strong>
                  <span>{booking.issue_description || booking.service_type}</span>
                  <span>{booking.status}</span>
                  <div className="mechanic-inline-actions">
                    <input className="input" value={etaMinutes} onChange={(e) => setEtaMinutes(e.target.value)} />
                    <button type="button" className="btn-soft" onClick={() => updateBookingStatus(booking.id, 'Diagnosing', etaMinutes)}>Diagnosing</button>
                    <button type="button" className="btn-soft" onClick={() => updateBookingStatus(booking.id, 'Repairing', etaMinutes)}>Repairing</button>
                    <button type="button" className="btn" onClick={() => updateBookingStatus(booking.id, 'Done', etaMinutes)}>Done</button>
                  </div>
                </div>
              ))}
            </article>
            <article className="mechanic-job-column">
              <h4>Completed Jobs</h4>
              {completedJobs.map((booking) => (
                <div key={booking.id} className="mechanic-request-card compact">
                  <strong>{booking.user_name || booking.user_email}</strong>
                  <span>{booking.issue_description || booking.service_type}</span>
                  <span>Payment: KES {Number(booking.estimated_cost || 0).toLocaleString()}</span>
                </div>
              ))}
            </article>
            <article className="mechanic-job-column">
              <h4>Cancelled Jobs</h4>
              {cancelledJobs.map((booking) => (
                <div key={booking.id} className="mechanic-request-card compact">
                  <strong>{booking.user_name || booking.user_email}</strong>
                  <span>{booking.issue_description || booking.service_type}</span>
                  <span>{booking.status}</span>
                </div>
              ))}
            </article>
          </div>
        </section>
      )}

      {activeSection === 'earnings' && (
        <section className="panel">
          <div className="mechanic-records-header">
            <div>
              <h3 className="panel-title">Earnings and Payments</h3>
              <p className="hero-subtitle">Track total earnings, job payments, and payout visibility.</p>
            </div>
            <div className="mechanic-record-count">KES {earningsTotal.toLocaleString()}</div>
          </div>
          <div className="mechanic-earnings-grid">
            {payments.length === 0 && <div className="mechanic-empty">No payments recorded yet.</div>}
            {payments.map((payment) => (
              <article key={payment.id} className="mechanic-request-card compact">
                <strong>{payment.service_type || 'Service payment'}</strong>
                <span>Amount: KES {Number(payment.amount || 0).toLocaleString()}</span>
                <span>Status: {payment.status}</span>
                <span>{payment.receipt_number}</span>
              </article>
            ))}
          </div>
        </section>
      )}

      {activeSection === 'profile' && (
        <section className="panel">
          <div className="mechanic-profile-grid">
            <article className="mechanic-intro">
              <h3 className="panel-title">Profile and Settings</h3>
              <p className="hero-subtitle">Update your skills, service area, and garage presence.</p>
              <div className="mechanic-rating-card">
                <strong>{Number(profile.rating || 5).toFixed(1)}</strong>
                <span>Ratings and reviews</span>
              </div>
            </article>
            <article className="mechanic-form-panel">
              <form className="grid" onSubmit={(e) => { e.preventDefault(); handleSaveProfile(); }}>
                <input className="input" placeholder="Name" value={profile.name} onChange={(e) => setProfile((prev) => ({ ...prev, name: e.target.value }))} />
                <input className="input" placeholder="Garage" value={profile.garage_name} onChange={(e) => setProfile((prev) => ({ ...prev, garage_name: e.target.value }))} />
                <input className="input" placeholder="Photo URL" value={profile.photo_url} onChange={(e) => setProfile((prev) => ({ ...prev, photo_url: e.target.value }))} />
                <input className="input" placeholder="Skills (engine repair, tire change)" value={profile.skills} onChange={(e) => setProfile((prev) => ({ ...prev, skills: e.target.value }))} />
                <input className="input" placeholder="Service area" value={profile.service_area} onChange={(e) => setProfile((prev) => ({ ...prev, service_area: e.target.value }))} />
                <button type="submit" className="btn">Save Profile</button>
              </form>
            </article>
          </div>
        </section>
      )}

      {activeSection === 'records' && (
        <>
          <div className="mechanic-layout">
            <section className="panel mechanic-intro">
              <div className="mechanic-badge">Service Records</div>
              <h3 className="panel-title">Customer Service Follow-Up</h3>
              <p className="hero-subtitle">
                Record each visit, keep customer contact details up to date, and keep monthly service reminders running.
              </p>
              {mechanicReminderStatus && (
                <div className="mechanic-status-banner">{mechanicReminderStatus}</div>
              )}
            </section>

            <section className="panel mechanic-form-panel">
              <h3 className="panel-title">Add Service Record</h3>
              <form onSubmit={handleCreateServiceRecord} className="grid mechanic-form-grid">
                <input
                  className="input"
                  placeholder="Plate Number"
                  value={newServiceRecord.plate_number}
                  onChange={(e) => handleServicePlateChange(e.target.value)}
                  required
                />
                <input
                  className="input"
                  placeholder={matchingRecord?.customer_email ? `Customer Email (${matchingRecord.customer_email})` : 'Customer Email'}
                  type="email"
                  value={newServiceRecord.customer_email}
                  onChange={(e) => setNewServiceRecord((prev) => ({ ...prev, customer_email: e.target.value }))}
                />
                <input
                  className="input"
                  placeholder="Service Title"
                  value={newServiceRecord.title}
                  onChange={(e) => setNewServiceRecord((prev) => ({ ...prev, title: e.target.value }))}
                  required
                />
                <input
                  className="input"
                  placeholder="Description (optional)"
                  value={newServiceRecord.description}
                  onChange={(e) => setNewServiceRecord((prev) => ({ ...prev, description: e.target.value }))}
                />
                <input
                  className="input"
                  placeholder="Cost (optional)"
                  type="text"
                  inputMode="decimal"
                  value={newServiceRecord.cost}
                  onChange={(e) => setNewServiceRecord((prev) => ({ ...prev, cost: e.target.value }))}
                />
                <button className="btn" type="submit">Save Record</button>
              </form>
            </section>
          </div>

          <div className="panel mechanic-records-panel">
            <div className="mechanic-records-header">
              <div>
                <h3 className="panel-title">Serviced Customers</h3>
                <p className="hero-subtitle">Use Edit to change customer contact details or update the service entry.</p>
              </div>
              <div className="mechanic-record-count">{servicedRecords.length} records</div>
            </div>

            {servicedRecords.length === 0 && <div className="mechanic-empty">No service records yet.</div>}

            <div className="mechanic-record-grid">
              {servicedRecords.map((record) => (
                <article key={record.id} className="mechanic-record-card">
                  <div className="mechanic-record-top">
                    <div>
                      <h4>{record.title}</h4>
                      <p>{record.vehicle}</p>
                    </div>
                    <button className="btn-soft mechanic-edit-btn" type="button" onClick={() => handleEditServiceRecord(record)}>
                      Edit
                    </button>
                  </div>
                  <div className="mechanic-meta">
                    <span>Plate: {record.plate_number}</span>
                    <span>Email: {record.customer_email || 'No customer email'}</span>
                    <span>Cost: ${record.cost ?? 'N/A'}</span>
                    <span>{record.created_at ? new Date(record.created_at).toLocaleString() : 'Unknown date'}</span>
                  </div>
                  {record.description && <p className="mechanic-description">{record.description}</p>}
                </article>
              ))}
            </div>
          </div>
        </>
      )}
    </>
  );
}
