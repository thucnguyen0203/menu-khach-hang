import { createClient } from '@supabase/supabase-js';

// 1. Vào supabase.com -> tạo project mới (miễn phí)
// 2. Vào Project Settings -> API -> copy "Project URL" và "anon public" key
// 3. Dán vào 2 dòng bên dưới
const SUPABASE_URL = 'https://dxufjmnquldaytvtmqqs.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImR4dWZqbW5xdWxkYXl0dnRtcXFzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM0MTQ4MjAsImV4cCI6MjA5ODk5MDgyMH0.Pb9F2358Ma5bfQZu2EX56hpre69N0O2AXlHpFZL5gZQ';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
