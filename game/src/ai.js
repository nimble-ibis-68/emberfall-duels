'use strict';
/* ============================================================================
   Emberfall Duels — the Ashen Warlord's brain.
   The AI is a small evaluator, not a script: it scores creatures, lanes,
   trades and removal, then main.js asks it for one action at a time so the
   player can watch each play land. Difficulty changes how often it takes
   the best line:
     casual  — frequently picks a merely-okay move, sometimes holds cards
     duelist — plays the best line, trades sensibly, removes real threats
     warlord — best line plus lethal checks, guard-aware face pressure,
               and removal saved for creatures actually worth removing
   ============================================================================ */

const AI = (() => {
  const KW_VALUE = { Guard: 1.6, Swift: 1.2, Drain: 1.1, Splash: 1.0, Shield: 1.4, Rage: 0.9 };

  function creatureValue(c) {
    if (!c) return 0;
    let v = c.atk * 1.15 + c.hp * 0.95;
    for (const kw of c.card.kw || []) v += KW_VALUE[kw] || 0;
    if (c.shield) v += 1.2;
    return v;
  }

  function cardValue(card) {
    if (card.kind === 'creature') {
      let v = card.atk * 1.15 + card.hp * 0.95;
      for (const kw of card.kw) v += KW_VALUE[kw] || 0;
      return v - card.cost * 0.55; // efficiency matters when energy is tight
    }
    const e = card.effect;
    if (e.type === 'damage') return e.amount * 1.25 - card.cost * 0.4;
    if (e.type === 'aoe') return e.amount * 1.7 - card.cost * 0.4;
    if (e.type === 'draw') return e.amount * 1.9 - card.cost * 0.4;
    if (e.type === 'heal') return e.amount * 0.75 - card.cost * 0.4;
    if (e.type === 'buff') return e.amount * 1.9 - card.cost * 0.4;
    return 1;
  }

  /** Score putting `card` (a creature) into `lane` for side `me`. */
  function laneScore(state, me, foe, card, lane) {
    const enemy = foe.lanes[lane];
    let score = 0;
    if (!enemy) {
      score += 2.2; // open lane = face damage next turns
      if (card.kw.includes('Swift')) score += card.atk * 0.9; // hits face now
    } else {
      // Blocking a big attacker is good; feeding a small creature to a
      // bigger one that survives is bad unless it has Shield.
      if (enemy.atk >= 4) score += 1.4;
      if (card.hp <= enemy.atk && card.atk < enemy.hp && !card.kw.includes('Shield')) score -= 1.8;
      if (card.atk >= enemy.hp) score += 1.2; // can trade up next turn
    }
    if (card.kw.includes('Guard')) {
      // Guard wants to sit opposite the foe's strongest ready attacker.
      let strongest = 0;
      foe.lanes.forEach(c => { if (c) strongest = Math.max(strongest, c.atk); });
      if (enemy && enemy.atk === strongest && strongest > 0) score += 1.6;
      if (me.life <= 10) score += 1.2; // protect a low life total
    }
    // Prefer centre lane slightly: Splash reaches both neighbours there.
    if (card.kw.includes('Splash') && lane === 1) score += 0.8;
    return score;
  }

  /** Would attacking from `lane` be a good trade / lethal / face hit? */
  function attackScore(state, me, foe, lane, difficulty) {
    const mine = me.lanes[lane];
    if (!mine || mine.exhausted) return -Infinity;
    const guard = foe.lanes.find(c => c && c.card.kw.includes('Guard'));
    const enemy = foe.lanes[lane];
    const target = enemy || guard || null; // null = hero's face

    if (!target) {
      let score = 3 + mine.atk * 1.3; // face damage is the win condition
      if (mine.atk >= foe.life) score += 100; // lethal
      if (difficulty === 'warlord' && foe.life - mine.atk <= 6) score += 2;
      return score;
    }
    const kills = mine.atk >= target.hp && !target.shield;
    const dies = target.atk >= mine.hp && !mine.shield;
    let score = 0;
    if (kills) score += creatureValue(target) * 1.05;
    else score += mine.atk * 0.55; // chip damage still counts
    if (dies) score -= creatureValue(mine) * 0.95;
    if (target.card.kw.includes('Guard') && !enemy) score += 1.5; // open the face
    if (mine.card.kw.includes('Drain')) score += Math.min(mine.atk, target.hp) * 0.5;
    if (mine.card.kw.includes('Splash')) {
      const tl = foe.lanes.indexOf(target);
      [tl - 1, tl + 1].forEach(i => { if (foe.lanes[i]) score += 0.9; });
    }
    // Holding a big creature back to block can beat a bad trade.
    if (!kills && dies && difficulty !== 'casual') score -= 2.5;
    return score;
  }

  /** Evaluate a spell in hand; returns {score, target} or null to hold it. */
  function spellPlan(state, me, foe, card, difficulty) {
    const e = card.effect;
    const myCreatures = me.lanes.map((c, lane) => ({ c, lane })).filter(x => x.c);
    const foeCreatures = foe.lanes.map((c, lane) => ({ c, lane })).filter(x => x.c);

    if (e.type === 'draw') return { score: 4.5, target: null };
    if (e.type === 'heal') {
      if (me.life <= 9) return { score: 6, target: { hero: 'me' } };
      if (me.life <= 14 && difficulty === 'casual') return { score: 2, target: { hero: 'me' } };
      return null; // hold the heal until it matters
    }
    if (e.type === 'buff') {
      if (!myCreatures.length) return null;
      const best = myCreatures.sort((a, b) => creatureValue(b.c) - creatureValue(a.c))[0];
      return { score: 4 + (best.c.exhausted ? 0 : 1), target: { side: 'me', lane: best.lane } };
    }
    if (e.type === 'aoe') {
      const kills = foeCreatures.filter(x => x.c.hp <= e.amount && !x.c.shield).length;
      const hits = foeCreatures.length;
      if (hits >= 2 || kills >= 1 && hits >= 1 && difficulty === 'casual') {
        return { score: 3 + hits * 1.6 + kills * 1.8, target: null };
      }
      if (hits === 1 && kills === 1 && creatureValue(foeCreatures[0].c) > 7) {
        return { score: 5, target: null };
      }
      return null;
    }
    if (e.type === 'damage') {
      // Lethal to the face beats everything.
      if (e.target === 'any' && e.amount >= foe.life) return { score: 100, target: { hero: 'foe' } };
      let best = null;
      for (const x of foeCreatures) {
        const kills = e.amount >= x.c.hp && !x.c.shield;
        let score = kills ? creatureValue(x.c) * 1.1 : e.amount * 0.5;
        if (x.c.card.kw.includes('Guard')) score += 1.2;
        if (!best || score > best.score) best = { score, target: { side: 'foe', lane: x.lane }, kills };
      }
      const threshold = difficulty === 'warlord' ? 4.2 : 3.2;
      if (best && (best.kills && best.score >= threshold || best.score >= 6.5)) return best;
      // Late game, burn the face to close.
      if (e.target === 'any' && foe.life <= 8 && difficulty !== 'casual') {
        return { score: 5.5, target: { hero: 'foe' } };
      }
      return null;
    }
    return null;
  }

  /**
   * Ask for the AI's next action. Returns one of:
   *   { type:'play', handIndex, lane }
   *   { type:'spell', handIndex, target }
   *   { type:'attack', lane }
   *   null  (nothing worthwhile — end turn)
   * `me`/`foe` are side objects; `rng` is a () => [0,1) function.
   */
  function nextAction(state, me, foe, difficulty, rng) {
    const sloppy = difficulty === 'casual' ? 0.38 : difficulty === 'duelist' ? 0.08 : 0;
    const candidates = [];

    // --- card plays -------------------------------------------------------
    me.hand.forEach((card, handIndex) => {
      if (card.cost > me.energy) return;
      if (card.kind === 'creature') {
        for (let lane = 0; lane < 3; lane++) {
          if (me.lanes[lane]) continue;
          const score = 5 + cardValue(card) + laneScore(state, me, foe, card, lane);
          candidates.push({ type: 'play', handIndex, lane, score });
        }
      } else {
        const plan = spellPlan(state, me, foe, card, difficulty);
        if (plan) candidates.push({ type: 'spell', handIndex, target: plan.target, score: 4 + plan.score });
      }
    });

    // --- attacks ----------------------------------------------------------
    for (let lane = 0; lane < 3; lane++) {
      const score = attackScore(state, me, foe, lane, difficulty);
      if (score > -Infinity) candidates.push({ type: 'attack', lane, score });
    }

    const worthwhile = candidates.filter(c => c.score > 1.2);
    if (!worthwhile.length) return null;
    worthwhile.sort((a, b) => b.score - a.score);

    // Casual play sometimes takes a random decent line instead of the best,
    // and occasionally just... forgets to attack with something.
    if (rng() < sloppy) {
      const pool = worthwhile.slice(0, Math.min(4, worthwhile.length));
      if (difficulty === 'casual' && rng() < 0.18 && pool[0].type === 'attack') return null;
      return pool[Math.floor(rng() * pool.length)];
    }
    return worthwhile[0];
  }

  return { nextAction, creatureValue, cardValue };
})();
