// ---------- cuentas de piloto: progreso guardado en el servidor ----------
// Cada jugador tiene un código secreto (GC-XXXX-XXXX-XXXX-XXXX) que se crea solo la primera vez que juega.
// Con ese código recupera su progreso en otro ordenador. En la base de datos solo se guarda la huella (sha256)
// del código, nunca el código en sí.
// Dónde se guarda: si existe la variable DATABASE_URL (Supabase u otro Postgres), en la tabla "pilotos";
// si no, en server/data/pilotos.json (para jugar en tu PC sin base de datos).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const DATA_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data', 'pilotos.json');
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // sin 0/O ni 1/I para que no se confundan al copiarlo
const cache = new Map();   // pilotos cargados: huella -> datos
let pool = null, fileData = null, fileTimer = null;

export const newProfile = () => ({ xp: 0, lastDay: null, stats: { matches: 0, wins: 0, kills: 0, deaths: 0, assists: 0, best: 0, heads: 0, minutes: 0 } });
const fix = d => { const b = newProfile(); return { ...b, ...d, stats: { ...b.stats, ...((d && d.stats) || {}) } }; };

export async function initPilots() {
  if (process.env.DATABASE_URL) {
    const { default: pg } = await import('pg');
    pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 4 });
    await pool.query('create table if not exists pilotos (id text primary key, data jsonb not null, creado timestamptz default now(), actualizado timestamptz default now())');
    return 'base de datos';
  }
  try { fileData = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch { fileData = {}; }
  return 'archivo local (sin DATABASE_URL)';
}

// código legible -> huella que se guarda
export const normCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^GC/, '');
const hashOf = code => crypto.createHash('sha256').update('gravedad-cero:' + normCode(code)).digest('hex');
function makeCode() {
  const b = crypto.randomBytes(16);
  const s = Array.from(b, x => ALPHABET[x & 31]).join('');   // 16 caracteres de 32 posibles = 80 bits
  return `GC-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}`;
}

async function readPilot(id) {
  if (cache.has(id)) return cache.get(id);
  let d = null;
  if (pool) { const r = await pool.query('select data from pilotos where id = $1', [id]); d = r.rows[0] ? r.rows[0].data : null; }
  else d = fileData[id] || null;
  if (!d) return null;
  d = fix(d); cache.set(id, d);
  return d;
}
export async function savePilot(id, d) {
  cache.set(id, d);
  if (pool) {
    await pool.query('insert into pilotos (id, data) values ($1, $2) on conflict (id) do update set data = $2, actualizado = now()', [id, d]);
  } else {
    fileData[id] = d;
    clearTimeout(fileTimer);   // se escribe el archivo como mucho una vez por segundo
    fileTimer = setTimeout(() => {
      fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
      fs.writeFileSync(DATA_FILE + '.tmp', JSON.stringify(fileData));
      fs.renameSync(DATA_FILE + '.tmp', DATA_FILE);
    }, 1000);
  }
}

// ---------- límites por IP: crear cuentas y probar códigos ----------
const hits = new Map();
function limited(key, max, perMs) {
  const t = Date.now(), arr = (hits.get(key) || []).filter(x => t - x < perMs);
  arr.push(t); hits.set(key, arr);
  return arr.length > max;
}
setInterval(() => { const t = Date.now(); for (const [k, a] of hits) if (!a.some(x => t - x < 3600000)) hits.delete(k); }, 600000);

// pide o crea la cuenta. Devuelve { code, id, profile } o { error, status }
export async function account(code, ip) {
  if (code) {
    const id = hashOf(code), d = normCode(code).length === 16 ? await readPilot(id) : null;
    if (d) return { code: formatCode(code), id, profile: d };
    if (limited('fallo:' + ip, 30, 3600000)) return { status: 429, error: 'Demasiados intentos. Espera un rato.' };
    return { status: 404, error: 'Ese código de piloto no existe. Revisa que esté bien escrito.' };
  }
  if (limited('nueva:' + ip, 20, 3600000)) return { status: 429, error: 'Se han creado demasiadas cuentas desde esta conexión. Espera un rato.' };
  let c, id;
  do { c = makeCode(); id = hashOf(c); } while (await readPilot(id));
  const d = newProfile();
  await savePilot(id, d);
  return { code: c, id, profile: d };
}
const formatCode = c => { const s = normCode(c); return `GC-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}`; };

// piloto ya validado (para la conexión del juego): por su código, sin crear nada
export async function pilotByCode(code) {
  if (normCode(code).length !== 16) return null;
  const id = hashOf(code), d = await readPilot(id);
  return d ? { id, profile: d } : null;
}
