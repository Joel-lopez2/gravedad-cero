// Configuración pública del juego.
// SUPABASE: la base de datos donde se guarda el progreso de cada piloto. La "anon key" de Supabase es pública por
// diseño (va en todas las webs que usan Supabase): la tabla está cerrada y solo se puede usar con las funciones de
// supabase/esquema.sql, que piden el código secreto del piloto. Si se deja vacío, el progreso se guarda solo en el navegador.
export const SUPABASE = {
  url: '',        // p. ej. 'https://abcdefghijkl.supabase.co'
  anonKey: '',    // Project Settings > API > Project API keys > anon public
};
