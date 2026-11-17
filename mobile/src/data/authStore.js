import React, { createContext, useContext, useState, useCallback } from 'react';
import { mockAccounts, vehicles as allVehicles, policies as allPolicies } from './mockData';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [currentUserId, setCurrentUserId] = useState(null);
  const [vehicles, setVehicles] = useState(allVehicles);
  const [policies, setPolicies] = useState(allPolicies);

  const user = currentUserId
    ? mockAccounts.find(a => a.id === currentUserId) || null
    : null;

  const userVehicles = user
    ? vehicles.filter(v => user.vehicleIds.includes(v.id))
    : [];

  const userPolicies = userVehicles
    .map(v => policies.find(p => p.vehicleId === v.id))
    .filter(Boolean);

  const login = useCallback((accountId) => {
    setCurrentUserId(accountId);
  }, []);

  const logout = useCallback(() => {
    setCurrentUserId(null);
  }, []);

  const addVehicle = useCallback((vehicleData) => {
    const newId = String(Date.now());
    const newVehicle = { id: newId, ...vehicleData, policyId: null };
    setVehicles(prev => [...prev, newVehicle]);
    const account = mockAccounts.find(a => a.id === currentUserId);
    if (account) account.vehicleIds.push(newId);
    return newId;
  }, [currentUserId]);

  const addPolicy = useCallback((vehicleId, policyData) => {
    const newId = String(Date.now());
    const newPolicy = { id: newId, vehicleId, ...policyData };
    setPolicies(prev => [...prev, newPolicy]);
    setVehicles(prev =>
      prev.map(v => v.id === vehicleId ? { ...v, policyId: newId } : v)
    );
    return newId;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        vehicles: userVehicles,
        policies: userPolicies,
        allVehicles: vehicles,
        allPolicies: policies,
        login,
        logout,
        addVehicle,
        addPolicy,
        isLoggedIn: !!currentUserId,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
