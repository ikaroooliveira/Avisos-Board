import { writeFileSync } from 'fs';
const { SUPABASE_URL: url, SUPABASE_ANON_KEY: key } = process.env;
if (!url || !key) throw Error('Defina SUPABASE_URL e SUPABASE_ANON_KEY');
writeFileSync('public/config.js', `window.CFG=${JSON.stringify({ url, key })};`);
