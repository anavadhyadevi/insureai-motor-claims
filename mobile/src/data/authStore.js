import React, { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from 'react';
import * as SecureStore from 'expo-secure-store';
import {
  configureApiAuth, getMe, listClaims, listPolicies, login as apiLogin,
  updateMe as apiUpdateMe,
  listNotifications, register as apiRegister, logoutSession,
} from './apiClient';

const TOKEN_KEY = 'insureai_access_token';
const AuthContext = createContext(null);

function normalizePolicy(policy) {
  return {
    ...policy,
    id: String(policy.policy_id),
    policyId: policy.policy_id,
    vehicleId: String(policy.policy_id),
    policyNumber: policy.policy_number,
    vehicleName: policy.vehicle_number,
    vehicleNumber: policy.vehicle_number,
    type: 'Motor',
    startDate: policy.valid_from,
    endDate: policy.valid_to,
    idv: policy.sum_insured,
    premium: null,
    ncb: null,
    status: new Date(`${policy.valid_to}T23:59:59`) >= new Date() ? 'active' : 'expired',
    addOns: [],
    coverages: [],
  };
}

function normalizeUser(user) {
  return {
    ...user,
    id: user.user_id,
    memberSince: user.created_at
      ? new Date(user.created_at).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
      : '—',
  };
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [policies, setPolicies] = useState([]);
  const [claims, setClaims] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [localVehicles, setLocalVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [mustLogin, setMustLogin] = useState(false);
  const [sessionMessage, setSessionMessage] = useState('');
  const tokenRef = useRef(null);

  const refreshNotifications = useCallback(async () => {
    const rows = await listNotifications();
    setNotifications(rows.map((item) => ({
      ...item,
      id: item.notification_id,
      title: 'Claim update',
      date: item.created_at,
      read: item.is_read,
      type: 'info',
    })));
  }, []);

  const applySession = useCallback(async (result) => {
    await SecureStore.setItemAsync(TOKEN_KEY, result.access_token);
    tokenRef.current = result.access_token;
    setToken(result.access_token);
    setUser(normalizeUser(result.user));
    setMustLogin(false);
    setSessionMessage('');
    const rows = await listPolicies();
    setPolicies(rows.map(normalizePolicy));
    setClaims(await listClaims());
    await refreshNotifications();
  }, [refreshNotifications]);

  const clearSession = useCallback(async (showLogin = false, message = '') => {
    tokenRef.current = null;
    setToken(null);
    setUser(null);
    setPolicies([]);
    setClaims([]);
    setNotifications([]);
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    setMustLogin(showLogin);
    setSessionMessage(message);
  }, []);

  const handleUnauthorized = useCallback(() => clearSession(true, 'Your session expired or was revoked. Please sign in again.'), [clearSession]);

  useEffect(() => {
    configureApiAuth({
      getToken: async () => tokenRef.current || SecureStore.getItemAsync(TOKEN_KEY),
      onUnauthorized: handleUnauthorized,
    });
  }, [handleUnauthorized]);

  useEffect(() => {
    let active = true;
    (async () => {
      let stored = null;
      try {
        stored = await SecureStore.getItemAsync(TOKEN_KEY);
        if (!stored) return;
        tokenRef.current = stored;
        setToken(stored);
        const profile = await getMe();
        const rows = await listPolicies();
        const claimRows = await listClaims();
        const notificationRows = await listNotifications();
        if (active) {
          setUser(normalizeUser(profile));
          setPolicies(rows.map(normalizePolicy));
          setClaims(claimRows);
          setNotifications(notificationRows.map((item) => ({
            ...item, id: item.notification_id, title: 'Claim update',
            date: item.created_at, read: item.is_read, type: 'info',
          })));
        }
      } catch {
        if (active) await clearSession(!!stored, stored ? 'Your session expired or was revoked. Please sign in again.' : '');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [clearSession]);

  const login = useCallback(async (email, password) => {
    await applySession(await apiLogin({ email: email.trim(), password }));
  }, [applySession]);

  const register = useCallback(async (name, email, password, phone) => {
    await applySession(await apiRegister({ name: name.trim(), email: email.trim(), password, phone: phone?.trim() || null }));
  }, [applySession]);

  const updateProfile = useCallback(async (profile) => {
    const updated = await apiUpdateMe(profile);
    setUser(normalizeUser(updated));
    return updated;
  }, []);

  const logout = useCallback(async () => {
    try { if (tokenRef.current) await logoutSession(); } catch { /* Clear local credentials even when offline. */ }
    await clearSession(false);
  }, [clearSession]);

  const refreshPolicies = useCallback(async () => {
    const rows = await listPolicies();
    setPolicies(rows.map(normalizePolicy));
    return rows.map(normalizePolicy);
  }, []);

  const refreshClaims = useCallback(async () => {
    const rows = await listClaims();
    setClaims(rows);
    return rows;
  }, []);

  const markNotificationReadLocal = useCallback((id) => {
    setNotifications((items) => items.map((item) => item.id === id ? { ...item, read: true } : item));
  }, []);

  const addVehicle = useCallback((vehicleData) => {
    const id = String(Date.now());
    setLocalVehicles((current) => [...current, { id, ...vehicleData, policyId: null }]);
    return id;
  }, []);

  const vehicles = useMemo(() => [
    ...policies.map((policy) => ({
      id: String(policy.policy_id),
      nickname: policy.vehicle_number,
      manufacturer: '',
      model: '',
      year: null,
      regNumber: policy.vehicle_number,
      color: null,
      fuelType: null,
      policyId: String(policy.policy_id),
    })),
    ...localVehicles,
  ], [policies, localVehicles]);

  const value = useMemo(() => ({
    user, vehicles, policies, claims, notifications, setNotifications, refreshNotifications, markNotificationReadLocal,
    login, register, updateProfile, logout, addVehicle, refreshPolicies, refreshClaims,
    isLoggedIn: !!token && !!user, token, loading, mustLogin, sessionMessage, clearSessionMessage: () => setSessionMessage(''),
  }), [user, vehicles, policies, claims, notifications, login, register, updateProfile, logout, addVehicle,
    refreshPolicies, refreshClaims, refreshNotifications, markNotificationReadLocal, token, loading, mustLogin, sessionMessage]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
