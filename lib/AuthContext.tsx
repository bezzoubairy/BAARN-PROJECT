

'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabaseClient } from './supabase-client';


interface AuthContextType {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  logout: () => Promise<void>;
}


const AuthContext = createContext<AuthContextType | undefined>(undefined);


interface AuthProviderProps {
  children: ReactNode;
}


export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Fetch the initial session and user
    const initializeAuth = async () => {
      try {
        const { data: { session: initialSession } } = await supabaseClient.auth.getSession();
        setSession(initialSession);
        setUser(initialSession?.user ?? null);
      } catch (error) {
        console.error('[Auth] Failed to initialize session:', error);
      } finally {
        setIsLoading(false);
      }
    };

    initializeAuth();

    // Listen for changes in auth state like sign in or sign out
    const { data: { subscription } } = supabaseClient.auth.onAuthStateChange(
      (event, newSession) => {
        console.log('[Auth] Auth state changed:', event);
        setSession(newSession);
        setUser(newSession?.user ?? null);
        setIsLoading(false);
      }
    );

    // Cleanup the subscription on unmount
    return () => {
      subscription?.unsubscribe();
    };
  }, []);

 
  const logout = async () => {
    try {
      await supabaseClient.auth.signOut();
      setUser(null);
      setSession(null);
    } catch (error) {
      console.error('[Auth] Logout failed:', error);
      throw error;
    }
  };

  
  const value: AuthContextType = {
    user,
    session,
    isLoading,
    logout,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};


export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  
  if (context === undefined) {
    throw new Error(
      'useAuth must be used within an AuthProvider. ' +
      'Make sure your component is wrapped with <AuthProvider>'
    );
  }
  
  return context;
};


export const useIsAuthenticated = (): boolean => {
  const { user, isLoading } = useAuth();
  return !isLoading && user !== null;
};


export const useAccessToken = (): string | null => {
  const { session } = useAuth();
  return session?.access_token ?? null;
};

export const useUser = (): User | null => {
  const { user } = useAuth();
  return user;
};
