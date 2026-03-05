/**
 * seed.js — Insert the initial DAIMON state row.
 *
 * Uses the shared Supabase client from src/utils/supabase.js
 * to upsert the singleton state row with default emotional values.
 *
 * Usage:
 *   node scripts/seed.js
 */

import { createClient } from '@supabase/supabase-js';
import 'dotenv/config';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.error('ERROR: SUPABASE_URL and SUPABASE_SERVICE_KEY must be set in .env');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

const SINGLETON_ID = '00000000-0000-0000-0000-000000000001';

async function seed() {
  console.log('Seeding daimon_state...');

  const { data, error } = await supabase
    .from('daimon_state')
    .upsert(
      {
        id: SINGLETON_ID,
        energy: 0.7,
        curiosity: 0.5,
        boredom: 0.3,
        anxiety: 0.1,
        satisfaction: 0.5,
        focus: 0.5,
      },
      { onConflict: 'id', ignoreDuplicates: true }
    )
    .select();

  if (error) {
    console.error('Seed failed:', error.message);
    process.exit(1);
  }

  console.log('Seed result:', data);
  console.log('Done.');
}

seed();
