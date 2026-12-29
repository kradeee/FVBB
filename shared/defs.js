// Costanti e bilanciamento: usate sia dal server sia dal client.
export const TICK = 1 / 60;          // passo della simulazione dei giocatori
export const NET_HZ = 20;            // snapshot al secondo
export const INTERP_MS = 110;        // ritardo di interpolazione delle altre entita'
export const MAX_PLAYERS = 6;
export const TEAM_SIZE = 3;

export const BTN = {
  F: 1, B: 2, L: 4, R: 8, JUMP: 16, CROUCH: 32, SPRINT: 64, FIRE: 128,
  ADS: 256, RELOAD: 512, GREN: 1024, USE: 2048, PLATE: 4096,
};

export const FLAG = { CROUCH: 1, DOWN: 2, RELOAD: 4, SPRINT: 8, ADS: 16, GROUND: 32, PLATE: 64 };

// hip/ads: dispersione in radianti. f0/f1: inizio e fine calo danno (metri), fmin: danno minimo.
export const WEAPONS = [
  { name: 'Grecale', cls: 'Pistola', dmg: 40, rpm: 380, auto: false, mag: 15, reload: 1.3, hip: .016, ads: .004, pellets: 1, f0: 16, f1: 45, fmin: .5, head: 1.7, kick: .012, bloom: .006, fov: .82, move: 1.05 },
  { name: 'Libeccio', cls: 'Carabina compatta', dmg: 31, rpm: 850, auto: true, mag: 32, reload: 1.7, hip: .018, ads: .0055, pellets: 1, f0: 14, f1: 40, fmin: .5, head: 1.5, kick: .0045, bloom: .0014, fov: .8, move: 1.02 },
  { name: 'Maestrale', cls: "Fucile d'assalto", dmg: 42, rpm: 660, auto: true, mag: 30, reload: 2.1, hip: .022, ads: .0025, pellets: 1, f0: 38, f1: 90, fmin: .65, head: 1.6, kick: .0065, bloom: .0015, fov: .68, move: .97 },
  { name: 'Bora', cls: 'Fucile a pompa', dmg: 20, rpm: 78, auto: false, mag: 6, reload: 2.5, hip: .055, ads: .042, pellets: 9, f0: 7, f1: 22, fmin: .2, head: 1.25, kick: .04, bloom: 0, fov: .85, move: .98 },
  { name: 'Tramontana', cls: 'Fucile di precisione', dmg: 160, rpm: 48, auto: false, mag: 5, reload: 2.9, hip: .085, ads: .0004, pellets: 1, f0: 120, f1: 220, fmin: .85, head: 2, kick: .05, bloom: 0, fov: .24, move: .92 },
  { name: 'Scirocco', cls: 'Mitragliatrice', dmg: 44, rpm: 560, auto: true, mag: 75, reload: 4.2, hip: .032, ads: .0045, pellets: 1, f0: 40, f1: 100, fmin: .7, head: 1.5, kick: .006, bloom: .0016, fov: .72, move: .87 },
];
export const TIERS = [
  { name: 'Comune', mul: 1, col: '#c9c4b8' },
  { name: 'Raro', mul: 1.12, col: '#4fb3bf' },
  { name: 'Epico', mul: 1.25, col: '#f2b632' },
];
export const LOADOUTS = [1, 2, 3, 4, 5]; // armi primarie selezionabili nella lobby

// Oggetti di valore del raid: [nome, valore in $]
export const VALS = [
  ['Sigarette', 300], ['Rame', 450], ['Medicinali', 600], ['Orologio', 1000],
  ['Hard disk', 1400], ['Fiala sigillata', 2200], ['Lingotto', 3600], ['Dossier segreto', 6500],
];
export const BOX_TYPES = {
  scorte: { name: 'Cassa di scorte', time: .7 },
  armi: { name: 'Cassa di armi', time: 1 },
  medico: { name: 'Armadietto medico', time: .7 },
  forte: { name: 'Cassaforte', time: 4.5 },
  drop: { name: 'Lancio di rifornimenti', time: 2.5 },
};
export const SHOP = [
  { k: 'plate', name: '2 piastre', cost: 1500 },
  { k: 'ammo', name: 'Munizioni', cost: 800 },
  { k: 'gren', name: '2 granate', cost: 1000 },
  { k: 'pack', name: 'Zaino grande (12 posti)', cost: 2500 },
  { k: 'wpn', name: 'Maestrale raro', cost: 4500 },
  { k: 'back', name: 'Richiama compagno eliminato', cost: 6000 },
];
export const MAX_PLATES = 5, MAX_ARMOR = 150, MAX_GREN = 4;
export const EXTRACT = { inbound: 25, landed: 12, cooldown: 35, radius: 7, call: 1.5 };
export const REVIVE_TIME = 3, BLEED_TIME = 40;

export const OPTS = {
  mode: ['tdm', 'ffa', 'dmz'],
  map: ['nave', 'citta', 'porto', 'molo'],
  limit: [15, 30, 50],
  mins: [5, 8, 12, 15],
  diff: [0, 1, 2],
};

export function rand(seed) { // mulberry32
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
