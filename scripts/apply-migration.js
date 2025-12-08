/**
 * Apply profiles migration to Supabase database
 * Run with: node scripts/apply-migration.js
 */

import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const supabaseUrl = process.env.VITE_SUPABASE_URL || 'https://zoxpigqtpkdsqdnlgpxx.supabase.co';
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpveHBpZ3F0cGtkc3FkbmxncHh4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTc5Mjg2NzAsImV4cCI6MjA3MzUwNDY3MH0.sqdqBoonc3LbapW6LF9lILLgLrrKq5U5vCaeKUQtLC0';

const supabase = createClient(supabaseUrl, supabaseKey);

async function runMigration() {
  try {
    const migrationPath = join(__dirname, '../supabase/migrations/20251117_profiles.sql');
    const sql = readFileSync(migrationPath, 'utf-8');
    
    console.log('Applying profiles migration...');
    
    const { data, error } = await supabase.rpc('exec_sql', { sql_query: sql });
    
    if (error) {
      console.error('Migration failed:', error);
      process.exit(1);
    }
    
    console.log('✅ Profiles table created successfully!');
  } catch (err) {
    console.error('Error:', err.message);
    console.log('\n⚠️  Please apply the migration manually in Supabase SQL Editor:');
    console.log('1. Go to: https://supabase.com/dashboard/project/zoxpigqtpkdsqdnlgpxx/sql');
    console.log('2. Copy and paste the contents of: supabase/migrations/20251117_profiles.sql');
    console.log('3. Click "Run"');
  }
}

runMigration();
