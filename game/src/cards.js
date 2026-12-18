'use strict';
/* ============================================================================
   Emberfall Duels — card pool & card-face art.
   Every card, name and illustration here is original to this game. Card art
   is generated as inline SVG: a family sky (ember / frost / thorn / storm /
   void), layered ridges, a sun or moon, and a creature silhouette drawn
   from a small set of hand-plotted paths. No images, no network.
   ============================================================================ */

const FAMILIES = {
  ember: { label: 'Ember', sky: ['#3a0d05', '#8a2408', '#e85d17'], glow: '#ffb02e', ridge: '#2a0a04', frame: '#b3541e' },
  frost: { label: 'Frost', sky: ['#06182e', '#14507a', '#7fd4e8'], glow: '#dff6ff', ridge: '#04101e', frame: '#2e7ea6' },
  thorn: { label: 'Thorn', sky: ['#0a2410', '#1e5c2e', '#8fce62'], glow: '#eaffb0', ridge: '#061708', frame: '#3f8f3a' },
  storm: { label: 'Storm', sky: ['#141033', '#3a2a7a', '#9a7bff'], glow: '#ffe45e', ridge: '#0b0820', frame: '#6a4fd0' },
  void:  { label: 'Void',  sky: ['#12061e', '#3c1454', '#b04fd8'], glow: '#ff8ae2', ridge: '#0a0314', frame: '#8a3fae' },
};

/* Silhouette paths, plotted in a 200x140 viewBox, ground line near y=128. */
const SILHOUETTES = {
  dragon: 'M28 118 C44 96 58 92 74 96 L62 66 C76 74 86 74 96 68 L104 38 C110 52 118 58 128 60 L156 34 C150 56 152 70 160 80 L186 78 L164 94 C168 106 176 114 188 120 L150 122 C138 112 122 108 108 112 L112 126 L96 126 L92 112 C74 114 56 118 44 126 L36 126 Z',
  wolf:   'M24 122 L36 96 L30 78 L52 84 L66 62 L78 78 L104 74 L128 56 L142 44 L150 58 L172 62 L158 74 L146 72 L150 96 L158 122 L142 122 L134 98 L96 100 L84 122 L68 122 L70 100 L48 104 L40 122 Z',
  golem:  'M62 126 L58 84 L44 66 L58 44 L84 34 L116 34 L142 44 L156 66 L142 84 L138 126 L116 126 L112 96 L88 96 L84 126 Z M74 52 L84 44 L92 54 L82 62 Z M108 54 L116 44 L126 52 L118 62 Z',
  sprite: 'M100 30 C112 30 120 40 120 52 C120 62 114 68 108 72 L126 58 L148 62 L124 80 L132 104 L112 88 L104 122 L96 122 L88 88 L68 104 L76 80 L52 62 L74 58 L92 72 C86 68 80 62 80 52 C80 40 88 30 100 30 Z',
  knight: 'M84 126 L88 92 L74 84 L70 52 L84 34 L100 26 L116 34 L130 52 L126 84 L112 92 L116 126 L102 126 L100 102 L98 126 Z M126 60 L158 22 L166 28 L140 72 Z M58 58 L76 52 L78 92 L60 100 Z',
  serpent:'M20 122 C50 100 40 78 70 72 C100 66 96 44 124 40 L118 24 L140 34 L162 22 L156 44 C176 52 182 70 172 84 L150 74 C140 88 112 92 92 96 C66 100 56 114 44 124 Z',
  phoenix:'M100 22 C108 40 122 48 140 46 L168 26 L160 56 L188 52 L162 74 L182 88 L148 88 C140 106 122 118 100 118 C78 118 60 106 52 88 L18 88 L38 74 L12 52 L40 56 L32 26 L60 46 C78 48 92 40 100 22 Z',
  treant: 'M92 126 L94 92 L66 74 L50 44 L66 50 L74 24 L88 44 L100 14 L112 44 L126 24 L134 50 L150 44 L134 74 L106 92 L108 126 Z M40 62 L62 78 L54 90 L34 76 Z M160 62 L138 78 L146 90 L166 76 Z',
  orb:    'M100 26 a40 40 0 1 1 -0.01 0 Z M52 96 L30 122 L58 114 Z M148 96 L170 122 L142 114 Z M100 112 L88 130 L112 130 Z',
  blade:  'M96 124 L104 124 L108 70 L150 18 L158 24 L118 78 L122 92 L108 92 L106 108 L118 112 L116 124 L84 124 L82 112 L94 108 L92 92 L78 92 L82 78 Z',
  stag:   'M34 122 L44 94 L38 74 L62 82 L86 70 L104 44 L96 18 L112 36 L124 12 L128 38 L146 20 L140 48 L164 58 L146 70 L128 66 L132 94 L140 122 L124 122 L116 96 L76 98 L64 122 L50 122 L52 98 L44 100 Z',
  crab:   'M52 108 C52 82 72 66 100 66 C128 66 148 82 148 108 L132 108 C132 94 118 84 100 84 C82 84 68 94 68 108 Z M44 78 L18 52 L34 44 L52 62 Z M156 78 L182 52 L166 44 L148 62 Z M60 112 L36 126 L52 126 L70 116 Z M140 112 L164 126 L148 126 L130 116 Z',
  moth:   'M96 58 C70 30 34 22 16 40 C30 62 62 72 92 70 Z M104 58 C130 30 166 22 184 40 C170 62 138 72 108 70 Z M92 78 C66 76 40 88 34 108 C56 112 82 100 94 88 Z M108 78 C134 76 160 88 166 108 C144 112 118 100 106 88 Z M100 44 C106 44 110 54 108 76 L104 124 L96 124 L92 76 C90 54 94 44 100 44 Z',
  banner: 'M92 126 L92 18 L108 18 L108 126 Z M108 22 L168 36 L108 56 Z M92 66 L44 80 L92 94 Z',
};

/* Card definitions. kind: 'creature' | 'spell'. Keywords listed in `kw`.
   Spells carry an `effect` descriptor interpreted by main.js / ai.js:
   { type:'damage'|'heal'|'draw'|'buff'|'aoe', amount, target } where target
   is 'any' (creature or hero), 'creature', 'ally', 'hero', 'none'.        */
const CARD_POOL = [
  // ---- Ember -------------------------------------------------------------
  { id: 'cinder-imp',    name: 'Cinder Imp',      family: 'ember', kind: 'creature', cost: 1, atk: 2, hp: 1, kw: ['Swift'], art: 'sprite',
    text: 'Swift. A spark with opinions and very short patience.' },
  { id: 'ash-hound',     name: 'Ash Hound',       family: 'ember', kind: 'creature', cost: 2, atk: 3, hp: 2, kw: [], art: 'wolf',
    text: 'It hunts by the smell of yesterday\'s fires.' },
  { id: 'magma-brute',   name: 'Magma Brute',     family: 'ember', kind: 'creature', cost: 4, atk: 4, hp: 5, kw: ['Rage'], art: 'golem',
    text: 'Rage. Hitting it is a career decision.' },
  { id: 'pyre-phoenix',  name: 'Pyre Phoenix',    family: 'ember', kind: 'creature', cost: 6, atk: 6, hp: 5, kw: ['Swift', 'Splash'], art: 'phoenix',
    text: 'Swift, Splash. It arrives already celebrating.' },
  { id: 'ember-dragon',  name: 'Emberfall Dragon', family: 'ember', kind: 'creature', cost: 8, atk: 8, hp: 8, kw: ['Splash'], art: 'dragon',
    text: 'Splash. The sky over Emberfall has a landlord.' },
  { id: 'searing-bolt',  name: 'Searing Bolt',    family: 'ember', kind: 'spell', cost: 2, art: 'blade',
    effect: { type: 'damage', amount: 3, target: 'any' }, text: 'Deal 3 damage to any creature or hero.' },
  { id: 'wildfire',      name: 'Wildfire',        family: 'ember', kind: 'spell', cost: 5, art: 'phoenix',
    effect: { type: 'aoe', amount: 2, target: 'none' }, text: 'Deal 2 damage to all enemy creatures.' },

  // ---- Frost -------------------------------------------------------------
  { id: 'frost-sprite',  name: 'Frost Sprite',    family: 'frost', kind: 'creature', cost: 1, atk: 1, hp: 2, kw: ['Shield'], art: 'sprite',
    text: 'Shield. Small, cold, and weirdly unkillable.' },
  { id: 'glacier-warden', name: 'Glacier Warden', family: 'frost', kind: 'creature', cost: 3, atk: 2, hp: 6, kw: ['Guard'], art: 'golem',
    text: 'Guard. The pass is closed. It is the pass.' },
  { id: 'rime-knight',   name: 'Rime Knight',     family: 'frost', kind: 'creature', cost: 4, atk: 4, hp: 4, kw: ['Shield'], art: 'knight',
    text: 'Shield. Her oath froze solid; so did her enemies.' },
  { id: 'deep-leviathan', name: 'Deep Leviathan', family: 'frost', kind: 'creature', cost: 7, atk: 7, hp: 9, kw: ['Guard'], art: 'serpent',
    text: 'Guard. Older than the sea it sleeps under.' },
  { id: 'mending-frost', name: 'Mending Frost',   family: 'frost', kind: 'spell', cost: 2, art: 'orb',
    effect: { type: 'heal', amount: 5, target: 'hero' }, text: 'Restore 5 life to your hero.' },
  { id: 'shatter-ice',   name: 'Shatter Ice',     family: 'frost', kind: 'spell', cost: 3, art: 'blade',
    effect: { type: 'damage', amount: 4, target: 'creature' }, text: 'Deal 4 damage to a creature.' },

  // ---- Thorn -------------------------------------------------------------
  { id: 'thorn-pup',     name: 'Thorn Pup',       family: 'thorn', kind: 'creature', cost: 1, atk: 1, hp: 1, kw: ['Drain'], art: 'wolf',
    text: 'Drain. Adorable. Technically a medical device.' },
  { id: 'briar-stag',    name: 'Briar Stag',      family: 'thorn', kind: 'creature', cost: 3, atk: 3, hp: 4, kw: ['Drain'], art: 'stag',
    text: 'Drain. The forest collects its debts in person.' },
  { id: 'old-treant',    name: 'Old Man Treant',  family: 'thorn', kind: 'creature', cost: 5, atk: 4, hp: 8, kw: ['Guard', 'Drain'], art: 'treant',
    text: 'Guard, Drain. He has seen your whole plan before.' },
  { id: 'venom-moth',    name: 'Venom Moth',      family: 'thorn', kind: 'creature', cost: 3, atk: 3, hp: 2, kw: ['Swift'], art: 'moth',
    text: 'Swift. Drawn to light, and to poor decisions.' },
  { id: 'verdant-surge', name: 'Verdant Surge',   family: 'thorn', kind: 'spell', cost: 2, art: 'treant',
    effect: { type: 'buff', amount: 2, target: 'ally' }, text: 'Give a friendly creature +2/+2.' },
  { id: 'seed-vault',    name: 'Seed Vault',      family: 'thorn', kind: 'spell', cost: 3, art: 'orb',
    effect: { type: 'draw', amount: 2, target: 'none' }, text: 'Draw 2 cards.' },

  // ---- Storm -------------------------------------------------------------
  { id: 'gale-runner',   name: 'Gale Runner',     family: 'storm', kind: 'creature', cost: 2, atk: 2, hp: 2, kw: ['Swift'], art: 'stag',
    text: 'Swift. Outruns weather reports.' },
  { id: 'storm-herald',  name: 'Storm Herald',    family: 'storm', kind: 'creature', cost: 4, atk: 5, hp: 3, kw: ['Splash'], art: 'knight',
    text: 'Splash. Announces thunder, personally.' },
  { id: 'tempest-crab',  name: 'Tempest Crab',    family: 'storm', kind: 'creature', cost: 5, atk: 4, hp: 7, kw: ['Shield'], art: 'crab',
    text: 'Shield. Sideways is a valid direction of war.' },
  { id: 'sky-serpent',   name: 'Sky Serpent',     family: 'storm', kind: 'creature', cost: 6, atk: 6, hp: 6, kw: ['Swift'], art: 'serpent',
    text: 'Swift. The clouds file complaints weekly.' },
  { id: 'chain-lightning', name: 'Chain Lightning', family: 'storm', kind: 'spell', cost: 4, art: 'blade',
    effect: { type: 'aoe', amount: 3, target: 'none' }, text: 'Deal 3 damage to all enemy creatures.' },
  { id: 'second-wind',   name: 'Second Wind',     family: 'storm', kind: 'spell', cost: 1, art: 'banner',
    effect: { type: 'draw', amount: 1, target: 'none' }, text: 'Draw a card. Breathe. Continue.' },

  // ---- Void --------------------------------------------------------------
  { id: 'void-acolyte',  name: 'Void Acolyte',    family: 'void', kind: 'creature', cost: 2, atk: 2, hp: 3, kw: ['Drain'], art: 'knight',
    text: 'Drain. The void gives back, with interest.' },
  { id: 'gloom-moth',    name: 'Gloom Moth',      family: 'void', kind: 'creature', cost: 4, atk: 4, hp: 4, kw: ['Rage'], art: 'moth',
    text: 'Rage. It eats light and grudges equally.' },
  { id: 'eclipse-herald', name: 'Eclipse Herald', family: 'void', kind: 'creature', cost: 7, atk: 8, hp: 6, kw: ['Drain', 'Splash'], art: 'dragon',
    text: 'Drain, Splash. When it lands, noon resigns.' },
  { id: 'soul-siphon',   name: 'Soul Siphon',     family: 'void', kind: 'spell', cost: 3, art: 'orb',
    effect: { type: 'damage', amount: 3, target: 'any', drain: true }, text: 'Deal 3 damage to any target. Heal your hero for 3.' },
  { id: 'war-banner',    name: 'War Banner',      family: 'void', kind: 'spell', cost: 2, art: 'banner',
    effect: { type: 'buff', amount: 2, target: 'ally' }, text: 'Give a friendly creature +2/+2.' },
];

const CARD_BY_ID = Object.fromEntries(CARD_POOL.map(c => [c.id, c]));

/* Deck recipe: 30 cards, weighted so early turns always have plays. */
const DECK_RECIPE = [
  'cinder-imp', 'cinder-imp', 'frost-sprite', 'thorn-pup', 'second-wind',
  'ash-hound', 'ash-hound', 'gale-runner', 'void-acolyte', 'searing-bolt',
  'mending-frost', 'verdant-surge', 'glacier-warden', 'briar-stag',
  'venom-moth', 'shatter-ice', 'seed-vault', 'soul-siphon',
  'magma-brute', 'rime-knight', 'storm-herald', 'gloom-moth',
  'old-treant', 'tempest-crab', 'wildfire', 'chain-lightning',
  'pyre-phoenix', 'sky-serpent', 'deep-leviathan', 'ember-dragon',
];

let artUid = 0;
/** Build the SVG artwork for a card face. Deterministic per card id. */
function cardArtSVG(card) {
  const fam = FAMILIES[card.family];
  const uid = 'a' + (++artUid);
  let hash = 0;
  for (const ch of card.id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const sunX = 34 + (hash % 120);
  const sunY = 30 + (hash % 26);
  const sunR = 13 + (hash % 9);
  const stars = [];
  for (let i = 0; i < 14; i++) {
    const sx = (hash >> (i % 16)) % 196 + 2;
    const sy = ((hash >> ((i * 3) % 18)) % 70) + 4;
    stars.push(`<circle cx="${sx}" cy="${sy}" r="${(i % 3) * 0.6 + 0.7}" fill="#ffffff" opacity="${0.35 + (i % 4) * 0.15}"/>`);
  }
  const silhouette = SILHOUETTES[card.art] || SILHOUETTES.orb;
  return `<svg viewBox="0 0 200 140" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="${uid}s" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${fam.sky[0]}"/>
        <stop offset=".58" stop-color="${fam.sky[1]}"/>
        <stop offset="1" stop-color="${fam.sky[2]}"/>
      </linearGradient>
      <radialGradient id="${uid}g" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="${fam.glow}" stop-opacity=".95"/>
        <stop offset="1" stop-color="${fam.glow}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="200" height="140" fill="url(#${uid}s)"/>
    ${stars.join('')}
    <circle cx="${sunX}" cy="${sunY}" r="${sunR * 2.6}" fill="url(#${uid}g)"/>
    <circle cx="${sunX}" cy="${sunY}" r="${sunR}" fill="${fam.glow}"/>
    <path d="M0 104 L34 76 L64 98 L96 70 L128 96 L160 74 L200 100 L200 140 L0 140 Z" fill="${fam.ridge}" opacity=".55"/>
    <path d="M0 122 L44 98 L88 118 L132 96 L172 116 L200 104 L200 140 L0 140 Z" fill="${fam.ridge}" opacity=".85"/>
    <path d="${silhouette}" fill="#0b0605" opacity=".92"/>
    <path d="${silhouette}" fill="none" stroke="${fam.glow}" stroke-width="1.1" opacity=".5"/>
  </svg>`;
}

/** Keyword chip labels with one-line reminders for tooltips. */
const KEYWORD_HELP = {
  Guard: 'Guard — enemy attacks aimed at your hero hit this instead',
  Swift: 'Swift — can attack the turn it is played',
  Drain: 'Drain — damage dealt heals your hero',
  Splash: 'Splash — also deals 1 to adjacent-lane creatures',
  Shield: 'Shield — ignores the first damage it would take',
  Rage: 'Rage — +2 Attack after surviving damage',
};
