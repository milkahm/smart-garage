import React, { useEffect, useState } from 'react';
import API, { setToken } from '../utils/api';
import { useLocation, useNavigate } from 'react-router-dom';

export default function Login() {
  const [name, setName] = useState(localStorage.getItem('user_name') || '');
  const [garageName, setGarageName] = useState(localStorage.getItem('garage_name') || '');
  const [email, setEmail] = useState(localStorage.getItem('last_email') || '');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('user');
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const preferredRole = location.state?.preferredRole;
    const preferredEmail = location.state?.preferredEmail;
    const preferredName = location.state?.preferredName;
    const preferredGarageName = location.state?.preferredGarageName;

    if (preferredRole === 'user' || preferredRole === 'mechanic') {
      setRole(preferredRole);
    }

    if (typeof preferredEmail === 'string' && preferredEmail.trim()) {
      setEmail(preferredEmail.trim().toLowerCase());
    }

    if (typeof preferredName === 'string' && preferredName.trim()) {
      setName(preferredName.trim());
    }

    if (typeof preferredGarageName === 'string' && preferredGarageName.trim()) {
      setGarageName(preferredGarageName.trim());
    }
  }, [location.state]);

  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      const res = await API.post('/auth/login', { name, garage_name: garageName, email, password, role });
      localStorage.setItem('token', res.data.access_token);
      localStorage.setItem('role', res.data.role || role);
      localStorage.setItem('last_email', email.trim().toLowerCase());
      localStorage.setItem('user_name', (res.data.name || name || '').trim());
      localStorage.setItem('garage_name', (res.data.garage_name || garageName || '').trim());
      setToken(res.data.access_token);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || err.response?.data?.msg || 'Login failed');
    }
  };

  return (
    <div className="login-wrap">
      <div className="screen-card login-phone">
        <h1 className="hero-title">Welcome to Smart Garage</h1>
        <p className="hero-subtitle">Choose your mode and continue</p>

        <div className="role-cards">
          <button type="button" className={`role-card ${role === 'user' ? 'active' : ''}`} onClick={() => setRole('user')}>
            <p className="role-card-title">Login as User</p>
            <p className="role-card-copy">Track your car health, records, and nearby support</p>
          </button>
          <button type="button" className={`role-card ${role === 'mechanic' ? 'active' : ''}`} onClick={() => setRole('mechanic')}>
            <p className="role-card-title">Login as Mechanic</p>
            <p className="role-card-copy">Manage serviced vehicles and maintenance records</p>
          </button>
        </div>

        <form onSubmit={handleLogin} className="login-form">
          <input
            className="input"
            type="text"
            placeholder="Your Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          {role === 'mechanic' && (
            <input
              className="input"
              type="text"
              placeholder="Garage Name"
              value={garageName}
              onChange={(e) => setGarageName(e.target.value)}
              required
            />
          )}
          <input
            className="input"
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <input
            className="input"
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          {error && <p className="error-banner">{error}</p>}
          <button className="btn" type="submit">Continue</button>
          <p className="minor-note">By continuing, you agree to Smart Garage terms and privacy policy.</p>
        </form>
      </div>
    </div>
  );
}
