import { createContext, useContext } from 'react';

// The signed-in user (as returned by /auth/verify or the login response), or null
export const CurrentUserContext = createContext(null);

export const useCurrentUser = () => useContext(CurrentUserContext);
