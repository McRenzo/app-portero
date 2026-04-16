import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://nsidnxsynkdbsqloaddc.supabase.co'
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5zaWRueHN5bmtkYnNxbG9hZGRjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYyMTUwNDAsImV4cCI6MjA5MTc5MTA0MH0.0L7BSs8giGhDybLG2UKXhcELUuEHgiqyYWXE6TCzjAs'

export const supabase = createClient(supabaseUrl, supabaseAnonKey)