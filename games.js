/*
 * Interactive 1-bit Pocket Battle (Litten vs. Cubone)
 * Ported & polished from LinkyuW/LinkyuW/index.html.
 */
(() => {
  'use strict';

  const FALLBACK_LITTEN = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">' +
    '<rect width="16" height="16" fill="none"/>' +
    '<rect x="3" y="3" width="2" height="3" fill="#111"/><rect x="11" y="3" width="2" height="3" fill="#111"/>' +
    '<rect x="3" y="5" width="10" height="7" fill="#111"/><rect x="5" y="7" width="2" height="2" fill="#fff"/>' +
    '<rect x="9" y="7" width="2" height="2" fill="#fff"/><rect x="7" y="10" width="2" height="1" fill="#fff"/>' +
    '<rect x="4" y="12" width="3" height="2" fill="#111"/><rect x="9" y="12" width="3" height="2" fill="#111"/>' +
    '</svg>'
  );
  const FALLBACK_CUBONE = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">' +
    '<rect width="16" height="16" fill="none"/>' +
    '<rect x="4" y="2" width="8" height="6" fill="#fff" stroke="#111" stroke-width="1"/>' +
    '<rect x="6" y="4" width="2" height="2" fill="#111"/><rect x="9" y="4" width="2" height="2" fill="#111"/>' +
    '<rect x="5" y="8" width="6" height="5" fill="#111"/><rect x="12" y="7" width="2" height="6" fill="#fff" stroke="#111" stroke-width="1"/>' +
    '<rect x="5" y="13" width="2" height="2" fill="#111"/><rect x="9" y="13" width="2" height="2" fill="#111"/>' +
    '</svg>'
  );

  const PLAYER_MOVES = [
    { name: 'Scratch', pwr: 40, acc: 100, type: 'Normal' },
    { name: 'Lick', pwr: 30, acc: 100, type: 'Ghost' },
    { name: 'Fire Fang', pwr: 65, acc: 95, type: 'Fire' },
    { name: 'Flare Blitz', pwr: 120, acc: 100, type: 'Fire', recoil: true },
  ];

  const ENEMY_MOVES = [
    { name: 'Bone Club', pwr: 65, acc: 85 },
    { name: 'Headbutt', pwr: 70, acc: 100 },
    { name: 'Stomping Tantrum', pwr: 75, acc: 100, heavy: true },
    { name: 'Bone Rush', pwr: 25, acc: 90, multi: true },
  ];

  window.mountPokemonGame = function mountPokemonGame(host) {
    const PLAYER_MAX = 98;
    const ENEMY_MAX = 102;
    let playerHp = PLAYER_MAX;
    let enemyHp = ENEMY_MAX;
    let turn = 'player';
    let sfxEnabled = true;
    let monoMode = true;
    let audioCtx = null;
    const timers = [];

    const later = (fn, ms) => {
      const id = setTimeout(fn, ms);
      timers.push(id);
      return id;
    };

    function getAudio() {
      if (!sfxEnabled) return null;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      return audioCtx;
    }

    function playTone(freq, type, duration, vol = 0.08) {
      const ctx = getAudio();
      if (!ctx) return;
      if (type === 'noise') {
        const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
        const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        const gain = ctx.createGain();
        src.buffer = buffer;
        gain.gain.setValueAtTime(vol, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.005, ctx.currentTime + duration);
        src.connect(gain);
        gain.connect(ctx.destination);
        src.start();
        return;
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(vol, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.005, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    }

    function playVictoryMusic() {
      const ctx = getAudio();
      if (!ctx) return;
      const notes = [
        { f: 523.25, d: 0.14 }, { f: 523.25, d: 0.14 }, { f: 523.25, d: 0.14 }, { f: 523.25, d: 0.36 },
        { f: 415.30, d: 0.36 }, { f: 466.16, d: 0.36 }, { f: 523.25, d: 0.18 }, { f: 466.16, d: 0.14 }, { f: 523.25, d: 0.65 },
      ];
      let t = ctx.currentTime;
      for (const n of notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(n.f, t);
        gain.gain.setValueAtTime(0.07, t);
        gain.gain.linearRampToValueAtTime(0.001, t + n.d - 0.03);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + n.d);
        t += n.d;
      }
    }

    host.innerHTML = `
      <div class="game-arena">
        <div class="arena-head">
          <span class="arena-title">Pocket Battle · Litten vs. Cubone</span>
          <div class="arena-controls">
            <button type="button" class="arena-btn" data-mode>Palette: 1-Bit</button>
            <button type="button" class="arena-btn" data-sfx>SFX: On</button>
            <button type="button" class="arena-btn" data-reset>Restart</button>
            <a class="arena-btn" href="https://github.com/LinkyuW/LinkyuW" target="_blank" rel="noopener noreferrer">Source ↗</a>
          </div>
        </div>
        <div class="battle-stage mono" data-stage>
          <div class="battle-overlay" data-overlay hidden>
            <div class="battle-overlay-title" data-overlay-title>WIN!!</div>
            <div class="battle-overlay-sub" data-overlay-sub>Wild Cubone fainted.</div>
            <button type="button" class="arena-btn" data-play-again>Play Again</button>
          </div>
          <div class="combatant player">
            <div class="sprite-box">
              <img class="sprite-img" data-p-sprite alt="Litten" src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/back/725.png">
            </div>
            <div class="hp-panel">
              <div class="hp-row"><span>Litten</span><span>Lv.40</span></div>
              <div class="hp-track"><div class="hp-fill" data-p-bar style="width:100%"></div></div>
              <div class="hp-num"><span data-p-hp>98</span> / 98 HP</div>
            </div>
          </div>
          <div class="combatant enemy">
            <div class="hp-panel">
              <div class="hp-row"><span>Cubone</span><span>Lv.40</span></div>
              <div class="hp-track"><div class="hp-fill" data-e-bar style="width:100%"></div></div>
              <div class="hp-num"><span data-e-hp>102</span> / 102 HP</div>
            </div>
            <div class="sprite-box">
              <img class="sprite-img" data-e-sprite alt="Cubone" src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/104.png">
            </div>
          </div>
        </div>
        <div class="battle-console">
          <div class="battle-log" data-log>Wild Cubone appeared! What will Litten do?</div>
          <div class="move-grid" data-moves>
            ${PLAYER_MOVES.map((m, idx) => `
              <button type="button" class="move-btn" data-move="${idx}">
                ${m.name}
                <small>${m.type} · PWR ${m.pwr}${m.recoil ? ' · Recoil' : ''}</small>
              </button>
            `).join('')}
          </div>
        </div>
      </div>
    `;

    const stage = host.querySelector('[data-stage]');
    const overlay = host.querySelector('[data-overlay]');
    const overlayTitle = host.querySelector('[data-overlay-title]');
    const overlaySub = host.querySelector('[data-overlay-sub]');
    const pSprite = host.querySelector('[data-p-sprite]');
    const eSprite = host.querySelector('[data-e-sprite]');
    const pBar = host.querySelector('[data-p-bar]');
    const eBar = host.querySelector('[data-e-bar]');
    const pHpText = host.querySelector('[data-p-hp]');
    const eHpText = host.querySelector('[data-e-hp]');
    const logEl = host.querySelector('[data-log]');
    const moveBtns = [...host.querySelectorAll('[data-move]')];
    const modeBtn = host.querySelector('[data-mode]');
    const sfxBtn = host.querySelector('[data-sfx]');

    pSprite.addEventListener('error', () => { if (pSprite.src !== FALLBACK_LITTEN) pSprite.src = FALLBACK_LITTEN; });
    eSprite.addEventListener('error', () => { if (eSprite.src !== FALLBACK_CUBONE) eSprite.src = FALLBACK_CUBONE; });

    function setMoveEnabled(enabled) {
      for (const b of moveBtns) b.disabled = !enabled;
    }

    function updateHpUI() {
      const pCur = Math.max(0, playerHp);
      const eCur = Math.max(0, enemyHp);
      pBar.style.width = `${(pCur / PLAYER_MAX) * 100}%`;
      eBar.style.width = `${(eCur / ENEMY_MAX) * 100}%`;
      pHpText.textContent = String(pCur);
      eHpText.textContent = String(eCur);
    }

    function resetGame() {
      while (timers.length) clearTimeout(timers.pop());
      playerHp = PLAYER_MAX;
      enemyHp = ENEMY_MAX;
      turn = 'player';
      pSprite.style.opacity = '1';
      eSprite.style.opacity = '1';
      overlay.hidden = true;
      updateHpUI();
      setMoveEnabled(true);
      logEl.innerHTML = 'Wild Cubone appeared! What will <b>Litten</b> do?';
    }

    function endBattle(won) {
      turn = 'end';
      setMoveEnabled(false);
      if (won) {
        eSprite.style.opacity = '0.15';
        overlayTitle.textContent = 'WIN!!';
        overlaySub.textContent = 'Wild Cubone fainted. Litten gained EXP!';
        overlay.hidden = false;
        playVictoryMusic();
      } else {
        pSprite.style.opacity = '0.25';
        overlayTitle.textContent = 'FAINTED';
        overlaySub.textContent = 'Litten ran out of HP. Try again!';
        overlay.hidden = false;
      }
    }

    function enemyTurn() {
      const move = ENEMY_MOVES[Math.floor(Math.random() * ENEMY_MOVES.length)];
      logEl.innerHTML = `Cubone used <b>${move.name}</b>!`;
      later(() => {
        if (Math.random() * 100 > move.acc) {
          logEl.innerHTML = `Cubone used <b>${move.name}</b> — but it missed!`;
          playTone(170, 'sawtooth', 0.1);
          later(() => {
            turn = 'player';
            setMoveEnabled(true);
            logEl.innerHTML = 'What will <b>Litten</b> do?';
          }, 800);
          return;
        }
        eSprite.classList.add('atk-left');
        later(() => eSprite.classList.remove('atk-left'), 180);

        if (move.multi) {
          const hits = 3;
          const dmgPerHit = Math.floor(move.pwr * 0.45);
          let count = 0;
          const stepHit = () => {
            count++;
            playTone(150, 'noise', 0.06, 0.08);
            pSprite.classList.remove('hit');
            void pSprite.offsetWidth;
            pSprite.classList.add('hit');
            playerHp -= dmgPerHit;
            updateHpUI();
            if (count < hits && playerHp > 0) {
              later(stepHit, 260);
            } else {
              logEl.innerHTML = `Cubone’s <b>${move.name}</b> hit ${count} times!`;
              later(() => {
                if (playerHp <= 0) endBattle(false);
                else {
                  turn = 'player';
                  setMoveEnabled(true);
                  logEl.innerHTML = 'What will <b>Litten</b> do?';
                }
              }, 750);
            }
          };
          stepHit();
          return;
        }

        playTone(150, 'sawtooth', 0.18);
        pSprite.classList.remove('hit');
        void pSprite.offsetWidth;
        pSprite.classList.add('hit');
        let dmg = Math.floor(move.pwr * 0.48 * (Math.random() * 0.35 + 0.8));
        if (move.heavy) dmg = Math.floor(dmg * 1.25);
        playerHp -= dmg;
        updateHpUI();
        later(() => {
          if (playerHp <= 0) endBattle(false);
          else {
            turn = 'player';
            setMoveEnabled(true);
            logEl.innerHTML = 'What will <b>Litten</b> do?';
          }
        }, 850);
      }, 650);
    }

    function playerAttack(idx) {
      if (turn !== 'player') return;
      turn = 'busy';
      setMoveEnabled(false);
      const move = PLAYER_MOVES[idx];
      logEl.innerHTML = `Litten used <b>${move.name}</b>!`;
      pSprite.classList.add('atk-right');
      later(() => pSprite.classList.remove('atk-right'), 180);

      later(() => {
        if (Math.random() * 100 > move.acc) {
          logEl.innerHTML = `Litten used <b>${move.name}</b> — but it missed!`;
          playTone(150, 'sawtooth', 0.1);
          later(enemyTurn, 800);
          return;
        }
        playTone(115, 'square', 0.12);
        eSprite.classList.remove('hit');
        void eSprite.offsetWidth;
        eSprite.classList.add('hit');
        let dmg = Math.floor(move.pwr * 0.5 * (Math.random() * 0.35 + 0.85));
        if (move.type === 'Fire') dmg = Math.floor(dmg * 1.2);
        enemyHp -= dmg;
        updateHpUI();

        if (move.recoil) {
          later(() => {
            logEl.innerHTML = 'Litten took recoil damage!';
            playerHp -= Math.floor(dmg / 4);
            updateHpUI();
          }, 450);
        }

        later(() => {
          if (enemyHp <= 0) endBattle(true);
          else if (playerHp <= 0) endBattle(false);
          else enemyTurn();
        }, move.recoil ? 1050 : 800);
      }, 380);
    }

    moveBtns.forEach((btn, idx) => btn.addEventListener('click', () => playerAttack(idx)));
    host.querySelector('[data-reset]').addEventListener('click', resetGame);
    host.querySelector('[data-play-again]').addEventListener('click', resetGame);
    modeBtn.addEventListener('click', () => {
      monoMode = !monoMode;
      stage.classList.toggle('mono', monoMode);
      modeBtn.textContent = `Palette: ${monoMode ? '1-Bit' : 'Color'}`;
    });
    sfxBtn.addEventListener('click', () => {
      sfxEnabled = !sfxEnabled;
      sfxBtn.textContent = `SFX: ${sfxEnabled ? 'On' : 'Off'}`;
    });

    resetGame();
  };
})();
