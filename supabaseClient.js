import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://norbdevivicuknpjndlh.supabase.co'
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5vcmJkZXZpdmljdWtucGpuZGxoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY0MTM4MTQsImV4cCI6MjA5MTk4OTgxNH0.irzwqwH5rC2H22FmmmTg8_srn_rSZKehNSd14L8rhuo'

export const supabase = createClient(supabaseUrl, supabaseAnonKey)