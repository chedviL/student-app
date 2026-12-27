import { createClient } from '@supabase/supabase-js';
import { notePasswordLink } from '../utils/passwordLink';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

notePasswordLink(); // before createClient: it clears the address

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    storageKey: 'yeshiva-auth',
  },
});
