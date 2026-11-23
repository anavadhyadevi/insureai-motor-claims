import React, { createContext, useContext, useState } from 'react';

const InsurerContext = createContext();

export const insurers = [
  { id: 'all', name: 'All Insurers', short: 'All', color: '#64748B' },
  { id: 'bajaj', name: 'Bajaj Allianz', short: 'Bajaj', color: '#0066B3' },
  { id: 'icici', name: 'ICICI Lombard', short: 'ICICI', color: '#B02A30' },
  { id: 'sbi', name: 'SBI General', short: 'SBI', color: '#1A5276' },
];

export function matchInsurer(claim, insurerId) {
  if (insurerId === 'all') return true;
  const map = {
    bajaj: 'Bajaj Allianz',
    icici: 'ICICI Lombard',
    sbi: 'SBI General',
  };
  return claim.policy.insurer === map[insurerId];
}

export function InsurerProvider({ children }) {
  const [selected, setSelected] = useState('all');
  return (
    <InsurerContext.Provider value={{ selected, setSelected }}>
      {children}
    </InsurerContext.Provider>
  );
}

export function useInsurer() {
  return useContext(InsurerContext);
}
