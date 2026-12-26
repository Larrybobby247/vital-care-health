import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { api } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const data = await api.get('/auth/me');
      setUser(data.user);
      setProfile(data.profile || null);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const login = async (email, password) => {
    const data = await api.post('/auth/login', { email, password });
    setUser(data.user);
    await refresh();
    return data.user;
  };
  const register = async (payload) => {
    const data = await api.post('/auth/register', payload);
    setUser(data.user);
    return data;
  };
  const logout = async () => {
    await api.post('/auth/logout');
    setUser(null);
    setProfile(null);
  };
  const can = (permission) => !!user && (user.permissions?.includes('*') || user.permissions?.includes(permission));

  return (
    <AuthContext.Provider value={{ user, profile, loading, login, register, logout, refresh, can }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

export function RequireCustomer({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="p-16 text-center text-muted">Loading your account…</div>;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (user.role !== 'customer') return <Navigate to="/admin/dashboard" replace />;
  if (!user.hasActivePlan) return <Navigate to="/portal/checkout" replace />;
  return children;
}

export function RequireCustomerAccount({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="p-16 text-center text-muted">Loading your account…</div>;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (user.role !== 'customer') return <Navigate to="/admin/dashboard" replace />;
  return children;
}

export function RequireStaff({ children, permission }) {
  const { user, loading, can } = useAuth();
  const location = useLocation();
  if (loading) return <div className="p-16 text-center text-muted">Loading your account…</div>;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (user.role === 'customer') return <Navigate to="/portal/dashboard" replace />;
  if (permission && !can(permission)) return <Forbidden />;
  return children;
}

export function RequireAgent({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-16 text-center text-muted">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'insurance_agent') return <Navigate to={user.role === 'customer' ? '/portal/dashboard' : '/admin/dashboard'} replace />;
  return children;
}

export function Forbidden() {
  return (
    <div className="card p-10 text-center max-w-lg mx-auto my-10">
      <h2 className="text-xl font-semibold">Access restricted</h2>
      <p className="text-muted mt-2 text-sm">Your role does not include permission for this page. Ask an administrator if you need access.</p>
    </div>
  );
}
