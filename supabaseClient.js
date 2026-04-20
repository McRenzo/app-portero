import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://rpjjzwehnmnsgyhfxtel.supabase.co'
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJwamp6d2Vobm1uc2d5aGZ4dGVsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY2NTA4NjEsImV4cCI6MjA5MjIyNjg2MX0.QSCXtPFM-EjID9GjcW3KaBBrq1LjUZiOuG1WVYb5hVE'

export const supabase = createClient(supabaseUrl, supabaseAnonKey)