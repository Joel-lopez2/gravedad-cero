// Configuración pública del juego.
// SUPABASE: la base de datos donde se guarda el progreso de cada piloto. La "anon key" de Supabase es pública por
// diseño (va en todas las webs que usan Supabase): la tabla está cerrada y solo se puede usar con las funciones de
// supabase/esquema.sql, que piden el código secreto del piloto. Si se deja vacío, el progreso se guarda solo en el navegador.
export const SUPABASE = {
  url: 'https://pqhaavcuzoltrvnmerul.supabase.co',
  anonKey: 'sb_publishable_sk6jGM7CL591qLTDrkoS4w_QqSw0_Ls',   // clave publicable (Settings > API Keys)
};
