// Sjekk om migrasjon 93 er tatt i bruk
import { createClient } from '@supabase/supabase-js';
import * as fs from 'fs';
import * as path from 'path';

const envContent = fs.readFileSync(path.join(process.cwd(), '.env.local'), 'utf8');
const env = Object.fromEntries(
  envContent.split('\n').map(line => {
    const [key, ...rest] = line.split('=');
    return [key, rest.join('=')];
  })
);

const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

async function checkMigration() {
  const checks: Record<string, boolean> = {
    pilotColumns: false,
    adminNotifications: false,
    buyHoneyHc: false,
    buyHoneyNok: false,
    resellHoney: false,
    createMarketVisitorProfile: false,
    honeyListingCurrency: false,
  };

  // 1. Sjekk om profiles har pilot-kolonner
  try {
    const { error } = await supabase
      .from('profiles')
      .select('is_pilot_user, pilot_requested_at, pilot_requested_features, phone')
      .limit(1);
    if (!error) checks.pilotColumns = true;
    else console.log('profiles kolonner feil:', error.message);
  } catch (e: any) { console.log('profiles:', e.message); }

  // 2. Sjekk admin_notifications tabell
  try {
    const { error } = await supabase
      .from('admin_notifications')
      .select('id')
      .limit(1);
    if (!error) checks.adminNotifications = true;
    else console.log('admin_notifications feil:', error.message);
  } catch (e: any) { console.log('admin_notifications:', e.message); }

  // 3. Sjekk RPCer
  const rpcs: [string, () => any, string][] = [
    ['buy_honey_with_hc', () => supabase.rpc('buy_honey_with_hc', { p_listing_id: '00000000-0000-0000-0000-000000000000', p_buyer_id: '00000000-0000-0000-0000-000000000000', p_amount_kg: 1 }), 'buyHoneyHc'],
    ['buy_honey_nok', () => supabase.rpc('buy_honey_nok', { p_listing_id: '00000000-0000-0000-0000-000000000000', p_buyer_id: '00000000-0000-0000-0000-000000000000', p_amount_kg: 1 }), 'buyHoneyNok'],
    ['resell_honey', () => supabase.rpc('resell_honey', { p_tx_id: '00000000-0000-0000-0000-000000000000', p_seller_id: '00000000-0000-0000-0000-000000000000', p_price_per_kg: 1 }), 'resellHoney'],
    ['create_market_visitor_profile', () => supabase.rpc('create_market_visitor_profile', { p_user_id: '00000000-0000-0000-0000-000000000000', p_full_name: 'x', p_phone: 'x' }), 'createMarketVisitorProfile'],
  ];

  for (const [name, fn, key] of rpcs) {
    try {
      const { error } = await fn();
      if (error && (error.message?.includes('does not exist') || error.code === '42883')) {
        console.log(`${name} finnes IKKE:`, error.message);
      } else {
        checks[key] = true;
        console.log(`${name} finnes OK`);
      }
    } catch (e: any) {
      console.log(`${name} feil:`, e.message);
    }
  }

  // 4. Sjekk honey_listings.currency
  try {
    const { error } = await supabase
      .from('honey_listings')
      .select('currency, keeper_id, original_listing_id, min_purchase_kg')
      .limit(1);
    if (!error) checks.honeyListingCurrency = true;
    else console.log('honey_listings kolonner feil:', error.message);
  } catch (e: any) { console.log('honey_listings:', e.message); }

  console.log('\n=== MIGRATION 93 STATUS ===');
  console.log(JSON.stringify(checks, null, 2));
  const allDone = Object.values(checks).every(Boolean);
  console.log(allDone ? '\n✅ Migrasjon 93 er tatt i bruk' : '\n❌ Migrasjon 93 er IKE tatt i bruk');
}

checkMigration();
