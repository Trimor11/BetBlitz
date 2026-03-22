/* ========================================
   BetBlitz 2.0 — App Logic
   The Odds API integration + full platform
   ======================================== */
'use strict';

/* ─────────────────────────────────────────
   CONFIG — API-Football (api-football.com)
   Free tier: 100 requests/day
───────────────────────────────────────── */
const CONFIG = {
  API_KEY: '51c1c3b9cb1f39ef5b10dceeca0d4355',
  API_BASE: 'https://v3.football.api-sports.io',
  USE_LIVE_API: true,
  SEASON: 2024,
  FOOTBALL_LEAGUES: [39, 140, 135, 78, 61, 2, 383],
};

/* ─────────────────────────────────────────
   STATE
───────────────────────────────────────── */
const BB = {
  user: null,
  balance: 1000,
  slip: [],
  history: [],
  sport: 'football',
  page: 'home',
  matches: [],
  apiStatus: 'idle',   // idle | loading | ok | error

  init() {
    this.load();
    this.setupNav();
    this.setupModals();
    this.setupSlip();
    this.updateBalance();
    this.updateNavUser();
    this.renderTicker();
    this.navigate('home');
    this.hideLoader();
    this.startOddsFluctuation();
  },

  /* ── Persistence ── */
  save() {
    localStorage.setItem('bb2_user',    JSON.stringify(this.user));
    localStorage.setItem('bb2_balance', this.balance);
    localStorage.setItem('bb2_history', JSON.stringify(this.history));
  },
  load() {
    try {
      this.user    = JSON.parse(localStorage.getItem('bb2_user'));
      this.balance = parseFloat(localStorage.getItem('bb2_balance') ?? 1000);
      this.history = JSON.parse(localStorage.getItem('bb2_history') ?? '[]');
    } catch { this.user = null; this.balance = 1000; this.history = []; }
  },

  /* ── Loader ── */
  hideLoader() {
    setTimeout(() => document.getElementById('loading-screen')?.classList.add('hidden'), 1300);
  },

  /* ── Balance ── */
  updateBalance() {
    document.querySelectorAll('.bal').forEach(el => el.textContent = '€' + this.balance.toFixed(2));
  },

  /* ── Nav ── */
  setupNav() {
    document.querySelectorAll('[data-page]').forEach(el => {
      el.addEventListener('click', e => {
        e.preventDefault();
        const p = el.dataset.page;
        if (p === 'login')    { MModal.open('login');   return; }
        if (p === 'register') { MModal.open('register'); return; }
        if (p === 'deposit')  { MModal.open('deposit');  return; }
        this.navigate(p);
      });
    });
  },
  navigate(page) {
    this.page = page;
    document.querySelectorAll('.page').forEach(s => s.classList.remove('on'));
    document.getElementById('pg-' + page)?.classList.add('on');
    document.querySelectorAll('.nav__link').forEach(l => l.classList.toggle('active', l.dataset.page === page));
    document.querySelectorAll('.sidebar-btn[data-page]').forEach(l => l.classList.toggle('active', l.dataset.page === page));
    window.scrollTo(0,0);
    if (['home','live','sports'].includes(page)) this.loadMatches(page);
    if (page === 'casino')    this.renderCasino();
    if (page === 'mybets')    this.renderHistory();
    if (page === 'account')   this.renderAccount();
    if (page === 'promos')    {} // static HTML
  },
  updateNavUser() {
    const u = document.getElementById('nav-user-area');
    const a = document.getElementById('nav-auth-area');
    if (this.user) {
      if (u) { u.style.display = 'flex'; u.querySelector('.nav__avatar').textContent = this.user.name[0].toUpperCase(); }
      if (a) a.style.display = 'none';
    } else {
      if (u) u.style.display = 'none';
      if (a) a.style.display = 'flex';
    }
  },

  /* ── Auth ── */
  setupModals() {
    document.getElementById('login-form')?.addEventListener('submit', e => {
      e.preventDefault();
      const email = document.getElementById('li-email').value.trim();
      const pass  = document.getElementById('li-pass').value;
      const accs  = JSON.parse(localStorage.getItem('bb2_accs') || '{}');
      if (!accs[email] || accs[email].pass !== pass) return Toast.show('Invalid credentials', 'error');
      this.user    = { name: accs[email].name, email };
      this.balance = parseFloat(accs[email].balance ?? 1000);
      this.save();
      MModal.close();
      this.updateNavUser(); this.updateBalance();
      Toast.show('Welcome back, ' + this.user.name + '! ⚡', 'gold');
    });
    document.getElementById('register-form')?.addEventListener('submit', e => {
      e.preventDefault();
      const name  = document.getElementById('rg-name').value.trim();
      const email = document.getElementById('rg-email').value.trim();
      const pass  = document.getElementById('rg-pass').value;
      const dob   = document.getElementById('rg-dob').value;
      if (!name || !email || !pass || !dob) return Toast.show('Fill all fields', 'error');
      const age = (Date.now() - new Date(dob)) / (1000*60*60*24*365.25);
      if (age < 18) return Toast.show('Must be 18+ to register', 'error');
      const accs = JSON.parse(localStorage.getItem('bb2_accs') || '{}');
      if (accs[email]) return Toast.show('Email already registered', 'error');
      accs[email] = { name, pass, balance: 1000 };
      localStorage.setItem('bb2_accs', JSON.stringify(accs));
      this.user = { name, email }; this.balance = 1000;
      this.save(); MModal.close();
      this.updateNavUser(); this.updateBalance();
      Toast.show('Welcome to BetBlitz! €1000 free play added 🎉', 'gold');
    });
    document.getElementById('deposit-form')?.addEventListener('submit', e => {
      e.preventDefault();
      if (!this.user) return Toast.show('Please login first', 'error');
      const amt = parseFloat(document.getElementById('dep-amount').value);
      if (!amt || amt < 10) return Toast.show('Min deposit €10', 'error');
      this.balance += amt;
      this.save(); this.updateBalance(); MModal.close();
      Toast.show(`€${amt.toFixed(2)} added! 💰`, 'success');
    });
    document.querySelectorAll('.qd-btn').forEach(btn => {
      btn.addEventListener('click', () => document.getElementById('dep-amount').value = btn.dataset.amt);
    });
    document.getElementById('logout-btn')?.addEventListener('click', () => {
      this.user = null; this.save(); this.updateNavUser();
      Toast.show('Logged out', 'info'); this.navigate('home');
    });
    document.getElementById('sw-reg')?.addEventListener('click', e => { e.preventDefault(); MModal.open('register'); });
    document.getElementById('sw-log')?.addEventListener('click', e => { e.preventDefault(); MModal.open('login'); });
  },

  /* ── Matches / API-Football ── */
  async loadMatches(page) {
    const container = document.getElementById('matches-list');
    if (!container) return;
    this.setApiStatus('loading');
    container.innerHTML = this.skeletonHTML(5);
    if (CONFIG.USE_LIVE_API) {
      await this.fetchFromAPIFootball(container, page);
    } else {
      await new Promise(r => setTimeout(r, 600));
      this.matches = this.getSimulatedMatches(page);
      this.renderMatchList(container);
      this.setApiStatus('ok', 'Demo data — set USE_LIVE_API: true for live matches');
    }
  },

  async fetchFromAPIFootball(container, page) {
    try {
      // Try live matches first
      const liveRes = await fetch(`${CONFIG.API_BASE}/fixtures?live=all`, {
        headers: { 'x-apisports-key': CONFIG.API_KEY }
      });
      const liveData = await liveRes.json();
      const liveFixtures = liveData.response || [];

      // Also fetch upcoming matches for today
      const today = new Date().toISOString().slice(0, 10);
      const upcomingRes = await fetch(`${CONFIG.API_BASE}/fixtures?date=${today}`, {
        headers: { 'x-apisports-key': CONFIG.API_KEY }
      });
      const upcomingData = await upcomingRes.json();
      const upcomingFixtures = (upcomingData.response || []).slice(0, 20);

      // Merge, deduplicate, live first
      const liveIds = new Set(liveFixtures.map(f => f.fixture.id));
      const allFixtures = [
        ...liveFixtures,
        ...upcomingFixtures.filter(f => !liveIds.has(f.fixture.id))
      ];

      if (!allFixtures.length) throw new Error('No fixtures returned');

      this.matches = allFixtures.slice(0, 15).map(f => {
        const fix = f.fixture;
        const teams = f.teams;
        const goals = f.goals;
        const league = f.league;
        const isLive = ['1H','2H','HT','ET','P'].includes(fix.status.short);
        const minute = f.fixture.status.elapsed;
        return {
          id: String(fix.id),
          sport: 'football',
          league: league.name,
          leagueFlag: this.leagueFlag(league.id),
          home: teams.home.name,
          away: teams.away.name,
          homeLogo: teams.home.logo,
          awayLogo: teams.away.logo,
          homeFlag: '',
          awayFlag: '',
          time: isLive ? 'LIVE' : new Date(fix.date).toLocaleString('en-GB',{weekday:'short',hour:'2-digit',minute:'2-digit'}),
          live: isLive,
          score: isLive ? `${goals.home ?? 0}-${goals.away ?? 0}` : null,
          minute: minute,
          markets: 24,
          odds: this.generateRealisticOdds()
        };
      });

      // Filter by sport tab
      if (this.sport !== 'all' && this.sport !== 'football') {
        this.matches = this.getSimulatedMatches(page);
      }

      this.renderMatchList(container);
      const liveCount = this.matches.filter(m => m.live).length;
      this.setApiStatus('ok', `API-Football live — ${liveCount} live, ${this.matches.length} total`);
    } catch(err) {
      console.error('API-Football error:', err);
      this.matches = this.getSimulatedMatches(page);
      this.renderMatchList(container);
      this.setApiStatus('error', 'API error — showing demo data (' + err.message + ')');
    }
  },

  leagueFlag(leagueId) {
    const flags = {
      39: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', 140: '🇪🇸', 135: '🇮🇹', 78: '🇩🇪',
      61: '🇫🇷', 2: '🌟', 3: '🌟', 383: '🇽🇰'
    };
    return flags[leagueId] || '⚽';
  },

  generateRealisticOdds() {
    const base = 1.3 + Math.random() * 2.5;
    const home = parseFloat(base.toFixed(2));
    const away = parseFloat((base * (0.7 + Math.random() * 0.8)).toFixed(2));
    const draw = parseFloat((2.8 + Math.random() * 1.2).toFixed(2));
    return { home, draw, away };
  },

  sportEmoji(s) {
    return { football:'⚽', basketball:'🏀', tennis:'🎾', mma:'🥊', all:'🏆' }[s] || '🏆';
  },

  renderMatchList(container) {
    if (!this.matches.length) {
      container.innerHTML = `<div style="text-align:center;padding:40px;color:var(--text-3)">No matches found.</div>`;
      return;
    }
    container.innerHTML = this.matches.map(m => this.matchRowHTML(m)).join('');
  },

  matchRowHTML(m) {
    const sel = s => this.slip.some(b => b.matchId === m.id && b.sel === s) ? 'active' : '';
    const liveTag = m.live
      ? `<div class="match-row__live-badge"><div class="nav__live-dot"></div> LIVE ${m.minute||''}'</div>`
      : `<span>${m.time}</span>`;
    return `
    <div class="match-row">
      <div class="match-row__info">
        <div class="match-row__meta">
          <span>${m.leagueFlag} ${m.league}</span>
          ${liveTag}
        </div>
        <div class="match-row__teams">
          <div class="match-row__team">
            ${m.homeLogo ? `<img src="${m.homeLogo}" style="width:16px;height:16px;object-fit:contain" onerror="this.style.display='none'">` : `<span>${m.homeFlag}</span>`}
            <span class="match-row__team-name">${m.home}</span>
            ${m.live ? `<span class="match-row__team-score">${m.score?.split('-')[0]??0}</span>` : ''}
          </div>
          <div class="match-row__team">
            ${m.awayLogo ? `<img src="${m.awayLogo}" style="width:16px;height:16px;object-fit:contain" onerror="this.style.display='none'">` : `<span>${m.awayFlag}</span>`}
            <span class="match-row__team-name">${m.away}</span>
            ${m.live ? `<span class="match-row__team-score">${m.score?.split('-')[1]??0}</span>` : ''}
          </div>
        </div>
      </div>
      <div>
        <div class="match-row__odds">
          <div class="odds-pill ${sel(m.home)}" id="op-${m.id}-h"
            data-match="${m.id}" data-sel="${m.home}" data-odds="${m.odds.home}"
            onclick="BB.toggleOdds('${m.id}','${m.home}',${m.odds.home},'${m.home} vs ${m.away}')">
            <div class="odds-pill__label">1</div>
            <div class="odds-pill__val" id="ov-${m.id}-h">${m.odds.home.toFixed(2)}</div>
          </div>
          ${m.odds.draw!=null ? `
          <div class="odds-pill ${sel('Draw')}" id="op-${m.id}-d"
            data-match="${m.id}" data-sel="Draw" data-odds="${m.odds.draw}"
            onclick="BB.toggleOdds('${m.id}','Draw',${m.odds.draw},'${m.home} vs ${m.away}')">
            <div class="odds-pill__label">X</div>
            <div class="odds-pill__val" id="ov-${m.id}-d">${m.odds.draw.toFixed(2)}</div>
          </div>` : ''}
          <div class="odds-pill ${sel(m.away)}" id="op-${m.id}-a"
            data-match="${m.id}" data-sel="${m.away}" data-odds="${m.odds.away}"
            onclick="BB.toggleOdds('${m.id}','${m.away}',${m.odds.away},'${m.home} vs ${m.away}')">
            <div class="odds-pill__label">2</div>
            <div class="odds-pill__val" id="ov-${m.id}-a">${m.odds.away.toFixed(2)}</div>
          </div>
        </div>
        <div class="match-row__more">+${m.markets} markets</div>
      </div>
    </div>`;
  },

  skeletonHTML(n) {
    return Array(n).fill(`
      <div class="match-row" style="opacity:0.4;pointer-events:none">
        <div class="match-row__info">
          <div style="height:10px;width:120px;background:var(--surface);border-radius:4px;margin-bottom:10px"></div>
          <div style="height:12px;width:180px;background:var(--surface);border-radius:4px;margin-bottom:6px"></div>
          <div style="height:12px;width:150px;background:var(--surface);border-radius:4px"></div>
        </div>
        <div class="match-row__odds">
          ${[1,2,3].map(()=>`<div class="odds-pill"><div style="height:24px;width:44px;background:var(--surface);border-radius:4px"></div></div>`).join('')}
        </div>
      </div>
    `).join('');
  },

  setApiStatus(status, msg) {
    this.apiStatus = status;
    const dot = document.getElementById('api-dot');
    const txt = document.getElementById('api-txt');
    if (dot) dot.className = 'api-dot ' + (status === 'ok' ? '' : status);
    if (txt) txt.textContent = msg || (status === 'ok' ? 'Odds live' : status === 'loading' ? 'Loading odds…' : 'Using demo data');
  },

  /* ── Bet Slip ── */
  setupSlip() {
    document.getElementById('slip-clear')?.addEventListener('click', () => { this.slip = []; this.renderSlip(); Toast.show('Slip cleared', 'info'); });
    document.getElementById('slip-place')?.addEventListener('click', () => this.placeBet());
    document.querySelectorAll('.slip-quick-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.slip-stake-input').forEach(inp => { inp.value = btn.dataset.amt; inp.dispatchEvent(new Event('input')); });
      });
    });
    document.getElementById('mob-slip-btn')?.addEventListener('click', () => {
      document.getElementById('slip-panel').classList.toggle('mob-open');
    });
  },
  toggleOdds(matchId, sel, odds, matchName) {
    if (!this.user) { MModal.open('login'); Toast.show('Login to bet', 'error'); return; }
    const idx = this.slip.findIndex(b => b.matchId === matchId && b.sel === sel);
    if (idx !== -1) {
      this.slip.splice(idx, 1);
      document.getElementById(`op-${matchId}-h`)?.classList.remove('active');
      document.getElementById(`op-${matchId}-d`)?.classList.remove('active');
      document.getElementById(`op-${matchId}-a`)?.classList.remove('active');
      this.renderSlip(); return;
    }
    // Remove other from same match
    this.slip = this.slip.filter(b => b.matchId !== matchId);
    ['h','d','a'].forEach(k => document.getElementById(`op-${matchId}-${k}`)?.classList.remove('active'));
    this.slip.push({ matchId, sel, odds, matchName, stake: '' });
    const key = sel === matchName.split(' vs ')[0] ? 'h' : sel === 'Draw' ? 'd' : 'a';
    document.getElementById(`op-${matchId}-${key}`)?.classList.add('active');
    this.renderSlip();
    Toast.show(sel + ' added', 'success');
  },
  renderSlip() {
    const body = document.getElementById('slip-body');
    const cnt  = document.getElementById('slip-cnt');
    const foot = document.getElementById('slip-foot');
    if (cnt) cnt.textContent = this.slip.length;
    if (!body) return;
    if (!this.slip.length) {
      body.innerHTML = `<div class="slip-empty"><div class="slip-empty-icon">🎫</div><p>Select odds from any match to add to your slip</p></div>`;
      if (foot) foot.style.display = 'none';
      return;
    }
    if (foot) foot.style.display = 'block';
    body.innerHTML = this.slip.map((b,i) => `
      <div class="slip-item">
        <div class="slip-item-top">
          <div>
            <div class="slip-item-match">${b.matchName}</div>
            <div class="slip-item-sel">${b.sel}</div>
          </div>
          <div style="display:flex;align-items:center;gap:8px">
            <div class="slip-item-odds">${b.odds.toFixed(2)}</div>
            <div class="slip-remove" onclick="BB.removeFromSlip(${i})">✕</div>
          </div>
        </div>
        <div class="slip-stake-row">
          <span class="slip-stake-label">€</span>
          <input class="slip-stake-input" type="number" min="0.5" step="0.5"
            placeholder="Stake" value="${b.stake}"
            oninput="BB.setStake(${i},this.value)">
        </div>
        <div class="slip-win">
          <span class="slip-win-label">Win:</span>
          <span class="slip-win-val" id="sw-${i}">${b.stake ? '€'+(b.stake*b.odds).toFixed(2) : '—'}</span>
        </div>
      </div>
    `).join('');
    this.calcSlipTotals();
  },
  removeFromSlip(i) {
    const b = this.slip[i];
    ['h','d','a'].forEach(k => document.getElementById(`op-${b.matchId}-${k}`)?.classList.remove('active'));
    this.slip.splice(i,1);
    this.renderSlip();
  },
  setStake(i, val) {
    this.slip[i].stake = val;
    const el = document.getElementById('sw-'+i);
    if (el) el.textContent = val ? '€'+(val*this.slip[i].odds).toFixed(2) : '—';
    this.calcSlipTotals();
  },
  calcSlipTotals() {
    const stake = this.slip.reduce((s,b) => s+(parseFloat(b.stake)||0),0);
    const win   = this.slip.reduce((s,b) => s+(parseFloat(b.stake)||0)*b.odds,0);
    const stEl = document.getElementById('st-stake');
    const wiEl = document.getElementById('st-win');
    if (stEl) stEl.textContent = '€'+stake.toFixed(2);
    if (wiEl) wiEl.textContent = '€'+win.toFixed(2);
  },
  placeBet() {
    if (!this.user) { MModal.open('login'); return; }
    const totalStake = this.slip.reduce((s,b) => s+(parseFloat(b.stake)||0),0);
    if (!totalStake) return Toast.show('Enter a stake amount', 'error');
    if (totalStake > this.balance) return Toast.show('Insufficient balance', 'error');
    if (this.slip.some(b => !b.stake)) return Toast.show('Enter stake for all selections', 'error');
    this.balance -= totalStake;
    const newBets = this.slip.map(b => ({
      id: Date.now()+Math.random(), match: b.matchName, sel: b.sel,
      odds: b.odds, stake: parseFloat(b.stake),
      win: parseFloat(b.stake)*b.odds, status: 'pending',
      date: new Date().toLocaleString(), resolveAt: Date.now()+6000+Math.random()*12000
    }));
    this.history.unshift(...newBets);
    this.slip = [];
    document.querySelectorAll('.odds-pill.active').forEach(p => p.classList.remove('active'));
    this.renderSlip(); this.save(); this.updateBalance();
    Toast.show(`Bet placed! €${totalStake.toFixed(2)} staked ✅`, 'success');
    newBets.forEach(b => setTimeout(() => this.settle(b.id), b.resolveAt-Date.now()));
  },
  settle(id) {
    const bet = this.history.find(b => b.id === id);
    if (!bet || bet.status !== 'pending') return;
    const won = Math.random() > 0.52;
    bet.status = won ? 'won' : 'lost';
    if (won) { this.balance += bet.win; this.updateBalance(); Toast.show(`🎉 Won! +€${bet.win.toFixed(2)} — ${bet.sel}`, 'gold'); }
    else Toast.show(`Lost — ${bet.sel}`, 'error');
    this.save();
    if (this.page === 'mybets') this.renderHistory();
  },

  /* ── Odds Fluctuation ── */
  startOddsFluctuation() {
    setInterval(() => {
      this.matches.forEach(m => {
        const flutter = v => Math.max(1.01, parseFloat((v+(Math.random()-0.5)*0.06).toFixed(2)));
        const oh = m.odds.home, oa = m.odds.away;
        m.odds.home = flutter(oh);
        m.odds.away = flutter(oa);
        if (m.odds.draw) m.odds.draw = flutter(m.odds.draw);
        // Update DOM
        const updEl = (elId, oldV, newV) => {
          const el = document.getElementById(elId);
          if (!el) return;
          el.textContent = newV.toFixed(2);
          const pill = el.closest('.odds-pill');
          if (pill && !pill.classList.contains('active')) {
            pill.classList.add(newV > oldV ? 'flash-up' : 'flash-down');
            setTimeout(() => pill.classList.remove('flash-up','flash-down'), 600);
          }
        };
        updEl(`ov-${m.id}-h`, oh, m.odds.home);
        updEl(`ov-${m.id}-a`, oa, m.odds.away);
        if (m.odds.draw) updEl(`ov-${m.id}-d`, m.odds.draw, m.odds.draw);
        // Live score updates
        if (m.live && Math.random() > 0.98) {
          const s = m.score.split('-').map(Number);
          Math.random()>0.5 ? s[0]++ : s[1]++;
          m.score = s.join('-');
          m.minute = Math.min(90,(m.minute||45)+Math.floor(Math.random()*2));
        }
      });
    }, 3500);
  },

  /* ── Live Ticker ── */
  renderTicker() {
    const el = document.getElementById('ticker-items');
    if (!el) return;
    const live = DEMO_MATCHES.filter(m => m.live);
    const doubled = [...live,...live];
    el.innerHTML = doubled.map(m => `
      <div class="ticker-item">
        <span class="ticker-teams">${m.home}</span>
        <span class="ticker-score">${m.score}</span>
        <span class="ticker-teams">${m.away}</span>
        <span class="ticker-min">${m.minute}'</span>
      </div>
    `).join('');
  },

  /* ── Casino ── */
  renderCasino() {
    const el = document.getElementById('casino-grid');
    if (!el) return;
    el.innerHTML = CASINO_GAMES.map(g => `
      <div class="casino-card" onclick="BB.openGame('${g.id}')">
        <div class="casino-card__art" style="background:${g.bg}">
          ${g.emoji}
          ${g.tag ? `<div class="casino-card__tag ${g.tagClass}">${g.tag}</div>` : ''}
        </div>
        <div class="casino-card__info">
          <div class="casino-card__name">${g.name}</div>
          <div class="casino-card__rtp">RTP ${g.rtp}%</div>
        </div>
      </div>
    `).join('');
  },
  openGame(id) {
    if (!this.user) { MModal.open('login'); Toast.show('Login to play', 'error'); return; }
    const g = CASINO_GAMES.find(x => x.id === id);
    if (!g) return;
    MModal.open('game');
    document.getElementById('game-title').textContent = `${g.emoji} ${g.name}`;
    const area = document.getElementById('game-area');
    if (g.type==='slots')     this.renderSlots(area, g);
    else if(g.type==='roulette') this.renderRoulette(area);
    else if(g.type==='blackjack') this.renderBlackjack(area);
    else if(g.type==='dice')  this.renderDice(area);
  },

  // Slots
  renderSlots(area) {
    const S = ['🍒','🍋','🍊','🍇','⭐','💎','7️⃣','🎰','🍀'];
    area.innerHTML = `
      <div style="text-align:center;padding:16px">
        <div style="display:flex;justify-content:center;gap:6px;margin-bottom:20px">
          ${[0,1,2].map(i=>`<div id="sr${i}" style="width:72px;height:72px;background:var(--bg-input);border:1px solid var(--border-2);border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:2.4rem;transition:all 0.3s">${S[Math.floor(Math.random()*S.length)]}</div>`).join('')}
        </div>
        <div style="display:flex;align-items:center;justify-content:center;gap:8px;margin-bottom:14px">
          <span style="color:var(--text-3);font-size:0.78rem">Bet €</span>
          <input id="sb" type="number" min="0.5" max="200" value="2" style="width:72px;background:var(--bg-input);border:1px solid var(--border-2);border-radius:6px;padding:5px 8px;color:var(--text);font-family:var(--font-mono);text-align:center;outline:none">
        </div>
        <button onclick="BB.spinSlots()" id="spin-btn" class="btn btn--accent btn--lg btn--full">🎰 SPIN</button>
        <div id="sres" style="margin-top:12px;font-size:0.875rem;font-weight:700;min-height:22px"></div>
      </div>`;
  },
  spinSlots() {
    const S = ['🍒','🍋','🍊','🍇','⭐','💎','7️⃣','🎰','🍀'];
    const bet = parseFloat(document.getElementById('sb')?.value||2);
    if (bet>this.balance) return Toast.show('Insufficient balance','error');
    const btn = document.getElementById('spin-btn');
    if(btn){btn.disabled=true;btn.textContent='Spinning…';}
    this.balance -= bet; this.updateBalance();
    let t=0;
    const iv = setInterval(()=>{
      t++;
      [0,1,2].forEach(i=>{const e=document.getElementById('sr'+i);if(e)e.textContent=S[Math.floor(Math.random()*S.length)];});
      if(t>=14){
        clearInterval(iv);
        const res=[0,1,2].map(i=>document.getElementById('sr'+i)?.textContent);
        const mults={'💎':50,'7️⃣':30,'⭐':20,'🎰':15,'🍀':12,'🍇':8,'🍊':6,'🍋':4,'🍒':3};
        let win=0;
        const rEl=document.getElementById('sres');
        if(res[0]===res[1]&&res[1]===res[2]){
          win=bet*(mults[res[0]]||5);
          this.balance+=win; this.updateBalance();
          if(rEl)rEl.innerHTML=`<span style="color:var(--gold)">🎉 JACKPOT! +€${win.toFixed(2)}</span>`;
          Toast.show('JACKPOT! €'+win.toFixed(2),'gold');
        } else if(res[0]===res[1]||res[1]===res[2]||res[0]===res[2]){
          win=bet*2; this.balance+=win; this.updateBalance();
          if(rEl)rEl.innerHTML=`<span style="color:var(--accent)">Two of a kind! +€${win.toFixed(2)}</span>`;
        } else {
          if(rEl)rEl.innerHTML=`<span style="color:var(--red)">No match</span>`;
        }
        if(btn){btn.disabled=false;btn.textContent='🎰 SPIN';}
        this.save();
      }
    },75);
  },

  // Roulette
  renderRoulette(area) {
    area.innerHTML=`
      <div style="text-align:center;padding:16px">
        <div id="rw" style="width:100px;height:100px;border-radius:50%;background:conic-gradient(#c0392b 0 10deg,#1a2c38 10deg 20deg,#c0392b 20deg 30deg,#1a2c38 30deg 40deg,#c0392b 40deg 50deg,#1a2c38 50deg 60deg,#c0392b 60deg 70deg,#1a2c38 70deg 80deg,#c0392b 80deg 90deg,#1a2c38 90deg 100deg,#c0392b 100deg 110deg,#1a2c38 110deg 120deg,#c0392b 120deg 130deg,#1a2c38 130deg 140deg,#c0392b 140deg 150deg,#1a2c38 150deg 160deg,#c0392b 160deg 170deg,#1a2c38 170deg 180deg,#c0392b 180deg 190deg,#1a2c38 190deg 200deg,#27ae60 200deg 210deg,#c0392b 210deg 220deg,#1a2c38 220deg 360deg);border:3px solid var(--accent);margin:0 auto 14px;display:flex;align-items:center;justify-content:center;font-size:1.4rem;font-weight:900;color:var(--accent)">🎡</div>
        <div id="rn" style="font-family:var(--font-mono);font-size:2rem;font-weight:800;margin-bottom:14px;min-height:44px"></div>
        <div style="display:flex;gap:6px;justify-content:center;margin-bottom:12px;flex-wrap:wrap">
          <button onclick="BB.betRoulette('red',1.9)" style="padding:8px 16px;background:#c0392b;color:#fff;border-radius:6px;font-weight:700;font-size:0.82rem">🔴 Red 1.9x</button>
          <button onclick="BB.betRoulette('black',1.9)" style="padding:8px 16px;background:#243545;color:#fff;border-radius:6px;font-weight:700;font-size:0.82rem;border:1px solid var(--border-2)">⚫ Black 1.9x</button>
          <button onclick="BB.betRoulette('zero',14)" style="padding:8px 16px;background:#27ae60;color:#fff;border-radius:6px;font-weight:700;font-size:0.82rem">🟢 Zero 14x</button>
        </div>
        <div style="display:flex;align-items:center;justify-content:center;gap:8px;margin-bottom:8px">
          <span style="color:var(--text-3);font-size:0.78rem">€</span>
          <input id="rb" type="number" min="0.5" value="5" style="width:72px;background:var(--bg-input);border:1px solid var(--border-2);border-radius:6px;padding:5px 8px;color:var(--text);font-family:var(--font-mono);text-align:center;outline:none">
        </div>
        <div id="rres" style="font-size:0.875rem;font-weight:700;min-height:22px"></div>
      </div>`;
  },
  betRoulette(choice, mult) {
    const bet=parseFloat(document.getElementById('rb')?.value||5);
    if(bet>this.balance)return Toast.show('Insufficient balance','error');
    this.balance-=bet; this.updateBalance();
    const wheel=document.getElementById('rw');
    let deg=0;
    const iv=setInterval(()=>{deg+=18;if(wheel)wheel.style.transform=`rotate(${deg}deg)`;},25);
    setTimeout(()=>{
      clearInterval(iv);
      const reds=[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36];
      const num=Math.floor(Math.random()*37);
      const result=num===0?'zero':reds.includes(num)?'red':'black';
      const rn=document.getElementById('rn');
      const clr={red:'#c0392b',black:'var(--text)',zero:'#27ae60'};
      if(rn)rn.innerHTML=`<span style="color:${clr[result]}">${num}</span>`;
      const rres=document.getElementById('rres');
      if(result===choice){
        const win=bet*mult; this.balance+=win; this.updateBalance();
        if(rres)rres.innerHTML=`<span style="color:var(--accent)">Won €${win.toFixed(2)}! 🎉</span>`;
        Toast.show(`Roulette: +€${win.toFixed(2)}!`,'gold');
      } else {
        if(rres)rres.innerHTML=`<span style="color:var(--red)">Lost €${bet.toFixed(2)}</span>`;
      }
      this.save();
    },2000);
  },

  // Blackjack
  renderBlackjack(area) {
    area.innerHTML=`
      <div style="padding:14px;text-align:center">
        <div style="display:flex;justify-content:space-around;margin-bottom:14px;flex-wrap:wrap;gap:12px">
          <div><div style="font-size:0.65rem;color:var(--text-3);text-transform:uppercase;letter-spacing:0.08em;margin-bottom:6px">Dealer</div><div id="dc" style="display:flex;gap:4px;justify-content:center;min-height:60px;align-items:center"></div></div>
          <div><div style="font-size:0.65rem;color:var(--text-3);text-transform:uppercase;letter-spacing:0.08em;margin-bottom:6px">You</div><div id="pc" style="display:flex;gap:4px;justify-content:center;min-height:60px;align-items:center"></div></div>
        </div>
        <div id="bjs" style="font-family:var(--font-mono);margin-bottom:12px;font-size:0.875rem;min-height:20px"></div>
        <div style="display:flex;align-items:center;justify-content:center;gap:8px;margin-bottom:12px">
          <span style="color:var(--text-3);font-size:0.78rem">€</span>
          <input id="bjb" type="number" min="1" value="10" style="width:72px;background:var(--bg-input);border:1px solid var(--border-2);border-radius:6px;padding:5px 8px;color:var(--text);font-family:var(--font-mono);text-align:center;outline:none">
        </div>
        <div id="bja" style="display:flex;gap:8px;justify-content:center">
          <button onclick="BB.bjDeal()" class="btn btn--accent">🃏 Deal</button>
        </div>
        <div id="bjr" style="margin-top:10px;font-weight:700;font-size:0.875rem;min-height:20px"></div>
      </div>`;
  },
  bjCard(){ const d=['A','2','3','4','5','6','7','8','9','10','J','Q','K'],s=['♠','♥','♦','♣'];return d[Math.floor(Math.random()*d.length)]+s[Math.floor(Math.random()*4)]; },
  bjVal(c){ const v=c.replace(/[♠♥♦♣]/,'');return isNaN(v)?(v==='A'?11:10):parseInt(v); },
  bjSum(cards){ return cards.reduce((s,c)=>s+this.bjVal(c),0); },
  bjRender(c){ return `<div style="background:#fff;color:${c.includes('♥')||c.includes('♦')?'#c0392b':'#1a2c38'};border-radius:6px;padding:7px 9px;font-size:0.9rem;font-weight:800;border:1px solid #ddd;min-width:36px;text-align:center">${c}</div>`; },
  bjDeal(){
    const bet=parseFloat(document.getElementById('bjb')?.value||10);
    if(bet>this.balance)return Toast.show('Insufficient balance','error');
    this.balance-=bet; this.updateBalance();
    const p=[this.bjCard(),this.bjCard()],d=[this.bjCard(),this.bjCard()];
    document.getElementById('pc').innerHTML=p.map(c=>this.bjRender(c)).join('');
    document.getElementById('dc').innerHTML=this.bjRender(d[0])+`<div style="background:var(--surface-2);border-radius:6px;padding:7px 9px;font-size:0.9rem;font-weight:800;border:1px solid var(--border-2);min-width:36px;text-align:center">🂠</div>`;
    document.getElementById('bjs').textContent=`Your hand: ${this.bjSum(p)}`;
    document.getElementById('bjr').innerHTML='';
    const acts=document.getElementById('bja');
    acts.innerHTML=`<button onclick="BB.bjHit(${JSON.stringify(p)},${JSON.stringify(d)},${bet})" class="btn btn--accent btn--sm">Hit</button><button onclick="BB.bjStand(${JSON.stringify(p)},${JSON.stringify(d)},${bet})" class="btn btn--surface btn--sm">Stand</button>`;
  },
  bjHit(p,d,bet){
    p.push(this.bjCard());
    const sum=this.bjSum(p);
    document.getElementById('pc').innerHTML=p.map(c=>this.bjRender(c)).join('');
    document.getElementById('bjs').textContent=`Your hand: ${sum}`;
    if(sum>21){
      document.getElementById('bjr').innerHTML=`<span style="color:var(--red)">Bust! Lost €${bet.toFixed(2)}</span>`;
      document.getElementById('bja').innerHTML=`<button onclick="BB.bjDeal()" class="btn btn--accent">Deal Again</button>`;
      this.save();
    } else {
      document.getElementById('bja').innerHTML=`<button onclick="BB.bjHit(${JSON.stringify(p)},${JSON.stringify(d)},${bet})" class="btn btn--accent btn--sm">Hit</button><button onclick="BB.bjStand(${JSON.stringify(p)},${JSON.stringify(d)},${bet})" class="btn btn--surface btn--sm">Stand</button>`;
    }
  },
  bjStand(p,d,bet){
    while(this.bjSum(d)<17)d.push(this.bjCard());
    const ps=this.bjSum(p),ds=this.bjSum(d);
    document.getElementById('dc').innerHTML=d.map(c=>this.bjRender(c)).join('');
    const r=document.getElementById('bjr');
    if(ds>21||ps>ds){
      const win=bet*2; this.balance+=win; this.updateBalance();
      r.innerHTML=`<span style="color:var(--accent)">You win! +€${win.toFixed(2)} 🎉</span>`;
      Toast.show(`Blackjack: +€${win.toFixed(2)}`,'gold');
    } else if(ps===ds){
      this.balance+=bet; this.updateBalance();
      r.innerHTML=`<span style="color:var(--text-2)">Push — returned</span>`;
    } else {
      r.innerHTML=`<span style="color:var(--red)">Dealer wins. Lost €${bet.toFixed(2)}</span>`;
    }
    document.getElementById('bja').innerHTML=`<button onclick="BB.bjDeal()" class="btn btn--accent">Deal Again</button>`;
    this.save();
  },

  // Dice
  renderDice(area){
    area.innerHTML=`
      <div style="text-align:center;padding:16px">
        <div id="dd" style="font-size:5rem;margin-bottom:16px;min-height:80px">🎲</div>
        <p style="color:var(--text-3);font-size:0.78rem;margin-bottom:14px">Guess over or under 3.5 — win 1.9x</p>
        <div style="display:flex;align-items:center;justify-content:center;gap:8px;margin-bottom:14px">
          <span style="color:var(--text-3);font-size:0.78rem">€</span>
          <input id="db" type="number" min="0.5" value="5" style="width:72px;background:var(--bg-input);border:1px solid var(--border-2);border-radius:6px;padding:5px 8px;color:var(--text);font-family:var(--font-mono);text-align:center;outline:none">
        </div>
        <div style="display:flex;gap:8px;justify-content:center">
          <button onclick="BB.rollDice('over')" class="btn btn--accent">Over 3.5 ↑</button>
          <button onclick="BB.rollDice('under')" class="btn btn--surface">Under 3.5 ↓</button>
        </div>
        <div id="dr" style="margin-top:12px;font-weight:700;font-size:0.875rem;min-height:22px"></div>
      </div>`;
  },
  rollDice(ch){
    const bet=parseFloat(document.getElementById('db')?.value||5);
    if(bet>this.balance)return Toast.show('Insufficient balance','error');
    this.balance-=bet; this.updateBalance();
    const dice=['⚀','⚁','⚂','⚃','⚄','⚅'];
    const el=document.getElementById('dd');
    let t=0;
    const iv=setInterval(()=>{t++;if(el)el.textContent=dice[Math.floor(Math.random()*6)];if(t>=12){
      clearInterval(iv);
      const roll=Math.floor(Math.random()*6)+1;
      if(el)el.textContent=dice[roll-1];
      const won=ch==='over'?roll>3:roll<=3;
      const r=document.getElementById('dr');
      if(won){const win=bet*1.9;this.balance+=win;this.updateBalance();if(r)r.innerHTML=`<span style="color:var(--accent)">Rolled ${roll}! Won €${win.toFixed(2)} 🎉</span>`;Toast.show(`Dice: +€${win.toFixed(2)}`,'gold');}
      else{if(r)r.innerHTML=`<span style="color:var(--red)">Rolled ${roll}. Lost €${bet.toFixed(2)}</span>`;}
      this.save();
    }},75);
  },

  /* ── History ── */
  renderHistory(){
    const el=document.getElementById('history-container');
    if(!el)return;
    if(!this.user){el.innerHTML='<div style="text-align:center;padding:40px;color:var(--text-3)">Please login to view bets.</div>';return;}
    if(!this.history.length){el.innerHTML='<div style="text-align:center;padding:40px;color:var(--text-3)">No bets yet.</div>';return;}
    el.innerHTML=`<div class="bets-wrap"><table class="bets-tbl"><thead><tr><th>Match</th><th>Selection</th><th>Odds</th><th>Stake</th><th>Win</th><th>Status</th><th>Date</th></tr></thead><tbody>
    ${this.history.map(b=>`<tr>
      <td style="max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${b.match}</td>
      <td style="font-weight:600">${b.sel}</td>
      <td style="font-family:var(--font-mono);color:var(--accent)">${b.odds.toFixed(2)}</td>
      <td style="font-family:var(--font-mono)">€${b.stake.toFixed(2)}</td>
      <td style="font-family:var(--font-mono);color:var(--accent)">€${b.win.toFixed(2)}</td>
      <td><span class="status-badge ${b.status}">${b.status==='won'?'✅ Won':b.status==='lost'?'❌ Lost':'⏳ Pending'}</span></td>
      <td style="color:var(--text-3);font-size:0.72rem">${b.date}</td>
    </tr>`).join('')}
    </tbody></table></div>`;
  },

  /* ── Account ── */
  renderAccount(){
    if(!this.user)return;
    const won=this.history.filter(b=>b.status==='won').reduce((s,b)=>s+b.win,0);
    const lost=this.history.filter(b=>b.status==='lost').reduce((s,b)=>s+b.stake,0);
    el('acc-name').textContent=this.user.name;
    el('acc-email').textContent=this.user.email;
    el('acc-bal').textContent='€'+this.balance.toFixed(2);
    el('acc-won').textContent='€'+won.toFixed(2);
    el('acc-lost').textContent='€'+lost.toFixed(2);
    el('acc-bets').textContent=this.history.length;
    el('acc-av').textContent=this.user.name[0].toUpperCase();
  },

  /* ── Simulated matches ── */
  getSimulatedMatches(page) {
    let data = page==='live' ? DEMO_MATCHES.filter(m=>m.live) : DEMO_MATCHES;
    if (this.sport!=='all') data = data.filter(m=>m.sport===this.sport);
    return data;
  }
};

const el = id => document.getElementById(id);

/* ─── Modal helper ─── */
const MModal = {
  open(n){ document.querySelectorAll('.modal-bg').forEach(m=>m.classList.remove('open')); document.getElementById('modal-'+n)?.classList.add('open'); },
  close(){ document.querySelectorAll('.modal-bg').forEach(m=>m.classList.remove('open')); },
  init(){
    document.querySelectorAll('.modal-bg').forEach(b=>b.addEventListener('click',e=>{if(e.target===b)MModal.close();}));
    document.querySelectorAll('.modal-close').forEach(b=>b.addEventListener('click',MModal.close));
    document.addEventListener('keydown',e=>{if(e.key==='Escape')MModal.close();});
  }
};

/* ─── Toast ─── */
const Toast = {
  show(msg,type='info',dur=3200){
    const icons={success:'✅',error:'❌',gold:'⭐',info:'ℹ️'};
    const c=document.getElementById('toasts');if(!c)return;
    const t=document.createElement('div');t.className=`t ${type}`;
    t.innerHTML=`<span>${icons[type]||'ℹ️'}</span><span>${msg}</span>`;
    c.appendChild(t);
    setTimeout(()=>{t.classList.add('out');setTimeout(()=>t.remove(),250);},dur);
  }
};

/* ─── Demo data ─── */
const DEMO_MATCHES = [
  {id:'f1',sport:'football',league:'Premier League',leagueFlag:'🏴󠁧󠁢󠁥󠁮󠁧󠁿',home:'Man City',away:'Arsenal',homeFlag:'🔵',awayFlag:'🔴',time:'Today 20:45',live:true,score:'1-1',minute:67,markets:48,odds:{home:1.85,draw:3.60,away:4.20}},
  {id:'f2',sport:'football',league:'La Liga',leagueFlag:'🇪🇸',home:'Real Madrid',away:'Barcelona',homeFlag:'⚪',awayFlag:'🔴',time:'Today 21:00',live:true,score:'2-0',minute:78,markets:52,odds:{home:2.10,draw:3.40,away:3.30}},
  {id:'f3',sport:'football',league:'Champions League',leagueFlag:'🌟',home:'Bayern',away:'PSG',homeFlag:'🔴',awayFlag:'🔵',time:'Tomorrow 20:00',live:false,markets:60,odds:{home:1.95,draw:3.70,away:3.80}},
  {id:'f4',sport:'football',league:'Serie A',leagueFlag:'🇮🇹',home:'Inter',away:'Juventus',homeFlag:'⚫',awayFlag:'⚪',time:'Sat 18:00',live:false,markets:44,odds:{home:2.30,draw:3.20,away:3.10}},
  {id:'f5',sport:'football',league:'Kosovo SL',leagueFlag:'🇽🇰',home:'FC Prishtina',away:'Gjilani',homeFlag:'🔵',awayFlag:'🟡',time:'Sun 16:00',live:false,markets:22,odds:{home:1.75,draw:3.50,away:4.80}},
  {id:'f6',sport:'football',league:'Bundesliga',leagueFlag:'🇩🇪',home:'Dortmund',away:'Leverkusen',homeFlag:'🟡',awayFlag:'⚫',time:'Sat 15:30',live:false,markets:38,odds:{home:2.50,draw:3.30,away:2.80}},
  {id:'b1',sport:'basketball',league:'NBA',leagueFlag:'🇺🇸',home:'Lakers',away:'Celtics',homeFlag:'🟣',awayFlag:'🟢',time:'Today 01:30',live:true,score:'87-92',minute:38,markets:30,odds:{home:2.10,away:1.75}},
  {id:'b2',sport:'basketball',league:'NBA',leagueFlag:'🇺🇸',home:'Warriors',away:'Bulls',homeFlag:'💛',awayFlag:'🔴',time:'Tomorrow 02:00',live:false,markets:28,odds:{home:1.60,away:2.40}},
  {id:'t1',sport:'tennis',league:'ATP Masters',leagueFlag:'🎾',home:'Djokovic',away:'Alcaraz',homeFlag:'🇷🇸',awayFlag:'🇪🇸',time:'Today 14:00',live:true,score:'6-4, 3-2',minute:45,markets:20,odds:{home:1.70,away:2.20}},
  {id:'t2',sport:'tennis',league:'WTA Finals',leagueFlag:'🎾',home:'Swiatek',away:'Sabalenka',homeFlag:'🇵🇱',awayFlag:'🇧🇾',time:'Sat 13:00',live:false,markets:18,odds:{home:1.90,away:1.95}},
  {id:'m1',sport:'mma',league:'UFC 300',leagueFlag:'🥊',home:'Pereira',away:'Hill',homeFlag:'🇧🇷',awayFlag:'🇺🇸',time:'Sat 03:00',live:false,markets:15,odds:{home:1.65,away:2.30}},
];

const CASINO_GAMES = [
  {id:'s1',name:'Lucky 7s',emoji:'🎰',bg:'linear-gradient(135deg,#0d1a2e,#1a0d2e)',rtp:96.5,tag:'HOT',tagClass:'hot',type:'slots'},
  {id:'rl',name:'Roulette',emoji:'🎡',bg:'linear-gradient(135deg,#0d2e0d,#0d1a0d)',rtp:97.3,tag:null,type:'roulette'},
  {id:'bj',name:'Blackjack',emoji:'🃏',bg:'linear-gradient(135deg,#0d1a2e,#2e0d0d)',rtp:99.5,tag:'NEW',tagClass:'new',type:'blackjack'},
  {id:'dc',name:'Hi-Lo Dice',emoji:'🎲',bg:'linear-gradient(135deg,#2e1a0d,#0d2e1a)',rtp:98.0,tag:null,type:'dice'},
  {id:'s2',name:'Fruit Party',emoji:'🍒',bg:'linear-gradient(135deg,#2e1a0d,#0d2e0d)',rtp:95.8,tag:null,type:'slots'},
  {id:'s3',name:'Diamond Rush',emoji:'💎',bg:'linear-gradient(135deg,#0d2e2e,#0d0d2e)',rtp:96.1,tag:'HOT',tagClass:'hot',type:'slots'},
  {id:'s4',name:'Mega Jackpot',emoji:'🤑',bg:'linear-gradient(135deg,#2e2e0d,#2e0d0d)',rtp:88.1,tag:'JP',tagClass:'jp',type:'slots'},
  {id:'s5',name:'Book of Gold',emoji:'📖',bg:'linear-gradient(135deg,#1a2e0d,#0d1a2e)',rtp:94.3,tag:null,type:'slots'},
];

document.addEventListener('DOMContentLoaded', () => { MModal.init(); BB.init(); });