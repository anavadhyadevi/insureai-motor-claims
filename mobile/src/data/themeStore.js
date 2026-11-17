import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';

const LightColors = {
  primary: '#1B3A5C',
  primaryLight: '#2A5A8C',
  primaryDark: '#0F2440',
  secondary: '#00BFA6',
  secondaryLight: '#60A5FA',
  secondaryDark: '#2563EB',
  accent: '#F59E0B',
  white: '#FFFFFF',
  background: '#F8FAFC',
  surface: '#FFFFFF',
  card: '#FFFFFF',
  text: '#1E293B',
  textSecondary: '#64748B',
  textLight: '#94A3B8',
  textOnPrimary: '#FFFFFF',
  textOnSecondary: '#FFFFFF',
  border: '#E2E8F0',
  borderLight: '#F1F5F9',
  success: '#10B981',
  warning: '#F59E0B',
  error: '#EF4444',
  info: '#3B82F6',
  shadow: 'rgba(27, 58, 92, 0.08)',
  overlay: 'rgba(0, 0, 0, 0.5)',
  gradient: {
    primary: ['#1B3A5C', '#2A5A8C'],
    secondary: ['#00BFA6', '#009E8A'],
    hero: ['#1B3A5C', '#1F4A72', '#2A5A8C'],
    card: ['#FFFFFF', '#F8FAFC'],
  },
};

const DarkColors = {
  primary: '#6BA3D6',
  primaryLight: '#8BB8E0',
  primaryDark: '#4A8BC4',
  secondary: '#00D9B8',
  secondaryLight: '#60A5FA',
  secondaryDark: '#3B82F6',
  accent: '#FBBF24',
  white: '#1A1A2E',
  background: '#0F0F1A',
  surface: '#1A1A2E',
  card: '#1E1E32',
  text: '#E8E8F0',
  textSecondary: '#9CA3B8',
  textLight: '#6B7280',
  textOnPrimary: '#FFFFFF',
  textOnSecondary: '#FFFFFF',
  border: '#2D2D44',
  borderLight: '#1E1E32',
  success: '#34D399',
  warning: '#FBBF24',
  error: '#F87171',
  info: '#60A5FA',
  shadow: 'rgba(0, 0, 0, 0.3)',
  overlay: 'rgba(0, 0, 0, 0.7)',
  gradient: {
    primary: ['#1A1A2E', '#16213E'],
    secondary: ['#00D9B8', '#00BFA6'],
    hero: ['#0F0F1A', '#16213E', '#1A1A2E'],
    card: ['#1E1E32', '#1A1A2E'],
  },
};

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [isDark, setIsDark] = useState(false);

  const toggleDark = useCallback(() => setIsDark(d => !d), []);

  const colors = useMemo(() => isDark ? DarkColors : LightColors, [isDark]);

  return (
    <ThemeContext.Provider value={{ isDark, toggleDark, colors }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
