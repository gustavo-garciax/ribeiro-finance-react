import { createContext } from 'react';

// Objeto do contexto, separado do Provider para o Fast Refresh funcionar.
export const FinanceContext = createContext(null);
