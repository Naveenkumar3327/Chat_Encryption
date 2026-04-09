import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import styles from './AuthPage.module.css';

export default function AuthPage() {
  const [isLogin, setIsLogin] = useState(true);
  const [form, setForm] = useState({ username: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login, register } = useAuth();
  const { theme, toggle } = useTheme();

  const handle = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (isLogin) {
        await login(form.email, form.password);
      } else {
        if (!form.username) { setError('Username required'); setLoading(false); return; }
        await register(form.username, form.email, form.password);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Something went wrong');
    }
    setLoading(false);
  };

  return (
    <div className={styles.container}>
      <button className={styles.themeBtn} onClick={toggle} title="Toggle theme">
        {theme === 'light' ? '🌙' : '☀️'}
      </button>

      <div className={styles.card}>
        <div className={styles.logo}>
          <span className={styles.logoIcon}>🔐</span>
          <h1 className={styles.logoText}>SecureChat</h1>
          <p className={styles.logoSub}>End-to-end encrypted messaging</p>
        </div>

        <div className={styles.tabs}>
          <button className={`${styles.tab} ${isLogin ? styles.active : ''}`} onClick={() => { setIsLogin(true); setError(''); }}>Sign In</button>
          <button className={`${styles.tab} ${!isLogin ? styles.active : ''}`} onClick={() => { setIsLogin(false); setError(''); }}>Sign Up</button>
        </div>

        <form onSubmit={submit} className={styles.form}>
          {!isLogin && (
            <div className={styles.field}>
              <label>Username</label>
              <input name="username" value={form.username} onChange={handle} placeholder="Choose a username" required />
            </div>
          )}
          <div className={styles.field}>
            <label>Email</label>
            <input name="email" type="email" value={form.email} onChange={handle} placeholder="your@email.com" required />
          </div>
          <div className={styles.field}>
            <label>Password</label>
            <input name="password" type="password" value={form.password} onChange={handle} placeholder="••••••••" required minLength={6} />
          </div>

          {error && <p className={styles.error}>{error}</p>}

          <button type="submit" className={styles.submit} disabled={loading}>
            {loading ? 'Please wait…' : isLogin ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className={styles.features}>
          <span>🔒 AES-256 Encrypted</span>
          <span>🔑 ECDH Key Exchange</span>
          <span>⏩ Forward Secrecy</span>
        </div>
      </div>
    </div>
  );
}
