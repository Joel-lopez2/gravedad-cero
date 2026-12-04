// Configuración pública del juego.
// SUPABASE: la base de datos donde se guarda el progreso de cada piloto. La "anon key" de Supabase es pública por
// diseño (va en todas las webs que usan Supabase): la tabla está cerrada y solo se puede usar con las funciones de
// supabase/esquema.sql, que piden el código secreto del piloto. Si se deja vacío, el progreso se guarda solo en el navegador.
export const SUPABASE = {
  url: 'https://pqhaavcuzoltrvnmerul.supabase.co',
  anonKey: 'sb_publishable_sk6jGM7CL591qLTDrkoS4w_QqSw0_Ls',   // clave publicable (Settings > API Keys)
};

// Servidores para conectar a los jugadores entre sí (WebRTC). Los STUN ayudan a que dos navegadores se encuentren;
// los TURN reenvían la partida cuando la conexión directa no pasa (redes de colegio, empresa o datos móviles).
// Sin TURN, jugadores en redes distintas pueden ver «La sala no responde».
export const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  // TURN de Metered (plan gratis de 500 MB al mes; si se acaba, el TURN deja de funcionar hasta el mes siguiente, sin cobros).
  // Estas credenciales quedan visibles en la web: es lo normal con TURN sin servidor propio; si alguien abusa, se cambian en Metered.
  { urls: 'stun:stun.relay.metered.ca:80' },
  { urls: ['turn:global.relay.metered.ca:80', 'turn:global.relay.metered.ca:80?transport=tcp', 'turn:global.relay.metered.ca:443', 'turns:global.relay.metered.ca:443?transport=tcp'],
    username: '3e246fb3f1df8174ad710e12', credential: 'IykKrknGoARsT5Sj' },
];
