// Turns train_data.csv into compact CSVs for the railway_stations and train_stops tables.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import Papa from 'papaparse';

// The source cuts names at 13 letters and uses old codes, so spell out the busiest stations.
const NAMES = {
  NDLS: 'NEW DELHI', DLI: 'OLD DELHI JN', NZM: 'HAZRAT NIZAMUDDIN (DELHI)', ANVT: 'ANAND VIHAR TERMINAL (DELHI)', BCT: 'MUMBAI CENTRAL (MMCT)',
  CSMT: 'MUMBAI CST (CHHATRAPATI SHIVAJI MAHARAJ TERMINUS)', BDTS: 'BANDRA TERMINUS (MUMBAI)', LTT: 'LOKMANYA TILAK TERMINUS (MUMBAI)', DR: 'DADAR (MUMBAI)', HWH: 'HOWRAH JN (KOLKATA)',
  SDAH: 'SEALDAH (KOLKATA)', KOAA: 'KOLKATA', MAS: 'CHENNAI CENTRAL', MS: 'CHENNAI EGMORE', SBC: 'KSR BENGALURU CITY (BANGALORE)', YPR: 'YESVANTPUR JN (BENGALURU)',
  SC: 'SECUNDERABAD JN (HYDERABAD)', HYB: 'HYDERABAD DECCAN', KCG: 'KACHEGUDA (HYDERABAD)', PUNE: 'PUNE JN', ADI: 'AHMEDABAD JN', JP: 'JAIPUR JN', LKO: 'LUCKNOW CHARBAGH',
  LJN: 'LUCKNOW JN', CNB: 'KANPUR CENTRAL', PNBE: 'PATNA JN', BSB: 'VARANASI JN', ALD: 'PRAYAGRAJ JN (ALLAHABAD, PRYJ)', MGS: 'DEEN DAYAL UPADHYAYA JN (MUGHALSARAI, DDU)',
  BPL: 'BHOPAL JN', HBJ: 'RANI KAMLAPATI (HABIBGANJ, RKMP)', NGP: 'NAGPUR JN', ERS: 'ERNAKULAM JN (KOCHI)', TVC: 'THIRUVANANTHAPURAM CENTRAL (TRIVANDRUM)', GHY: 'GUWAHATI',
  BBS: 'BHUBANESWAR', VSKP: 'VISAKHAPATNAM JN', BZA: 'VIJAYAWADA JN', CDG: 'CHANDIGARH', ASR: 'AMRITSAR JN', ST: 'SURAT', BRC: 'VADODARA JN (BARODA)', INDB: 'INDORE JN',
  MAO: 'MADGAON (GOA)', CBE: 'COIMBATORE JN', RNC: 'RANCHI', DDN: 'DEHRADUN', JAT: 'JAMMU TAWI', FD: 'AYODHYA CANTT (FAIZABAD)',
};

const { data } = Papa.parse(readFileSync('train_data.csv', 'utf8'), { header: true, skipEmptyLines: true });
const stations = new Map();
const stops = [];
const time = t => (/^\d{2}:\d{2}/.test(t) ? t.slice(0, 5) : '');
for (const r of data) {
  const code = r.station_code?.trim().toUpperCase();
  const km = Number(r.distance_from_source);
  if (!code || !Number(r.sequence) || !Number.isFinite(km)) continue;
  stations.set(code, NAMES[code] ?? r.station_name.trim());
  stops.push([r.train_no.trim().replace(/^0+/, ''), Number(r.sequence), code, km, time(r.arrival_time), time(r.departure_time)]);
}
const seen = new Set();
const unique = stops.filter(([train, seq]) => !seen.has(`${train}|${seq}`) && seen.add(`${train}|${seq}`));
const csv = (fields, rows) => Papa.unparse({ fields, data: rows }, { newline: '\n' }) + '\n';
mkdirSync('supabase/seed', { recursive: true });
writeFileSync('supabase/seed/railway_stations.csv', csv(['code', 'name'], [...stations]));
writeFileSync('supabase/seed/train_stops.csv', csv(['train_no', 'sequence', 'station_code', 'distance_km', 'arrival_time', 'departure_time'], unique));
console.log(`${stations.size} stations, ${unique.length} stops (${stops.length - unique.length} duplicates dropped)`);
for (const code of Object.keys(NAMES)) if (!stations.has(code)) console.log('named but not in the data:', code);
