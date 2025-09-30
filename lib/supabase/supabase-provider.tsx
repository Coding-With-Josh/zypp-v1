import { createClient, SupabaseClient } from '@supabase/supabase-js';
import Constants from 'expo-constants';
import { createContext, useContext, useEffect, useState } from 'react';

interface SupabaseContextType {
  supabase: SupabaseClient;
  initialized: boolean;
}

const SupabaseContext = createContext<SupabaseContextType>({
  supabase: createClient(
    Constants.expoConfig?.extra?.supabaseUrl ?? '',
    Constants.expoConfig?.extra?.supabaseAnonKey ?? ''
  ),
  initialized: false,
});

export function SupabaseProvider({ children }: { children: React.ReactNode }) {
  const [supabase] = useState(() =>
    createClient(
      Constants.expoConfig?.extra?.supabaseUrl ?? '',
      Constants.expoConfig?.extra?.supabaseAnonKey ?? ''
    )
  );
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    const initializeSupabase = async () => {
      try {
        // Check if we can connect to Supabase
        const { data: { user } } = await supabase.auth.getUser();
        console.log('Supabase initialized', user ? 'with user' : 'without user');
        setInitialized(true);
      } catch (error) {
        console.error('Failed to initialize Supabase:', error);
        setInitialized(false);
      }
    };

    initializeSupabase();
  }, [supabase]);

  return (
    <SupabaseContext.Provider value={{ supabase, initialized }}>
      {children}
    </SupabaseContext.Provider>
  );
}

export function useSupabase() {
  const context = useContext(SupabaseContext);
  if (!context) {
    throw new Error('useSupabase must be used within a SupabaseProvider');
  }
  return context;
}