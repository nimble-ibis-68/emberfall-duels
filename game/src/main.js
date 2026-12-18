'use strict';
/* ============================================================================
   Emberfall Duels — game controller.
   A three-lane card battler against the Ashen Warlord. Vanilla DOM: the
   whole table re-renders from one state object, combat resolves as a short
   async sequence (lunge -> impact -> floaters -> deaths) so every point of
   damage is readable, and the AI acts one visible move at a time.
   Deterministic screenshot scenes live behind ?shot=title|play|clash|win
   with ?seed=N — they set up real game states, never fake overlays.
   ============================================================================ */

const $ = sel => document.querySelector(sel);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = parseInt(params.get('seed') || '1', 10) || 1;

/* Seeded RNG (mulberry32) so shuffles and AI tie-breaks are reproducible. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rng = mulberry32(SEED * 2654435761 % 4294967296);

const DIFFICULTY = {
  casual:  { label: 'Casual',  oppLife: 18 },
  duelist: { label: 'Duelist', oppLife: 24 },
  warlord: { label: 'Warlord', oppLife: 30 },
};
const LANE_NAMES = ['West Lane', 'Ember Lane', 'East Lane'];
const HAND_LIMIT = 8;

let uidCounter = 1;
let state = null;
let selectedDifficulty = 'duelist';
let selection = null;      // { handIndex } while choosing a lane/target
let kbLane = 1;            // keyboard lane cursor
let paused = false;

function freshSide(life) {
  return {
    life, maxLife: life,
    energy: 0, maxEnergy: 0,
    deck: [], hand: [], discard: [],
    lanes: [null, null, null],
    fatigue: 0,
  };
}

function buildDeck() {
  const deck = DECK_RECIPE.map(id => CARD_BY_ID[id]);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function makeCreature(card) {
  return {
    uid: uidCounter++,
    card,
    atk: card.atk,
    hp: card.hp,
    maxHp: card.hp,
    shield: card.kw.includes('Shield'),
    exhausted: !card.kw.includes('Swift'),
    justPlayed: true,
    raged: false,
  };
}

function newGame(difficulty) {
  rng = mulberry32((SEED * 2654435761 + Date.now() % 100000) % 4294967296);
  if (SHOT) rng = mulberry32(SEED * 2654435761 % 4294967296);
  state = {
    difficulty,
    round: 0,
    turn: 'player',
    busy: false,
    over: false,
    sides: {
      player: freshSide(24),
      opp: freshSide(DIFFICULTY[difficulty].oppLife),
    },
    stats: { damageDealt: 0, cardsPlayed: 0, creaturesSlain: 0 },
    log: [],
  };
  state.sides.player.deck = buildDeck();
  state.sides.opp.deck = buildDeck();
  for (let i = 0; i < 5; i++) { drawCard('player', true); drawCard('opp', true); }
  selection = null;
  paused = false;
  $('#pause-overlay').classList.add('hidden');
  $('#end-overlay').classList.add('hidden');
  showScreen('table');
  logEvent('The duel begins. First to fall loses the embers.');
  startPlayerTurn(true);
}

function other(side) { return side === 'player' ? 'opp' : 'player'; }
function sideName(side) { return side === 'player' ? 'You' : 'The Warlord'; }

function drawCard(side, silent = false) {
  const s = state.sides[side];
  if (!s.deck.length) {
    s.fatigue += 1;
    s.life -= s.fatigue;
    logEvent(`${sideName(side)} ${side === 'player' ? 'are' : 'is'} out of cards — fatigue for ${s.fatigue}!`);
    if (!silent) { Sound.hit(true); pulseLife(side); }
    checkGameOver();
    return null;
  }
  const card = s.deck.pop();
  if (s.hand.length >= HAND_LIMIT) {
    s.discard.push(card);
    logEvent(`${sideName(side)} burned ${card.name} (hand full).`);
    return null;
  }
  s.hand.push(card);
  if (!silent && side === 'player') Sound.draw();
  return card;
}

function logEvent(text) {
  state.log.push(text);
  if (state.log.length > 5) state.log.shift();
  renderLog();
}

function renderLog() {
  const el = $('#combat-log');
  if (!el || !state) return;
  el.innerHTML = state.log.slice(-3).map(t => `<div>${t}</div>`).join('');
}

let bannerTimer = null;
function showBanner(text, holdMs = 1500) {
  const el = $('#event-banner');
  el.textContent = text;
  el.classList.remove('hidden');
  el.style.animation = 'none';
  void el.offsetWidth; // restart the sweep
  el.style.animation = '';
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.add('hidden'), holdMs);
}

function showScreen(which) {
  $('#title-screen').classList.toggle('hidden', which !== 'title');
  $('#table-screen').classList.toggle('hidden', which !== 'table');
}

/* ============================== rendering ============================== */

function cardElement(card, opts = {}) {
  const el = document.createElement('div');
  el.className = `card fam-${card.family}` + (opts.extraClass ? ' ' + opts.extraClass : '');
  const isCreature = card.kind === 'creature';
  const atk = opts.atk !== undefined ? opts.atk : card.atk;
  const hp = opts.hp !== undefined ? opts.hp : card.hp;
  const kwChips = isCreature && card.kw.length
    ? `<div class="kw-chips">${card.kw.map(k => `<span class="kw-chip" title="${KEYWORD_HELP[k]}">${k}</span>`).join('')}</div>`
    : '';
  el.innerHTML = `
    <div class="frame">
      <div class="card-name">${card.name}</div>
      <div class="card-art">${cardArtSVG(card)}</div>
      <div class="card-type"><span>${FAMILIES[card.family].label} ${isCreature ? 'Creature' : 'Spell'}</span><span class="rarity-dot"></span></div>
      <div class="card-text">${kwChips}${card.text}</div>
    </div>
    <div class="cost-gem">${card.cost}</div>
    ${isCreature ? `<div class="card-stats">
      <div class="stat-badge stat-atk${atk > card.atk ? ' buffed' : ''}">${atk}</div>
      <div class="stat-badge stat-hp${hp < (opts.maxHp ?? card.hp) ? ' hurt' : hp > card.hp ? ' buffed' : ''}">${hp}</div>
    </div>` : ''}
    ${opts.shield ? '<div class="shield-ring"></div>' : ''}
    ${opts.sleeping ? '<div class="sleeping-tag">💤 Next turn</div>' : ''}
    ${opts.keyHint ? `<div class="hand-key">${opts.keyHint}</div>` : ''}`;
  el.title = isCreature
    ? `${card.name} — ${card.cost} energy, ${atk}/${hp}${card.kw.length ? ', ' + card.kw.join(', ') : ''}`
    : `${card.name} — ${card.cost} energy. ${card.text}`;
  return el;
}

function energyHTML(side) {
  const s = state.sides[side];
  let crystals = '';
  for (let i = 0; i < s.maxEnergy; i++) {
    crystals += `<span class="energy-crystal${i < s.energy ? '' : ' spent'}"></span>`;
  }
  return crystals + `<span class="energy-label">${s.energy}/${s.maxEnergy}</span>`;
}

function laneCardElement(side, lane) {
  const c = state.sides[side].lanes[lane];
  if (!c) return null;
  const mine = side === 'player';
  const ready = mine && state.turn === 'player' && !state.busy && !state.over && !c.exhausted;
  const el = cardElement(c.card, {
    atk: c.atk, hp: c.hp, maxHp: c.maxHp,
    shield: c.shield,
    sleeping: c.exhausted && c.justPlayed && state.turn === side,
    extraClass: (ready ? 'ready ' : '') + (c.exhausted && !c.justPlayed ? 'exhausted' : ''),
  });
  el.dataset.side = side;
  el.dataset.lane = lane;
  el.dataset.uid = c.uid;
  if (ready) el.addEventListener('click', () => playerAttack(lane));
  if (selection && isValidSpellTarget(side, lane)) {
    el.classList.add('targetable');
    el.addEventListener('click', () => castSelectedSpell({ side, lane }));
  }
  return el;
}

function render() {
  if (!state) return;
  const P = state.sides.player, O = state.sides.opp;

  $('#opp-life').textContent = Math.max(0, O.life);
  $('#player-life').textContent = Math.max(0, P.life);
  $('#opp-energy').innerHTML = energyHTML('opp');
  $('#player-energy').innerHTML = energyHTML('player');
  $('#opp-deck-count').textContent = O.deck.length;
  $('#opp-discard-count').textContent = O.discard.length;
  $('#player-deck-count').textContent = P.deck.length;
  $('#player-discard-count').textContent = P.discard.length;
  $('#round-indicator').textContent = `Round ${Math.max(1, state.round)} · ${DIFFICULTY[state.difficulty].label}`;

  // Opponent face-down hand, fanned.
  const oppHand = $('#opp-hand');
  oppHand.innerHTML = '';
  O.hand.forEach((_, i) => {
    const back = document.createElement('div');
    back.className = 'card-back';
    const mid = (O.hand.length - 1) / 2;
    back.style.transform = `rotate(${(i - mid) * 7}deg) translateY(${Math.abs(i - mid) * 5}px)`;
    oppHand.appendChild(back);
  });

  // Lanes: opponent row, divider, player row.
  const lanesEl = $('#lanes');
  lanesEl.innerHTML = '';
  const mkRow = side => {
    const row = document.createElement('div');
    row.className = 'lane-row';
    for (let lane = 0; lane < 3; lane++) {
      const slot = document.createElement('div');
      const occupied = !!state.sides[side].lanes[lane];
      slot.className = 'lane-slot' + (occupied ? '' : ' empty');
      slot.dataset.laneName = LANE_NAMES[lane];
      slot.dataset.side = side;
      slot.dataset.lane = lane;
      const cardEl = laneCardElement(side, lane);
      if (cardEl) slot.appendChild(cardEl);
      if (side === 'player' && selection && selectedCard()?.kind === 'creature' && !occupied) {
        slot.classList.add('drop-ok');
        if (lane === kbLane) slot.classList.add('kb-focus');
        slot.addEventListener('click', () => playSelectedCreature(lane));
      }
      row.appendChild(slot);
    }
    return row;
  };
  lanesEl.appendChild(mkRow('opp'));
  const divider = document.createElement('div');
  divider.className = 'lane-divider';
  divider.innerHTML = '<i>⚔</i><i>⚔</i><i>⚔</i>';
  lanesEl.appendChild(divider);
  lanesEl.appendChild(mkRow('player'));

  // Player hand, fanned with hover lift.
  const handEl = $('#player-hand');
  handEl.innerHTML = '';
  P.hand.forEach((card, i) => {
    const mid = (P.hand.length - 1) / 2;
    const el = cardElement(card, {
      keyHint: i < 7 ? String(i + 1) : '',
      extraClass: (card.cost > P.energy ? 'unaffordable' : '') +
        (selection && selection.handIndex === i ? ' selected' : ''),
    });
    el.dataset.handIndex = i;
    const baseTransform = `rotate(${(i - mid) * 4.5}deg) translateY(${Math.abs(i - mid) * 7}px)`;
    el.style.transform = baseTransform;
    el.style.zIndex = i + 1;
    el.addEventListener('mouseenter', () => {
      el.style.transform = `rotate(0deg) translateY(-38px) scale(1.14)`;
    });
    el.addEventListener('mouseleave', () => {
      el.style.transform = selection && selection.handIndex === i
        ? 'rotate(0deg) translateY(-30px) scale(1.1)'
        : baseTransform;
    });
    if (selection && selection.handIndex === i) {
      el.style.transform = 'rotate(0deg) translateY(-30px) scale(1.1)';
    }
    el.addEventListener('click', () => selectHandCard(i));
    handEl.appendChild(el);
  });

  // Portrait targeting + end-turn state.
  const spell = selection ? selectedCard() : null;
  $('#opp-portrait').classList.toggle('targetable',
    !!spell && spell.kind === 'spell' && spell.effect.target === 'any');
  $('#player-portrait').classList.toggle('targetable',
    !!spell && spell.kind === 'spell' && (spell.effect.target === 'any' || spell.effect.target === 'hero'));
  const endBtn = $('#btn-end-turn');
  const myTurn = state.turn === 'player' && !state.busy && !state.over;
  endBtn.disabled = !myTurn;
  endBtn.classList.toggle('ready', myTurn && !P.hand.some(c => c.cost <= P.energy) &&
    !P.lanes.some(c => c && !c.exhausted));
  renderHint();
  renderLog();
}

function renderHint() {
  const hint = $('#hint-bar');
  if (!state || state.over) { hint.textContent = ''; return; }
  if (state.turn === 'opp') { hint.textContent = 'The Warlord is plotting…'; return; }
  if (selection) {
    const card = selectedCard();
    if (card.kind === 'creature') hint.textContent = `Choose a glowing lane for ${card.name} — or press Esc to cancel.`;
    else if (card.effect.target === 'none') hint.textContent = `Press Enter or click ${card.name} again to cast it.`;
    else hint.textContent = `Choose a glowing target for ${card.name} — or press Esc to cancel.`;
    return;
  }
  const ready = state.sides.player.lanes.filter(c => c && !c.exhausted).length;
  hint.textContent = ready
    ? 'Your turn — play cards, then click a glowing green creature to attack.'
    : 'Your turn — click a card to play it, then End Turn (Space).';
}

function selectedCard() {
  if (!selection || !state) return null;
  return state.sides.player.hand[selection.handIndex] || null;
}

function pulseLife(side) {
  const el = side === 'player' ? $('#player-life') : $('#opp-life');
  el.classList.remove('pulse');
  void el.offsetWidth;
  el.classList.add('pulse');
}

/* Floating combat text anchored to an element's centre. */
function floater(anchorEl, text, kind, frozen = false) {
  if (!anchorEl) return;
  const rect = anchorEl.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = `floater ${kind}` + (frozen ? ' frozen' : '');
  el.textContent = text;
  el.style.left = (rect.left + rect.width / 2) + 'px';
  el.style.top = (rect.top + rect.height / 2) + 'px';
  document.body.appendChild(el);
  if (!frozen) setTimeout(() => el.remove(), 1300);
  return el;
}

function burstParticles(anchorEl, color, count = 16) {
  if (!anchorEl) return;
  const rect = anchorEl.getBoundingClientRect();
  const layer = $('#particle-layer');
  for (let i = 0; i < count; i++) {
    const p = document.createElement('i');
    const size = 4 + rng() * 7;
    p.style.width = p.style.height = size + 'px';
    p.style.left = (rect.left + rect.width / 2) + 'px';
    p.style.top = (rect.top + rect.height / 2) + 'px';
    p.style.background = `radial-gradient(circle, #fff6e0, ${color} 60%, transparent 75%)`;
    const angle = rng() * Math.PI * 2;
    const dist = 46 + rng() * 110;
    p.style.setProperty('--dx', Math.cos(angle) * dist + 'px');
    p.style.setProperty('--dy', Math.sin(angle) * dist - 34 + 'px');
    layer.appendChild(p);
    setTimeout(() => p.remove(), 900);
  }
}

function laneCardEl(side, lane) {
  return document.querySelector(`.lane-slot[data-side="${side}"][data-lane="${lane}"] .card`);
}
function portraitEl(side) {
  return side === 'player' ? $('#player-portrait') : $('#opp-portrait');
}

/* ============================== combat core ============================== */

/** Apply damage to a creature. Returns actual damage dealt (0 if shielded). */
function damageCreature(side, lane, amount, sourceSide) {
  const c = state.sides[side].lanes[lane];
  if (!c || amount <= 0) return 0;
  const el = laneCardEl(side, lane);
  if (c.shield) {
    c.shield = false;
    Sound.shieldPop();
    floater(el, 'SHIELD!', 'shield');
    burstParticles(el, '#7fd4e8', 12);
    return 0;
  }
  const dealt = Math.min(amount, c.hp);
  c.hp -= amount;
  if (sourceSide === 'player') state.stats.damageDealt += dealt;
  Sound.hit(amount >= 5);
  floater(el, `-${amount}`, amount >= 5 ? 'dmg big' : 'dmg');
  if (el) { el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); }
  burstParticles(el, '#ff7a2e', amount >= 5 ? 24 : 13);
  if (c.hp > 0 && c.card.kw.includes('Rage') && !c.raged) {
    c.raged = true;
    c.atk += 2;
    floater(el, '+2 ATK', 'buff');
    logEvent(`${c.card.name} rages — +2 Attack!`);
  }
  return dealt;
}

function damageHero(side, amount, sourceSide) {
  if (amount <= 0) return 0;
  const s = state.sides[side];
  s.life -= amount;
  if (sourceSide === 'player') state.stats.damageDealt += amount;
  Sound.hit(amount >= 5);
  const el = portraitEl(side);
  floater(el, `-${amount}`, amount >= 5 ? 'dmg big' : 'dmg');
  el.classList.remove('hit-flash'); void el.offsetWidth; el.classList.add('hit-flash');
  pulseLife(side);
  burstParticles(el, '#e5484d', amount >= 5 ? 26 : 15);
  return amount;
}

function healHero(side, amount) {
  const s = state.sides[side];
  const healed = Math.min(amount, s.maxLife - s.life);
  if (healed <= 0) return 0;
  s.life += healed;
  Sound.heal();
  floater(portraitEl(side), `+${healed}`, 'heal');
  pulseLife(side);
  burstParticles(portraitEl(side), '#57d977', 14);
  return healed;
}

/** Remove dead creatures with a death animation. */
async function sweepDeaths() {
  let any = false;
  for (const side of ['player', 'opp']) {
    for (let lane = 0; lane < 3; lane++) {
      const c = state.sides[side].lanes[lane];
      if (c && c.hp <= 0) {
        any = true;
        const el = laneCardEl(side, lane);
        if (el) el.classList.add('dying');
        Sound.death();
        logEvent(`${c.card.name} is destroyed.`);
        if (side === 'opp') state.stats.creaturesSlain += 1;
        state.sides[side].discard.push(c.card);
        state.sides[side].lanes[lane] = null;
      }
    }
  }
  if (any) { await sleep(560); render(); }
  return any;
}

function checkGameOver() {
  if (!state || state.over) return false;
  const P = state.sides.player, O = state.sides.opp;
  if (O.life <= 0 || P.life <= 0) {
    state.over = true;
    const won = O.life <= 0 && P.life > 0;
    setTimeout(() => showEndScreen(won), 650);
    return true;
  }
  return false;
}

/**
 * Resolve one creature attack. The attacker strikes the enemy creature in
 * its lane; if that lane is empty a Guard intercepts, otherwise the hero
 * takes the hit. Defenders strike back simultaneously.
 */
async function resolveAttack(side, lane) {
  const foe = other(side);
  const attacker = state.sides[side].lanes[lane];
  if (!attacker || attacker.exhausted || state.over) return;
  attacker.exhausted = true;
  attacker.justPlayed = false;

  const enemyInLane = state.sides[foe].lanes[lane];
  const guardLane = state.sides[foe].lanes.findIndex(c => c && c.card.kw.includes('Guard'));
  const targetLane = enemyInLane ? lane : (guardLane >= 0 ? guardLane : -1);
  const target = targetLane >= 0 ? state.sides[foe].lanes[targetLane] : null;

  const atkEl = laneCardEl(side, lane);
  Sound.attack();
  if (atkEl) atkEl.classList.add(side === 'player' ? 'lunge-up' : 'lunge-down');
  await sleep(300);

  let dealtToTarget = 0;
  if (target) {
    if (!enemyInLane) logEvent(`${target.card.name} guards the ${sideName(foe).toLowerCase()}!`);
    dealtToTarget = damageCreature(foe, targetLane, attacker.atk, side);
    // Defender strikes back.
    damageCreature(side, lane, target.atk, foe);
    logEvent(`${attacker.card.name} hits ${target.card.name} for ${attacker.atk}.`);
  } else {
    dealtToTarget = damageHero(foe, attacker.atk, side);
    logEvent(`${attacker.card.name} strikes ${side === 'player' ? 'the Warlord' : 'you'} for ${attacker.atk}!`);
  }

  // Splash: 1 damage to creatures beside the target lane.
  if (attacker.card.kw.includes('Splash') && targetLane >= 0) {
    for (const adj of [targetLane - 1, targetLane + 1]) {
      if (adj >= 0 && adj < 3 && state.sides[foe].lanes[adj]) {
        damageCreature(foe, adj, 1, side);
      }
    }
  }
  // Drain: heal for the damage actually dealt.
  if (attacker.card.kw.includes('Drain') && dealtToTarget > 0) {
    healHero(side, dealtToTarget);
  }

  await sleep(420);
  await sweepDeaths();
  render();
  checkGameOver();
}

/** Cast a spell for `side`. target: {side,lane} | {hero:side} | null. */
async function resolveSpell(side, card, target) {
  const foe = other(side);
  const e = card.effect;
  Sound.spell();
  showBanner(card.name, 1150);
  logEvent(`${sideName(side)} cast${side === 'player' ? '' : 's'} ${card.name}.`);
  await sleep(380);

  if (e.type === 'damage') {
    if (target && target.hero) damageHero(target.hero, e.amount, side);
    else if (target) damageCreature(target.side, target.lane, e.amount, side);
    if (e.drain) healHero(side, e.amount);
  } else if (e.type === 'aoe') {
    for (let lane = 0; lane < 3; lane++) {
      if (state.sides[foe].lanes[lane]) damageCreature(foe, lane, e.amount, side);
    }
  } else if (e.type === 'heal') {
    healHero(side, e.amount);
  } else if (e.type === 'draw') {
    for (let i = 0; i < e.amount; i++) drawCard(side);
    Sound.draw();
  } else if (e.type === 'buff' && target) {
    const c = state.sides[target.side].lanes[target.lane];
    if (c) {
      c.atk += e.amount; c.hp += e.amount; c.maxHp += e.amount;
      Sound.buff();
      floater(laneCardEl(target.side, target.lane), `+${e.amount}/+${e.amount}`, 'buff');
      burstParticles(laneCardEl(target.side, target.lane), '#ffe45e', 16);
      logEvent(`${c.card.name} surges to ${c.atk}/${c.hp}.`);
    }
  }
  await sleep(460);
  await sweepDeaths();
  render();
  checkGameOver();
}

async function playCreature(side, handIndex, lane) {
  const s = state.sides[side];
  const card = s.hand[handIndex];
  if (!card || card.kind !== 'creature' || s.lanes[lane] || card.cost > s.energy) return false;
  s.energy -= card.cost;
  s.hand.splice(handIndex, 1);
  s.lanes[lane] = makeCreature(card);
  if (side === 'player') state.stats.cardsPlayed += 1;
  Sound.playCard();
  logEvent(`${sideName(side)} play${side === 'player' ? '' : 's'} ${card.name} in the ${LANE_NAMES[lane]}.`);
  render();
  const el = laneCardEl(side, lane);
  if (el) el.classList.add('summoning');
  burstParticles(el, '#ffb02e', 14);
  await sleep(430);
  render();
  return true;
}

/* ============================== player input ============================== */

function selectHandCard(i) {
  if (!state || state.busy || state.over || state.turn !== 'player' || paused) return;
  const card = state.sides.player.hand[i];
  if (!card) return;
  if (selection && selection.handIndex === i) {
    // Clicking a selected no-target spell again casts it.
    if (card.kind === 'spell' && card.effect.target === 'none') { castSelectedSpell(null); return; }
    selection = null;
    Sound.click();
    render();
    return;
  }
  if (card.cost > state.sides.player.energy) {
    Sound.error();
    $('#hint-bar').textContent = `Not enough energy for ${card.name} (needs ${card.cost}).`;
    return;
  }
  if (card.kind === 'creature' && state.sides.player.lanes.every(c => c)) {
    Sound.error();
    $('#hint-bar').textContent = 'All three lanes are occupied.';
    return;
  }
  if (card.kind === 'spell' && card.effect.target === 'ally' &&
      !state.sides.player.lanes.some(c => c)) {
    Sound.error();
    $('#hint-bar').textContent = `${card.name} needs a friendly creature.`;
    return;
  }
  selection = { handIndex: i };
  Sound.select();
  // Default keyboard lane: first empty lane.
  const empty = state.sides.player.lanes.findIndex(c => !c);
  if (empty >= 0) kbLane = empty;
  render();
}

function isValidSpellTarget(side, lane) {
  const card = selectedCard();
  if (!card || card.kind !== 'spell') return false;
  const t = card.effect.target;
  if (t === 'any' || t === 'creature') return !!state.sides[side].lanes[lane];
  if (t === 'ally') return side === 'player' && !!state.sides[side].lanes[lane];
  return false;
}

async function playSelectedCreature(lane) {
  if (!selection || state.busy) return;
  const handIndex = selection.handIndex;
  selection = null;
  state.busy = true;
  render();
  await playCreature('player', handIndex, lane);
  state.busy = false;
  render();
}

async function castSelectedSpell(target) {
  if (!selection || state.busy) return;
  const handIndex = selection.handIndex;
  const card = state.sides.player.hand[handIndex];
  if (!card || card.cost > state.sides.player.energy) return;
  selection = null;
  state.busy = true;
  state.sides.player.energy -= card.cost;
  state.sides.player.hand.splice(handIndex, 1);
  state.sides.player.discard.push(card);
  state.stats.cardsPlayed += 1;
  render();
  await resolveSpell('player', card, target);
  state.busy = false;
  render();
}

async function playerAttack(lane) {
  if (!state || state.busy || state.over || state.turn !== 'player' || paused) return;
  selection = null;
  state.busy = true;
  render();
  await resolveAttack('player', lane);
  state.busy = false;
  render();
}

/* ============================== turn flow ============================== */

function beginTurn(side, firstTurn = false) {
  const s = state.sides[side];
  s.maxEnergy = Math.min(10, state.round);
  s.energy = s.maxEnergy;
  for (const c of s.lanes) {
    if (c) { c.exhausted = false; c.justPlayed = false; }
  }
  if (!firstTurn) drawCard(side);
}

function startPlayerTurn(firstTurn = false) {
  state.turn = 'player';
  state.round += 1;
  beginTurn('player', firstTurn);
  Sound.turnStart();
  showBanner(firstTurn ? 'Your Move' : 'Your Turn', 1250);
  render();
}

async function endPlayerTurn() {
  if (!state || state.busy || state.over || state.turn !== 'player') return;
  selection = null;
  state.busy = true;
  state.turn = 'opp';
  showBanner("Warlord's Turn", 1250);
  render();
  await sleep(750);
  beginTurn('opp');
  render();
  await runAiTurn();
  if (!state.over) {
    state.busy = false;
    startPlayerTurn();
  } else {
    state.busy = false;
    render();
  }
}

async function runAiTurn() {
  let guard = 0;
  while (!state.over && guard++ < 24) {
    if (paused) { await sleep(300); continue; }
    const me = state.sides.opp, foe = state.sides.player;
    const action = AI.nextAction(state, me, foe, state.difficulty, rng);
    if (!action) break;
    await sleep(520);
    if (action.type === 'play') {
      await playCreature('opp', action.handIndex, action.lane);
    } else if (action.type === 'spell') {
      const card = me.hand[action.handIndex];
      if (!card || card.cost > me.energy) break;
      me.energy -= card.cost;
      me.hand.splice(action.handIndex, 1);
      me.discard.push(card);
      // Translate AI-relative targets to absolute sides.
      let target = action.target;
      if (target && target.hero) target = { hero: target.hero === 'me' ? 'opp' : 'player' };
      else if (target && target.side) target = { side: target.side === 'me' ? 'opp' : 'player', lane: target.lane };
      render();
      await resolveSpell('opp', card, target);
    } else if (action.type === 'attack') {
      await resolveAttack('opp', action.lane);
    }
    render();
    if (checkGameOver()) return;
  }
  await sleep(420);
}

function showEndScreen(won, conceded = false) {
  const overlay = $('#end-overlay');
  const card = overlay.querySelector('.end-card');
  card.classList.toggle('victory', won);
  card.classList.toggle('defeat', !won);
  $('#end-crest').textContent = won ? '🏆' : '💀';
  $('#end-title').textContent = won ? 'Victory!' : 'Defeat';
  $('#end-flavor').textContent = conceded
    ? 'You lower your banner. The Warlord keeps the embers — this time.'
    : won
      ? 'The Ashen Warlord crumbles to cinders. Emberfall is yours.'
      : 'Your embers gutter out beneath the Warlord\'s shadow.';
  $('#end-stats').innerHTML = `
    <div class="end-stat"><b>${state.round}</b><small>Rounds</small></div>
    <div class="end-stat"><b>${state.stats.damageDealt}</b><small>Damage dealt</small></div>
    <div class="end-stat"><b>${state.stats.cardsPlayed}</b><small>Cards played</small></div>
    <div class="end-stat"><b>${state.stats.creaturesSlain}</b><small>Foes slain</small></div>`;
  overlay.classList.remove('hidden');
  if (won) { Sound.win(); confettiBurst(); } else Sound.lose();
  render();
}

function confettiBurst() {
  const layer = $('#particle-layer');
  const colors = ['#ffb02e', '#ff7a2e', '#f0c96a', '#57d977', '#7fd4e8'];
  for (let i = 0; i < 90; i++) {
    const p = document.createElement('i');
    const size = 5 + rng() * 8;
    p.style.width = p.style.height = size + 'px';
    p.style.left = (innerWidth / 2 + (rng() - .5) * 420) + 'px';
    p.style.top = (innerHeight * 0.34) + 'px';
    p.style.background = colors[i % colors.length];
    p.style.setProperty('--dx', (rng() - .5) * 640 + 'px');
    p.style.setProperty('--dy', (rng() * 420 - 60) + 'px');
    p.style.animationDuration = (0.9 + rng() * 0.9) + 's';
    layer.appendChild(p);
    setTimeout(() => p.remove(), 2000);
  }
}

/* ============================== title screen ============================== */

function buildTitle() {
  // Rising embers.
  const field = $('#ember-field');
  field.innerHTML = '';
  const emberRng = mulberry32(1234567);
  for (let i = 0; i < 42; i++) {
    const e = document.createElement('i');
    const size = 3 + emberRng() * 8;
    e.style.width = e.style.height = size + 'px';
    e.style.left = (emberRng() * 100) + '%';
    e.style.animationDuration = (6 + emberRng() * 9) + 's';
    e.style.animationDelay = (-emberRng() * 12) + 's';
    e.style.setProperty('--drift', (emberRng() * 130 - 65) + 'px');
    field.appendChild(e);
  }
  // A fan of showcase cards along the bottom.
  const fan = $('#title-fan');
  fan.innerHTML = '';
  const showcase = ['ember-dragon', 'rime-knight', 'old-treant', 'sky-serpent', 'eclipse-herald'];
  showcase.forEach((id, i) => {
    const el = cardElement(CARD_BY_ID[id]);
    const mid = (showcase.length - 1) / 2;
    el.style.transform = `translateX(${(i - mid) * 58}px) rotate(${(i - mid) * 11}deg) translateY(${Math.abs(i - mid) * 14}px)`;
    el.style.zIndex = i + 1;
    fan.appendChild(el);
  });
}

function syncSoundButtons() {
  const label = Sound.enabled ? 'Sound: On' : 'Sound: Off';
  for (const id of ['#btn-sound', '#btn-sound-title']) {
    const b = $(id);
    b.textContent = label;
    b.setAttribute('aria-pressed', String(Sound.enabled));
  }
}

function wireUi() {
  document.querySelectorAll('.diff-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedDifficulty = btn.dataset.diff;
      document.querySelectorAll('.diff-btn').forEach(b => {
        b.classList.toggle('selected', b === btn);
        b.setAttribute('aria-checked', String(b === btn));
      });
      Sound.click();
    });
  });
  $('#btn-play').addEventListener('click', () => { Sound.playCard(); newGame(selectedDifficulty); });
  $('#btn-how').addEventListener('click', () => { Sound.click(); $('#howto').classList.remove('hidden'); });
  $('#btn-how-close').addEventListener('click', () => { Sound.click(); $('#howto').classList.add('hidden'); });
  $('#howto').addEventListener('click', e => { if (e.target.id === 'howto') $('#howto').classList.add('hidden'); });

  const toggleSound = () => { Sound.toggle(); syncSoundButtons(); };
  $('#btn-sound').addEventListener('click', toggleSound);
  $('#btn-sound-title').addEventListener('click', toggleSound);

  $('#btn-end-turn').addEventListener('click', endPlayerTurn);
  $('#btn-concede').addEventListener('click', () => {
    if (!state || state.over) return;
    state.over = true;
    selection = null;
    Sound.lose();
    showEndScreen(false, true);
  });
  $('#btn-pause').addEventListener('click', () => setPaused(true));
  $('#btn-resume').addEventListener('click', () => setPaused(false));
  $('#btn-restart').addEventListener('click', () => { setPaused(false); newGame(state ? state.difficulty : selectedDifficulty); });
  $('#btn-quit-title').addEventListener('click', () => { setPaused(false); showScreen('title'); });
  $('#btn-again').addEventListener('click', () => newGame(state ? state.difficulty : selectedDifficulty));
  $('#btn-end-title').addEventListener('click', () => { $('#end-overlay').classList.add('hidden'); showScreen('title'); });

  $('#opp-portrait').addEventListener('click', () => {
    const card = selectedCard();
    if (card && card.kind === 'spell' && card.effect.target === 'any') castSelectedSpell({ hero: 'opp' });
  });
  $('#player-portrait').addEventListener('click', () => {
    const card = selectedCard();
    if (card && card.kind === 'spell' &&
        (card.effect.target === 'any' || card.effect.target === 'hero')) {
      castSelectedSpell({ hero: 'player' });
    }
  });

  document.addEventListener('keydown', onKeyDown);
}

function setPaused(v) {
  if (!state || state.over) { paused = false; $('#pause-overlay').classList.add('hidden'); return; }
  paused = v;
  $('#pause-overlay').classList.toggle('hidden', !v);
  Sound.click();
}

function onKeyDown(e) {
  const onTitle = !$('#title-screen').classList.contains('hidden');
  if (onTitle) {
    if (e.key === 'Enter' && $('#howto').classList.contains('hidden')) {
      Sound.playCard(); newGame(selectedDifficulty);
    }
    if (e.key === 'Escape') $('#howto').classList.add('hidden');
    return;
  }
  if (!state) return;
  if (e.key === 'Escape') {
    if (selection) { selection = null; render(); }
    else setPaused(!paused);
    return;
  }
  if (paused) {
    if (e.key.toLowerCase() === 'p') setPaused(false);
    return;
  }
  if (state.busy || state.over || state.turn !== 'player') return;

  if (e.key >= '1' && e.key <= '7') { selectHandCard(Number(e.key) - 1); return; }
  if (e.key === ' ') { e.preventDefault(); endPlayerTurn(); return; }
  if (e.key.toLowerCase() === 'p') { setPaused(true); return; }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Tab') {
    e.preventDefault();
    const dir = e.key === 'ArrowLeft' ? -1 : 1;
    kbLane = (kbLane + dir + 3) % 3;
    Sound.click();
    render();
    return;
  }
  if (e.key === 'Enter') {
    const card = selectedCard();
    if (card) {
      if (card.kind === 'creature') {
        if (!state.sides.player.lanes[kbLane]) playSelectedCreature(kbLane);
        else { Sound.error(); $('#hint-bar').textContent = 'That lane is occupied — ←/→ to choose another.'; }
      } else if (card.effect.target === 'none') {
        castSelectedSpell(null);
      } else if (card.effect.target === 'ally') {
        if (state.sides.player.lanes[kbLane]) castSelectedSpell({ side: 'player', lane: kbLane });
        else Sound.error();
      } else {
        // Damage spells: Enter targets the enemy in the cursor lane, or the hero.
        if (state.sides.opp.lanes[kbLane]) castSelectedSpell({ side: 'opp', lane: kbLane });
        else if (card.effect.target === 'any') castSelectedSpell({ hero: 'opp' });
        else Sound.error();
      }
      return;
    }
    // No card selected: Enter attacks with the creature in the cursor lane.
    const c = state.sides.player.lanes[kbLane];
    if (c && !c.exhausted) playerAttack(kbLane);
  }
}

/* ============================== screenshot scenes ==============================
   ?shot=title|play|clash|win&seed=N — deterministic, real game states used
   for the entry screenshots. The mid-game table is built by placing actual
   creatures/hand cards into the state and rendering normally.            */

function placeCreature(side, lane, cardId, overrides = {}) {
  const c = makeCreature(CARD_BY_ID[cardId]);
  Object.assign(c, { exhausted: false, justPlayed: false }, overrides);
  state.sides[side].lanes[lane] = c;
  return c;
}

function setupShotScene(kind) {
  Sound.setEnabled(false);
  syncSoundButtons();
  if (kind === 'title') { showScreen('title'); return; }

  rng = mulberry32(SEED * 2654435761 % 4294967296);
  state = {
    difficulty: 'duelist',
    round: 6,
    turn: 'player',
    busy: false,
    over: false,
    sides: { player: freshSide(24), opp: freshSide(24) },
    stats: { damageDealt: 19, cardsPlayed: 9, creaturesSlain: 4 },
    log: [],
  };
  const P = state.sides.player, O = state.sides.opp;
  P.life = 17; O.life = 14;
  P.maxEnergy = 6; P.energy = 4;
  O.maxEnergy = 6; O.energy = 1;
  P.deck = buildDeck().slice(0, 14);
  O.deck = buildDeck().slice(0, 13);
  P.discard = ['cinder-imp', 'searing-bolt', 'ash-hound'].map(id => CARD_BY_ID[id]);
  O.discard = ['thorn-pup', 'gale-runner', 'void-acolyte', 'second-wind'].map(id => CARD_BY_ID[id]);
  P.hand = ['pyre-phoenix', 'verdant-surge', 'glacier-warden', 'soul-siphon', 'venom-moth', 'chain-lightning']
    .map(id => CARD_BY_ID[id]);
  O.hand = ['magma-brute', 'chain-lightning', 'frost-sprite', 'briar-stag', 'war-banner']
    .map(id => CARD_BY_ID[id]);

  placeCreature('opp', 0, 'glacier-warden', { hp: 4 });
  placeCreature('opp', 1, 'gloom-moth', { atk: 6, raged: true });
  placeCreature('opp', 2, 'storm-herald');
  placeCreature('player', 0, 'rime-knight');
  placeCreature('player', 1, 'briar-stag', { hp: 3 });
  placeCreature('player', 2, 'magma-brute', { exhausted: true, justPlayed: true });

  state.log = [
    'Gloom Moth rages — +2 Attack!',
    'You play Magma Brute in the East Lane.',
    'Rime Knight is ready to strike.',
  ];
  showScreen('table');
  render();

  if (kind === 'clash') {
    // Freeze a real attack moment: the Rime Knight lunges into the Glacier
    // Warden, damage numbers hang in the air, banner mid-sweep.
    const banner = $('#event-banner');
    banner.textContent = 'Rime Knight Strikes!';
    banner.classList.remove('hidden');
    banner.style.animation = 'none';
    banner.style.opacity = '1';
    const attacker = laneCardEl('player', 0);
    const defender = laneCardEl('opp', 0);
    if (attacker) {
      attacker.style.transform = 'translateY(-52px) scale(1.1) rotate(-2deg)';
      attacker.style.zIndex = '30';
      attacker.style.filter = 'brightness(1.25)';
    }
    if (defender) defender.style.filter = 'brightness(1.9) saturate(.5)';
    floater(defender, '-4', 'dmg', true);
    floater(attacker, '-2', 'dmg', true);
    floater(portraitEl('opp'), '-3', 'dmg', true);
    burstParticles(defender, '#ff7a2e', 22);
    $('#hint-bar').textContent = 'Rime Knight strikes the Glacier Warden — defenders strike back!';
  }

  if (kind === 'win') {
    O.life = 0;
    state.over = true;
    state.stats = { damageDealt: 31, cardsPlayed: 14, creaturesSlain: 7 };
    render();
    showEndScreen(true);
    confettiBurst();
  }
}

/* ============================== init ============================== */

buildTitle();
wireUi();
syncSoundButtons();
if (SHOT) setupShotScene(SHOT);
else showScreen('title');
