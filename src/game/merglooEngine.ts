type Mode = 'classic' | 'hard' | 'endless' | 'daily';
type Coord = [number, number];

interface Tile {
  id: number;
  v: number;
  born?: number;
}

interface GameConfig {
  mode: Mode;
  n: number;
  moves: number;
  goal: number;
  kinds: number;
  tier: string;
}

interface GameState extends GameConfig {
  score: number;
  total: number;
  combo: number;
  multi: number;
  multiOn: boolean;
  undo: number;
  g: (Tile | null)[][];
  hist: string[];
  chains: number;
  longest: number;
  high: number;
  t0: number;
  pz: number;
  pt: number;
  vals: number[];
  rng: () => number;
}

interface DayStats {
  games: number;
  chains: number;
  longest: number;
  stars: number;
  time: number;
  maxT: number;
}

interface DailyRecord {
  score: number;
  stars: number;
  win: boolean;
}

type Rating = 'Excellent' | 'Good' | 'Fair' | 'Bad';

interface RecentGame {
  m: Mode;
  n: number;
  s: number;
  st: number;
  r: Rating;
  t: number;
  d: string;
}

interface SettingsState {
  haptic: number;
  hints: number;
  aiHints: number;
  rm: number;
  hc: number;
  cb: number;
  lh: number;
}

interface SaveData {
  cl: Record<number, number>;
  hd: Record<number, number>;
  unl: number[];
  all: number;
  st: {
    games: number;
    wins: number;
    chains: number;
    longest: number;
    high: number;
    stars: number;
    best: number;
    time: number;
    endless: number;
    maxCombo: number;
  };
  days: Record<string, DayStats>;
  daily: Record<string, DailyRecord>;
  recent: RecentGame[];
  ach: Record<string, number>;
  set: SettingsState;
  tut: number;
}

type ToggleKey = keyof SettingsState | 'mus' | 'sfx';

interface MergolooAdsBridge {
  showRewarded?: (cb: () => void) => void;
}

interface MergolooPayBridge {
  buyAll?: (cb: () => void) => void;
}

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
    MergolooAds?: MergolooAdsBridge;
    MergolooPay?: MergolooPayBridge;
  }
}

const R = 7;
const C = 6;
const W = C + 0.5;
const SY = 0.866;
const H = 6 * SY + 1.1547;
const BASE: Record<number, string> = {
  2: '#ff9f1c',
  4: '#f2b705',
  8: '#3fc964',
  16: '#2ea8ff',
  32: '#ff5c8a',
  64: '#a066ff',
  128: '#18c7b5',
  256: '#ff6b4a',
  512: '#7c5cff',
  1024: '#ff4fd8',
};
const GL = ['●', '▲', '■', '◆', '★', '♥', '✚', '⬢'];
const FREE = 20;
const MAXL = 100;
const TIERS: [number, string][] = [
  [2, 'Easy'],
  [4, 'Normal'],
  [6, 'Tricky'],
  [12, 'Hard'],
  [24, 'Expert'],
  [40, 'Master'],
  [60, 'Legend'],
  [100, 'Mythic'],
];
const WORLDS = [
  'Cloud Meadow',
  'Candy Hills',
  'Starry Pond',
  'Moon Burrow',
  'Honey Grove',
  'Rainbow Peak',
  'Berry Bay',
  'Crystal Cave',
  'Snowy Nest',
  'Sunset Isle',
];

const LS = {
  get(k: string, d: string): string {
    try {
      return localStorage.getItem(k) ?? d;
    } catch {
      return d;
    }
  },
  set(k: string, v: string): void {
    try {
      localStorage.setItem(k, v);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  },
};

function col(v: number): string {
  return BASE[v] || `hsl(${(Math.log2(v) * 47) % 360} 80% 58%)`;
}

export function initMergloo(): () => void {
  const $ = (id: string): HTMLElement => {
    const el = document.getElementById(id);
    if (!el) {
      throw new Error(`Missing element #${id}`);
    }
    return el;
  };
  const $opt = (id: string): HTMLElement | null => document.getElementById(id);
  const $$ = (s: string): NodeListOf<HTMLElement> => document.querySelectorAll(s);

  const timers = new Set<number>();
  const intervals = new Set<number>();
  const addTimer = (fn: () => void, ms: number): number => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
    return id;
  };
  const addInterval = (fn: () => void, ms: number): number => {
    const id = window.setInterval(fn, ms);
    intervals.add(id);
    return id;
  };
  const clearManagedInterval = (id: number | undefined): void => {
    if (id !== undefined) {
      window.clearInterval(id);
      intervals.delete(id);
    }
  };

  /* ---------- sound: everything is synthesized, no files needed ---------- */
  const AU = {
    ctx: null as AudioContext | null,
    sfx: LS.get('mg_sfx', '1') === '1',
    mus: LS.get('mg_mus', '1') === '1',
    tm: null as number | null,
    step: 0,
    init() {
      if (!this.ctx) {
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtor) return;
        this.ctx = new AudioCtor();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    },
    tone(
      f: number,
      d = 0.15,
      type: OscillatorType = 'sine',
      v = 0.2,
      at = 0,
      sl = 1,
      music = false
    ) {
      const x = this.ctx;
      if (!x || (music ? !this.mus : !this.sfx)) return;
      const t = x.currentTime + at;
      const o = x.createOscillator();
      const g = x.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      if (sl !== 1) o.frequency.exponentialRampToValueAtTime(f * sl, t + d);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(g).connect(x.destination);
      o.start(t);
      o.stop(t + d + 0.05);
    },
    hz(s: number) {
      return 523.25 * Math.pow(2, s / 12);
    },
    click() {
      this.tone(620, 0.09, 'triangle', 0.22, 0, 1.6);
      this.tone(1000, 0.07, 'sine', 0.1, 0.03);
    },
    note(i: number) {
      const sc = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
      const f = this.hz(sc[Math.min(i, sc.length - 1)]);
      this.tone(f, 0.25, 'triangle', 0.22);
      this.tone(f * 2, 0.14, 'sine', 0.05);
    },
    back() {
      this.tone(330, 0.1, 'sine', 0.12, 0, 0.7);
    },
    merge(n: number) {
      [0, 4, 7, 12, 16]
        .slice(0, Math.min(5, n + 1))
        .forEach((s, i) => this.tone(this.hz(s), 0.3, 'triangle', 0.2, i * 0.06));
      this.tone(130, 0.22, 'sine', 0.35, 0, 0.5);
      this.tone(2093, 0.2, 'sine', 0.07, 0.18);
    },
    drop() {
      this.tone(280 + Math.random() * 120, 0.06, 'sine', 0.07);
    },
    hint() {
      this.tone(1568, 0.2, 'sine', 0.18);
      this.tone(2093, 0.3, 'sine', 0.16, 0.1);
    },
    undo() {
      this.tone(740, 0.28, 'triangle', 0.2, 0, 0.5);
    },
    win() {
      [0, 4, 7, 12, 16, 19, 24].forEach((s, i) =>
        this.tone(this.hz(s), 0.4, 'triangle', 0.22, i * 0.1)
      );
    },
    lose() {
      [7, 5, 3, 0].forEach((s, i) =>
        this.tone(this.hz(s - 12), 0.45, 'sine', 0.22, i * 0.22, 0.9)
      );
    },
    shuffle() {
      const x = this.ctx;
      if (!x || !this.sfx) return;
      const n = x.createBuffer(1, x.sampleRate * 0.4, x.sampleRate);
      const d = n.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      const s = x.createBufferSource();
      const f = x.createBiquadFilter();
      const g = x.createGain();
      s.buffer = n;
      f.type = 'bandpass';
      f.frequency.setValueAtTime(400, x.currentTime);
      f.frequency.exponentialRampToValueAtTime(3500, x.currentTime + 0.35);
      g.gain.value = 0.35;
      s.connect(f).connect(g).connect(x.destination);
      s.start();
    },
    startMusic() {
      this.init();
      if (!this.mus || this.tm || !this.ctx) return;
      const ch = [
        [0, 4, 7],
        [-3, 0, 4],
        [-7, -3, 0],
        [-5, -1, 2],
      ];
      const pent = [0, 2, 4, 7, 9];
      this.tm = window.setInterval(() => {
        const i = this.step++;
        const c = ch[(i >> 3) % 4];
        const f = (s: number) => 261.63 * Math.pow(2, s / 12);
        if (i % 8 === 0) this.tone(f(c[0] - 12), 1.4, 'sine', 0.1, 0, 1, true);
        this.tone(f(c[[0, 1, 2, 1, 0, 1, 2, 1][i % 8]] + 12), 0.5, 'triangle', 0.045, 0, 1, true);
        if (i % 2 === 0 && Math.random() < 0.55) {
          this.tone(f(pent[(Math.random() * 5) | 0] + 24), 0.6, 'sine', 0.04, 0.05, 1, true);
        }
      }, 380);
    },
    stopMusic() {
      if (this.tm !== null) {
        window.clearInterval(this.tm);
        this.tm = null;
      }
    },
    save() {
      LS.set('mg_sfx', this.sfx ? '1' : '0');
      LS.set('mg_mus', this.mus ? '1' : '0');
      syncSnd();
    },
    star(i: number) {
      this.tone(this.hz(7 + i * 4), 0.35, 'triangle', 0.25);
      this.tone(this.hz(19 + i * 4), 0.2, 'sine', 0.08, 0.05);
    },
    ach() {
      [0, 7, 12, 16].forEach((s, i) => this.tone(this.hz(s + 5), 0.3, 'triangle', 0.18, i * 0.07));
    },
  };

  function syncSnd() {
    $('bSnd').textContent = AU.sfx || AU.mus ? '🔊' : '🔇';
  }

  /* ---------- saved data & helpers ---------- */
  const DEF = (): SaveData => ({
    cl: {},
    hd: {},
    unl: [],
    all: 0,
    st: {
      games: 0,
      wins: 0,
      chains: 0,
      longest: 0,
      high: 2,
      stars: 0,
      best: 0,
      time: 0,
      endless: 0,
      maxCombo: 0,
    },
    days: {},
    daily: {},
    recent: [],
    ach: {},
    set: { haptic: 1, hints: 1, aiHints: 1, rm: 0, hc: 0, cb: 0, lh: 0 },
    tut: 0,
  });

  const D: SaveData = (() => {
    const d = DEF();
    try {
      const s = JSON.parse(LS.get('mg_save', '{}')) as Partial<SaveData>;
      for (const k of Object.keys(s) as (keyof SaveData)[]) {
        const val = s[k];
        if (val === undefined) continue;
        const cur = d[k];
        if (cur && typeof cur === 'object' && !Array.isArray(cur) && typeof val === 'object') {
          Object.assign(cur, val);
        } else {
          (d as Record<keyof SaveData, unknown>)[k] = val;
        }
      }
    } catch {
      // Ignore corrupt save
    }
    return d;
  })();

  const save = () => LS.set('mg_save', JSON.stringify(D));
  const dk = (d = new Date()) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const seedOf = () => +dk().replace(/-/g, '');
  const mulberry = (a: number) => () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const today = (): DayStats =>
    D.days[dk()] || (D.days[dk()] = { games: 0, chains: 0, longest: 0, stars: 0, time: 0, maxT: 0 });
  const vib = (ms: number) => D.set.haptic && navigator.vibrate && navigator.vibrate(ms);
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const prog = (m: Mode) => (m === 'hard' ? D.hd : D.cl);
  const unlocked = (n: number) => n <= FREE || !!D.all || D.unl.includes(n);
  const canPlay = (m: Mode, n: number) => n === 1 || !!prog(m)[n - 1];
  const curLevel = () => {
    for (let n = 1; n <= MAXL; n++) if (!D.cl[n]) return n;
    return MAXL;
  };

  let tt2: number | undefined;
  function toastMsg(m: string) {
    const t = $('toast');
    t.textContent = m;
    t.classList.add('show');
    if (tt2 !== undefined) window.clearTimeout(tt2);
    tt2 = addTimer(() => t.classList.remove('show'), 2600);
  }

  /* ---------- levels: 100 steps, steadily harder ---------- */
  function cfg(m: Mode, n: number): GameConfig {
    if (m === 'endless') return { mode: m, n: 0, moves: 12, goal: 0, kinds: 4, tier: 'Endless' };
    if (m === 'daily') {
      const s = seedOf();
      return { mode: m, n: 0, moves: 20, goal: 1500 + (s % 7) * 250, kinds: 4 + (s % 2), tier: 'Daily' };
    }
    const h = m === 'hard';
    const k = Math.min(h ? 7 : 6, (n <= 4 ? 3 : n <= 6 ? 4 : 4 + Math.floor((n - 7) / 20)) + (h ? 1 : 0));
    const tierFound = TIERS.find((t) => n <= t[0]);
    return {
      mode: m,
      n,
      kinds: k,
      tier: tierFound ? tierFound[1] : 'Mythic',
      moves: Math.max(h ? 12 : 15, 24 - ((n / 10) | 0) - (h ? 3 : 0)),
      goal: Math.round(((1000 + 160 * n + 2.2 * n * n) * (h ? 1.25 : 1)) / 50) * 50,
    };
  }

  let S: GameState;
  let nid = 1;
  let chain: Coord[] = [];
  let tapMode = false;
  let drag = false;
  let busy = false;
  let hintPath: Coord[] | null = null;
  const tiles: Record<number, HTMLElement> = {};

  const mk = (): Tile => ({ id: nid++, v: S.vals[(S.rng() * S.vals.length) | 0] });

  function start(m: Mode, n = 0) {
    $$('.ov').forEach((o) => o.classList.remove('show'));
    const c = cfg(m, n);
    S = Object.assign({}, c, {
      score: 0,
      total: c.moves,
      combo: 0,
      multi: 1,
      multiOn: false,
      undo: 3,
      g: [] as (Tile | null)[][],
      hist: [] as string[],
      chains: 0,
      longest: 0,
      high: 2,
      t0: Date.now(),
      pz: 0,
      pt: 0,
      vals: [2, 4, 8, 16, 32, 64, 128].slice(0, c.kinds),
      rng: m === 'daily' ? mulberry(seedOf()) : Math.random,
    });
    S.g = Array.from({ length: R }, () => Array.from({ length: C }, mk));
    chain = [];
    tapMode = false;
    hintPath = null;
    busy = false;
    ensureMoves(true);
    Object.keys(tiles).forEach((k) => {
      const id = Number(k);
      tiles[id].remove();
      delete tiles[id];
    });
    go('game');
    render(true);
    hud();
    say(
      m === 'daily'
        ? 'Same board for everyone today. Good luck!'
        : m === 'endless'
          ? 'Long chains give you extra moves!'
          : 'Link matching tiles to merge them!'
    );
    if (!D.tut) {
      D.tut = 1;
      save();
      A.info('how');
    }
  }

  function nbrs(r: number, c: number): Coord[] {
    const d: Coord[] =
      r & 1
        ? [
            [0, -1],
            [0, 1],
            [-1, 0],
            [-1, 1],
            [1, 0],
            [1, 1],
          ]
        : [
            [0, -1],
            [0, 1],
            [-1, -1],
            [-1, 0],
            [1, -1],
            [1, 0],
          ];
    return d
      .map(([a, b]): Coord => [r + a, c + b])
      .filter(([a, b]) => a >= 0 && a < R && b >= 0 && b < C);
  }

  const nb = (a: Coord | undefined, b: Coord | undefined) =>
    !!a && !!b && nbrs(a[0], a[1]).some((q) => q[0] === b[0] && q[1] === b[1]);

  function validPath(p: unknown, g = S.g): p is Coord[] {
    if (!Array.isArray(p) || p.length < 2) return false;
    const seen = new Set<number>();
    let v: number | null = null;
    for (let i = 0; i < p.length; i++) {
      const q = p[i];
      if (!Array.isArray(q) || q.length < 2) return false;
      const [r, c] = q as [number, number];
      if (!Number.isInteger(r) || !Number.isInteger(c)) return false;
      if (!(r >= 0 && r < R && c >= 0 && c < C) || !g[r][c] || seen.has(r * C + c)) return false;
      seen.add(r * C + c);
      const cell = g[r][c]!;
      if (v === null) v = cell.v;
      else if (cell.v !== v) return false;
      if (i && !nb(p[i - 1] as Coord, [r, c])) return false;
    }
    return true;
  }

  const result = (n: number, v: number) => v * Math.pow(2, Math.floor(Math.log2(n)));
  const score = (n: number, v: number) => result(n, v) * n * 2;

  function bestChain(): Coord[] | null {
    let best: Coord[] | null = null;
    let nodes = 0;
    const g = S.g;
    const dfs = (path: Coord[], seen: Set<number>, v: number) => {
      if (nodes++ > 4000) return;
      if (path.length >= 2 && (!best || path.length > best.length)) best = path.slice();
      const [r, c] = path[path.length - 1];
      for (const [a, b] of nbrs(r, c)) {
        const cell = g[a][b];
        if (seen.has(a * C + b) || !cell || cell.v !== v) continue;
        seen.add(a * C + b);
        path.push([a, b]);
        dfs(path, seen, v);
        path.pop();
        seen.delete(a * C + b);
      }
    };
    for (let r = 0; r < R; r++) {
      for (let c = 0; c < C; c++) {
        nodes = 0;
        const cell = g[r][c];
        if (cell) dfs([[r, c]], new Set([r * C + c]), cell.v);
      }
    }
    return best;
  }

  function hasMove(): boolean {
    for (let r = 0; r < R; r++) {
      for (let c = 0; c < C; c++) {
        const t = S.g[r][c];
        if (
          t &&
          nbrs(r, c).some(([a, b]) => {
            const adj = S.g[a][b];
            return adj && adj.v === t.v;
          })
        ) {
          return true;
        }
      }
    }
    return false;
  }

  function shuffle() {
    const f = S.g.flat();
    for (let i = f.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      [f[i], f[j]] = [f[j], f[i]];
    }
    f.forEach((t, i) => {
      S.g[(i / C) | 0][i % C] = t;
    });
  }

  function ensureMoves(silent = false) {
    let n = 0;
    while (!hasMove() && n++ < 50) shuffle();
    if (!silent && n) say('No moves left, so I shuffled the board!');
  }

  /* ---------- rendering & effects ---------- */
  const px = (r: number, c: number): [number, number] => [c + 0.5 + (r & 1 ? 0.5 : 0), r * SY + 0.5774];
  function pos(el: HTMLElement, r: number, c: number) {
    el.style.left = `${((c + (r & 1 ? 0.5 : 0)) / W) * 100}%`;
    el.style.top = `${((r * SY) / H) * 100}%`;
  }

  function render(fresh = false) {
    const b = $('board');
    const alive = new Set<number>();
    for (let r = 0; r < R; r++) {
      for (let c = 0; c < C; c++) {
        const t = S.g[r][c];
        if (!t) continue;
        alive.add(t.id);
        let el = tiles[t.id];
        if (!el) {
          el = document.createElement('div');
          el.className = 'tile';
          el.innerHTML =
            '<div><i class="fc"><b class="ey"></b><b class="ey"></b><b class="mo"></b></i><span class="nm"></span><em class="gl"></em></div>';
          el.style.setProperty('--bd', `${(Math.random() * 4).toFixed(1)}s`);
          tiles[t.id] = el;
          b.appendChild(el);
          if (t.born || fresh) pos(el, r, c);
          else {
            pos(el, r - R - 1, c);
            el.getBoundingClientRect();
          }
          if (t.born) {
            el.classList.add('born', 'wow');
            const tileEl = el;
            addTimer(() => tileEl.classList.remove('born', 'wow'), 700);
            delete t.born;
          }
        }
        el.style.setProperty('--c', col(t.v));
        el.dataset.d = String(t.v).length.toString();
        const nm = el.querySelector('.nm');
        const gl = el.querySelector('.gl');
        if (nm) nm.textContent = String(t.v);
        if (gl) gl.textContent = GL[(Math.log2(t.v) - 1) % GL.length];
        pos(el, r, c);
      }
    }
    for (const idStr of Object.keys(tiles)) {
      const id = Number(idStr);
      if (!alive.has(id)) {
        const e = tiles[id];
        delete tiles[id];
        e.classList.add('pop');
        addTimer(() => e.remove(), 240);
      }
    }
    mark();
  }

  function mark() {
    for (const idStr of Object.keys(tiles)) {
      tiles[Number(idStr)].classList.remove('sel', 'hint');
    }
    chain.forEach(([r, c]) => {
      const t = S.g[r][c];
      if (t && tiles[t.id]) tiles[t.id].classList.add('sel');
    });
    if (hintPath && !chain.length) {
      hintPath.forEach(([r, c]) => {
        const t = S.g[r][c];
        if (t && tiles[t.id]) tiles[t.id].classList.add('hint');
      });
    }
    $('pl').setAttribute('points', chain.map(([r, c]) => px(r, c).join(',')).join(' '));
    $('bChain').classList.toggle('on', tapMode);
    $('bChain').textContent = tapMode
      ? chain.length > 1
        ? `✔ Merge (${chain.length})`
        : 'Tap tiles…'
      : '🔗 Tap Link';
  }

  function hud() {
    const g = S.goal;
    const best = S.mode === 'endless' ? D.st.endless : D.st.best;
    const ref = g || Math.max(best, 500);
    $('lvl').textContent =
      S.mode === 'daily'
        ? 'Daily Challenge'
        : S.mode === 'endless'
          ? 'Endless'
          : (S.mode === 'hard' ? 'Hard ' : 'Level ') + S.n;
    $('lvlName').textContent = S.n
      ? `${WORLDS[((S.n - 1) / 10) | 0]} · ${S.tier}`
      : S.mode === 'daily'
        ? dk()
        : 'No goal, just fun';
    $('goal').textContent = g ? String(g) : '∞';
    $('score').textContent = String(S.score);
    $('moves').textContent = String(S.moves);
    $('combo').textContent = S.combo > 1 ? `×${S.combo}` : '—';
    $('fill').style.width = `${Math.min(100, (S.score / ref) * 100)}%`;
    $('barTxt').textContent = `${S.score} / ${g || `Best ${ref}`}`;
    $('bMulti').textContent = `✨ ×2 Multi: ${S.multi}`;
    $('bMulti').classList.toggle('on', S.multiOn);
    $('uc').textContent = `Undo ${S.undo}`;
    ($('bUndo') as HTMLButtonElement).disabled = !S.undo || !S.hist.length;
    $('best').textContent = `Best ${D.st.best}  ·  Highest tile ${D.st.high}`;
  }

  function say(m: string) {
    const tip = $('tip');
    tip.textContent = m;
    tip.animate([{ transform: 'scale(.9)' }, { transform: 'scale(1)' }], { duration: 200 });
    $('mas').animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.18) rotate(-6deg)' }, { transform: 'scale(1)' }],
      { duration: 380 }
    );
  }

  function fx(r: number, c: number, color: string, txt: string, n: number) {
    if (D.set.rm) return;
    const b = $('board');
    const [x, y] = px(r, c);
    const L = `${(x / W) * 100}%`;
    const T = `${(y / H) * 100}%`;
    const ctr = 'translate(-50%,-50%)';
    const add = (
      h: string,
      css: string,
      kf: Keyframe[],
      o: KeyframeAnimationOptions
    ) => {
      const e = document.createElement('div');
      e.className = 'fx';
      e.innerHTML = h;
      e.style.cssText += `left:${L};top:${T};${css}`;
      b.appendChild(e);
      e.animate(kf, o).onfinish = () => e.remove();
    };
    add(
      '',
      `width:60px;height:60px;border-radius:50%;border:5px solid ${color};z-index:5`,
      [
        { transform: `${ctr} scale(.3)`, opacity: 1 },
        { transform: `${ctr} scale(3.2)`, opacity: 0 },
      ],
      { duration: 520, easing: 'ease-out' }
    );
    const k = 8 + Math.min(n, 8) * 2;
    for (let i = 0; i < k; i++) {
      const a = (Math.PI * 2 * i) / k;
      const d = 40 + Math.random() * 60;
      add(
        i % 2 ? '✦' : '●',
        `color:${i % 3 ? color : '#fff'};font-size:${12 + Math.random() * 12}px`,
        [
          { transform: `${ctr} scale(1)`, opacity: 1 },
          {
            transform: `translate(calc(-50% + ${Math.cos(a) * d}px),calc(-50% + ${Math.sin(a) * d}px)) scale(.2) rotate(180deg)`,
            opacity: 0,
          },
        ],
        { duration: 700, easing: 'ease-out' }
      );
    }
    add(
      txt,
      'font-size:24px;color:#fff;text-shadow:0 3px 0 #5b34c9;z-index:7',
      [
        { transform: `${ctr} scale(.5)`, opacity: 1 },
        { transform: 'translate(-50%,-200%) scale(1.25)', opacity: 0 },
      ],
      { duration: 950, easing: 'ease-out' }
    );
    if (n >= 5) {
      b.animate(
        [
          { transform: 'translate(0,0)' },
          { transform: 'translate(-6px,3px)' },
          { transform: 'translate(6px,-3px)' },
          { transform: 'translate(0,0)' },
        ],
        { duration: 280 }
      );
    }
  }

  /* ---------- gameplay ---------- */
  function commit() {
    if (busy || chain.length < 2) {
      chain = [];
      mark();
      return;
    }
    busy = true;
    hintPath = null;
    S.hist.push(
      JSON.stringify({
        g: S.g,
        score: S.score,
        moves: S.moves,
        combo: S.combo,
        multi: S.multi,
        multiOn: S.multiOn,
      })
    );
    if (S.hist.length > 3) S.hist.shift();
    const ch = chain;
    const n = ch.length;
    const [lr, lc] = ch[n - 1];
    const v = S.g[lr][lc]!.v;
    const res = result(n, v);
    const rm = D.set.rm;
    chain = [];
    ch.slice(0, -1).forEach(([r, c]) => {
      const t = S.g[r][c];
      const e = t && tiles[t.id];
      if (e) {
        pos(e, lr, lc);
        e.classList.add('fly');
      }
    });
    mark();
    addTimer(() => {
      S.combo = n >= 3 ? S.combo + 1 : 0;
      let gain = score(n, v) * (1 + Math.max(0, S.combo - 1) * 0.25);
      if (S.multiOn) {
        gain *= 2;
        S.multiOn = false;
        S.multi = Math.max(0, S.multi - 1);
      }
      gain = Math.round(gain);
      S.score += gain;
      S.moves--;
      if (S.mode === 'endless') S.moves += n >= 7 ? 3 : n >= 5 ? 2 : n >= 3 ? 1 : 0;
      ch.slice(0, -1).forEach(([r, c]) => {
        S.g[r][c] = null;
      });
      S.g[lr][lc] = { id: nid++, v: res, born: 1 };
      S.chains++;
      S.longest = Math.max(S.longest, n);
      S.high = Math.max(S.high, res);
      const st = D.st;
      const dd = today();
      st.chains++;
      dd.chains++;
      st.longest = Math.max(st.longest, n);
      dd.longest = Math.max(dd.longest, n);
      st.high = Math.max(st.high, res);
      st.maxCombo = Math.max(st.maxCombo, S.combo);
      fx(lr, lc, col(res), `+${gain}`, n);
      AU.merge(n);
      vib(14);
      checkAch();
      save();
      say(
        S.combo > 1
          ? `Combo ×${S.combo}! 🔥`
          : n >= 6
            ? 'Amazing chain! 🌟'
            : n >= 4
              ? 'Great merge! ✨'
              : n >= 3
                ? 'Nice one!'
                : 'Good start, keep linking!'
      );
      render();
      hud();
      addTimer(() => {
        for (let c = 0; c < C; c++) {
          const k: Tile[] = [];
          for (let r = R - 1; r >= 0; r--) {
            const tile = S.g[r][c];
            if (tile) k.push(tile);
          }
          for (let r = R - 1, i = 0; r >= 0; r--, i++) {
            S.g[r][c] = i < k.length ? k[i] : mk();
          }
        }
        render();
        AU.drop();
        addTimer(() => {
          ensureMoves();
          render();
          busy = false;
          hud();
          check();
        }, rm ? 0 : 340);
      }, rm ? 0 : 260);
    }, rm ? 0 : 230);
  }

  function check() {
    if (S.goal && S.score >= S.goal) {
      finish(true);
      return;
    }
    if (S.moves <= 0) finish(!S.goal);
  }

  function finish(win: boolean) {
    busy = true;
    const t = Math.max(1, Math.round((Date.now() - S.t0 - S.pz) / 1000));
    const ratio = S.moves / S.total;
    const g = !!S.goal;
    const bonus = win && g ? S.moves * 30 : 0;
    const fin = S.score + bonus;
    const stars = win && g ? (ratio >= 0.35 ? 3 : ratio >= 0.15 ? 2 : 1) : 0;
    const rate: Rating = g
      ? !win
        ? 'Bad'
        : stars > 2
          ? 'Excellent'
          : stars > 1
            ? 'Good'
            : 'Fair'
      : fin >= 3000
        ? 'Excellent'
        : fin >= 1500
          ? 'Good'
          : fin >= 600
            ? 'Fair'
            : 'Bad';
    if (win) AU.win();
    else AU.lose();
    const st = D.st;
    const pr = prog(S.mode);
    const old = pr[S.n] || 0;
    const gain = S.n ? Math.max(0, stars - old) : stars;
    st.games++;
    if (win && g) st.wins++;
    st.time += t;
    st.best = Math.max(st.best, fin);
    if (S.mode === 'endless') st.endless = Math.max(st.endless, fin);
    if (S.n && stars > old) {
      st.stars += stars - old;
      pr[S.n] = stars;
    }
    if (S.mode === 'daily') {
      const o = D.daily[dk()];
      if (!o || fin > o.score) D.daily[dk()] = { score: fin, stars, win };
    }
    const dd = today();
    dd.games++;
    dd.time += t;
    dd.maxT = Math.max(dd.maxT, t);
    dd.stars += gain;
    D.recent.unshift({ m: S.mode, n: S.n, s: fin, st: stars, r: rate, t, d: dk() });
    D.recent = D.recent.slice(0, 10);
    checkAch();
    save();
    endScreen(win, fin, bonus, stars, rate, t);
  }

  function count(el: HTMLElement, v: number) {
    let i = 0;
    const iv = addInterval(() => {
      i++;
      el.textContent = Math.round(v * Math.min(1, i / 25)).toLocaleString();
      if (i >= 25) clearManagedInterval(iv);
    }, 30);
  }

  function endScreen(win: boolean, fin: number, bonus: number, stars: number, rate: Rating, t: number) {
    const g = !!S.goal;
    const m = S.mode;
    const lab = m === 'daily' ? `Daily · ${dk()}` : m === 'endless' ? 'Endless' : (m === 'hard' ? 'Hard ' : 'Level ') + S.n;
    const nx = win && S.n && S.n < MAXL;
    const mn = S.n ? 'Levels' : 'Menu';
    const btns = nx
      ? `<button class="btn" data-act="next">Next level ▶</button><div class="row2"><button class="btn alt" data-act="retry">↻ Retry</button><button class="btn alt" data-act="menu">${mn}</button></div>`
      : `<button class="btn" data-act="retry">${win ? 'Play again' : 'Try again'} ↻</button><button class="btn alt" data-act="menu">${mn}</button>`;
    $('endBox').innerHTML =
      `<div class="medal">${win ? '🏆' : '💫'}</div><h2>${!g ? 'Game over' : win ? 'Level complete!' : 'Out of moves'}</h2><div>${lab}</div>` +
      '<div class="fs"><span>Final score</span><b id="cnt">0</b></div>' +
      (g ? '<div class="stars" id="stars"><span>⭐</span><span>⭐</span><span>⭐</span></div>' : '') +
      `<div class="gr"><div>💎<span>Highest tile</span><b>${S.high}</b></div><div>🔗<span>Chains merged</span><b>${S.chains}</b></div><div>⛓️<span>Longest chain</span><b>${S.longest}</b></div>` +
      `<div>⚡<span>Move bonus</span><b>+${bonus}</b></div><div>⏱<span>Time</span><b>${fmt(t)}</b></div><div>🎯<span>Goal</span><b>${S.goal || '∞'}</b></div></div>` +
      `<div>Performance: <span class="chip ${rate}">${rate}</span></div>${btns}`;
    addTimer(() => {
      $('ovEnd').classList.add('show');
      count($('cnt'), fin);
      if (g) {
        Array.from($('stars').children).forEach((e, i) => {
          if (i < stars) {
            addTimer(() => {
              e.classList.add('on');
              AU.star(i);
            }, 500 + i * 380);
          }
        });
      }
    }, 450);
  }

  /* ---------- input ---------- */
  function cellAt(e: PointerEvent): Coord | null {
    const r = $('board').getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    const y = ((e.clientY - r.top) / r.height) * H;
    let best: Coord | null = null;
    let bd = 0.48;
    for (let a = 0; a < R; a++) {
      for (let b = 0; b < C; b++) {
        const [cx, cy] = px(a, b);
        const d = Math.hypot(cx - x, cy - y);
        if (d < bd) {
          bd = d;
          best = [a, b];
        }
      }
    }
    return best;
  }

  const key = (q: Coord) => q[0] * C + q[1];

  function extend(cell: Coord | null, restart = false) {
    if (!cell || !S.g[cell[0]][cell[1]]) return;
    const n = chain.length;
    if (!n) {
      chain = [cell];
      AU.note(0);
      return;
    }
    const last = chain[n - 1];
    if (key(last) === key(cell)) return;
    if (n > 1 && key(chain[n - 2]) === key(cell)) {
      chain.pop();
      AU.back();
      return;
    }
    if (chain.some((q) => key(q) === key(cell))) return;
    const curTile = S.g[cell[0]][cell[1]];
    const lastTile = S.g[last[0]][last[1]];
    if (nb(last, cell) && curTile && lastTile && curTile.v === lastTile.v) {
      chain.push(cell);
      AU.note(chain.length - 1);
    } else if (restart) {
      chain = [cell];
      AU.note(0);
    }
  }

  const B = $('board');
  const onBoardDown = (e: PointerEvent) => {
    if (busy) return;
    e.preventDefault();
    AU.init();
    hintPath = null;
    B.setPointerCapture(e.pointerId);
    const c = cellAt(e);
    if (!tapMode) chain = [];
    extend(c, tapMode);
    drag = true;
    mark();
  };
  const onBoardMove = (e: PointerEvent) => {
    if (!drag || busy) return;
    extend(cellAt(e));
    mark();
  };
  const onBoardUp = () => {
    if (!drag) return;
    drag = false;
    if (tapMode) return;
    if (chain.length > 1) commit();
    else {
      chain = [];
      mark();
    }
  };
  B.addEventListener('pointerdown', onBoardDown);
  B.addEventListener('pointermove', onBoardMove);
  B.addEventListener('pointerup', onBoardUp);
  B.addEventListener('pointercancel', onBoardUp);

  $('bChain').onclick = () => {
    if (busy) return;
    if (!tapMode) {
      tapMode = true;
      chain = [];
      hintPath = null;
      say('Tap neighbouring tiles with the same number, then press Merge.');
    } else if (chain.length > 1) {
      commit();
    } else {
      tapMode = false;
      chain = [];
    }
    mark();
  };

  $('bUndo').onclick = () => {
    if (busy || !S.undo || !S.hist.length) return;
    const h = JSON.parse(S.hist.pop()!) as {
      g: (Tile | null)[][];
      score: number;
      moves: number;
      combo: number;
      multi: number;
      multiOn: boolean;
    };
    Object.assign(S, {
      g: h.g,
      score: h.score,
      moves: h.moves,
      combo: h.combo,
      multi: h.multi,
      multiOn: h.multiOn,
    });
    S.undo--;
    chain = [];
    hintPath = null;
    tapMode = false;
    AU.undo();
    Object.keys(tiles).forEach((k) => {
      const id = Number(k);
      tiles[id].remove();
      delete tiles[id];
    });
    render(true);
    hud();
    say('Move undone!');
  };

  $('bShuf').onclick = () => {
    if (busy) return;
    AU.shuffle();
    shuffle();
    ensureMoves(true);
    chain = [];
    hintPath = null;
    render();
    say('Shuffled! Fresh chances ahead.');
  };

  $('bMulti').onclick = () => {
    if (S.multi > 0) {
      S.multiOn = !S.multiOn;
      hud();
      say(S.multiOn ? 'Your next chain scores ×2!' : 'Multi switched off.');
    } else {
      say('No multi left this level.');
    }
  };

  /* ---------- hint: built-in solver + server-side Gemini ---------- */
  async function fetchAiHint(): Promise<{ chain: Coord[]; tip: string }> {
    const board = S.g.map((row) => row.map((t) => (t ? t.v : 0)));
    const res = await fetch('/api/hint', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        board,
        moves: S.moves,
        score: S.score,
        goal: S.goal,
      }),
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error('offline mode');
    }
    const data = (await res.json().catch(() => ({}))) as {
      chain?: Coord[];
      tip?: string;
      error?: string;
    };
    if (!res.ok) {
      throw new Error(typeof data.error === 'string' ? data.error : `HTTP ${res.status}`);
    }
    return {
      chain: Array.isArray(data.chain) ? data.chain : [],
      tip: typeof data.tip === 'string' ? data.tip : '',
    };
  }

  ($('bHint') as HTMLButtonElement).onclick = async () => {
    if (busy) return;
    chain = [];
    tapMode = false;
    const local = bestChain();
    hintPath = local;
    mark();
    AU.hint();
    if (local) {
      const firstTile = S.g[local[0][0]][local[0][1]];
      if (firstTile) {
        say(`Try this chain: ${local.length} × ${firstTile.v}`);
      }
    }
    if (!D.set.aiHints) return;
    const btnHint = $('bHint') as HTMLButtonElement;
    btnHint.disabled = true;
    say('Asking Gemini… 🤖');
    try {
      const r = await fetchAiHint();
      if (r && validPath(r.chain)) {
        hintPath = r.chain;
        say(`Gemini: ${r.tip || 'Try the glowing chain.'}`);
      } else {
        say(`Gemini: ${(r && r.tip) || 'no better chain'} (showing my best chain)`);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'unavailable';
      say(`Gemini unavailable (${message}). Using the built-in hint.`);
    }
    btnHint.disabled = false;
    mark();
  };

  /* ---------- navigation ---------- */
  const A: Record<string, (v: string, el?: HTMLElement) => void> = {};
  const nav: string[] = [];
  let cur = 'splash';
  let LV: Mode = 'classic';
  let adIv: number | undefined;

  const closeAll = () => $$('.ov').forEach((o) => o.classList.remove('show'));
  const dlg = (h: string) => {
    $('dlgBox').innerHTML = h;
    $('ovDlg').classList.add('show');
  };
  const closeDlg = () => {
    clearManagedInterval(adIv);
    adIv = undefined;
    $('ovDlg').classList.remove('show');
  };

  function go(id: string, push = true) {
    if (push && cur !== 'splash' && cur !== 'game' && cur !== id) nav.push(cur);
    cur = id;
    $$('.pg').forEach((e) => e.classList.toggle('show', e.id === id));
    const p = $opt(id);
    if (p && p.scrollTo) p.scrollTo(0, 0);
  }

  function back() {
    const t = nav.pop() || 'home';
    (OP[t] || openHome)(false);
  }

  const hdr = (t: string, s: string) =>
    `<div class="hdr"><button class="btn ib" data-act="back">‹</button><div><h1>${t}</h1><small>${s}</small></div></div>`;

  /* ---------- levels, locks, ads & purchase hooks ---------- */
  function tryLevel(m: Mode, n: number) {
    if (!canPlay(m, n)) {
      toastMsg(`Clear level ${n - 1} first 🔒`);
      return;
    }
    if (!unlocked(n)) {
      dlg(
        `<h2>🔒 Level ${n}</h2><p>Unlock this level to keep going.</p>` +
          `<button class="btn" data-act="ad" data-v="${m}:${n}">📺 Watch an ad · unlock level ${n}</button>` +
          `<button class="btn alt" data-act="buy" data-v="${m}:${n}">💎 Unlock levels ${FREE + 1}–${MAXL}</button>` +
          '<button class="btn alt" data-act="close">Not now</button>'
      );
      return;
    }
    start(m, n);
  }

  function adFlow(cb: () => void) {
    if (window.MergolooAds && window.MergolooAds.showRewarded) {
      window.MergolooAds.showRewarded(cb);
      return;
    }
    let s = 5;
    dlg(
      '<h2>📺 Demo ad</h2><p>This is a placeholder for a rewarded video ad.</p><div class="fs"><b id="adc">5</b></div><button class="btn alt" data-act="adx">Cancel</button>'
    );
    clearManagedInterval(adIv);
    adIv = addInterval(() => {
      s--;
      const adc = $opt('adc');
      if (adc) adc.textContent = String(s);
      AU.tone(900, 0.05, 'sine', 0.1);
      if (s <= 0) {
        clearManagedInterval(adIv);
        adIv = undefined;
        cb();
      }
    }, 1000);
  }

  function payFlow(cb: () => void) {
    if (window.MergolooPay && window.MergolooPay.buyAll) {
      window.MergolooPay.buyAll(cb);
      return;
    }
    dlg(
      '<h2>💎 Demo purchase</h2><p>No real payment happens here. Connect Google Play Billing for the real thing.</p><button class="btn" id="payOk">Confirm demo purchase</button><button class="btn alt" data-act="close">Cancel</button>'
    );
    $('payOk').onclick = cb;
  }

  /* ---------- home ---------- */
  function openHome(p = true) {
    const n = curLevel();
    const acc = Object.keys(D.ach).length;
    $('home').innerHTML =
      '<div class="in"><div class="card ban"><div class="dp"><img src="/assets/mergloo-avatar.jpg" alt="Mergloo"><i class="lid lid-d1"></i><i class="lid lid-d2"></i></div><div><h1>Mergloo</h1><small>Merge Your Little World</small></div></div>' +
      `<button class="btn big" data-act="play">▶ Play · Level ${n}</button><h3 class="sec">Game modes</h3><div class="modes">` +
      '<button class="btn mc m1" data-act="mode" data-v="classic"><span class="ic">🌤</span>Classic<small>Easy and relaxing</small></button>' +
      '<button class="btn mc m2" data-act="mode" data-v="hard"><span class="ic">🔥</span>Hard<small>Fewer moves, bigger goals</small></button>' +
      '<button class="btn mc m3" data-act="mode" data-v="endless"><span class="ic">♾️</span>Endless<small>Play until moves run out</small></button>' +
      `<button class="btn mc m4" data-act="mode" data-v="daily"><span class="ic">📅</span>Daily<small>A new board every day</small>${D.daily[dk()] ? '' : '<em class="nw">NEW</em>'}</button></div>` +
      `<div class="trio"><button class="btn" data-act="stats"><span>📊</span>Stats</button><button class="btn" data-act="ach"><span>🏆</span>Awards ${acc}/${ACH.length}</button><button class="btn" data-act="set"><span>⚙️</span>Settings</button></div></div>`;
    go('home', p);
  }

  function openLevels(m = LV, p = true) {
    LV = m;
    const pr = prog(m);
    let st = 0;
    for (const k of Object.keys(pr)) st += pr[Number(k)];
    let h =
      `<div class="in">${hdr(m === 'hard' ? 'Hard levels' : 'Classic levels', `⭐ ${st} / ${MAXL * 3}`)}` +
      (D.all
        ? ''
        : `<div class="card info-note">Levels 1–${FREE} are free. Unlock ${FREE + 1}–${MAXL} with a short ad (one level) or all at once.</div>`) +
      '<div class="lg">';
    for (let n = 1; n <= MAXL; n++) {
      const c = pr[n];
      const u = unlocked(n);
      const ok = canPlay(m, n);
      h += `<button class="btn lv ${c ? 'cl' : !u ? 'lk' : ok ? 'op' : 'sq'}" data-act="lvl" data-v="${n}">${n}<small>${c ? '★'.repeat(c) + '☆'.repeat(3 - c) : !u ? '🔒' : ''}</small></button>`;
    }
    $('levels').innerHTML = `${h}</div></div>`;
    go('levels', p);
    const t = $('levels').querySelector('.op');
    if (t) addTimer(() => t.scrollIntoView({ block: 'center' }), 80);
  }

  /* ---------- daily challenge ---------- */
  function openDaily(p = true) {
    const now = new Date();
    const y = now.getFullYear();
    const mo = now.getMonth();
    const dim = new Date(y, mo + 1, 0).getDate();
    const fd = new Date(y, mo, 1).getDay();
    const td = now.getDate();
    const c = cfg('daily', 0);
    const tr = D.daily[dk()];
    let won = 0;
    let best: string | null = null;
    let streak = 0;
    for (const k of Object.keys(D.daily)) {
      const r = D.daily[k];
      if (r.win) won++;
      if (!best || r.score > D.daily[best].score) best = k;
    }
    for (let i = 0; i < 400; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      if (D.daily[dk(d)]) streak++;
      else if (i) break;
    }
    let cells = '';
    'SMTWTFS'.split('').forEach((x) => {
      cells += `<div class="h">${x}</div>`;
    });
    for (let i = 0; i < fd; i++) cells += '<div class="h"></div>';
    for (let d = 1; d <= dim; d++) {
      const r = D.daily[`${y}-${String(mo + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`];
      cells += `<div class="${r ? (r.win ? 'w' : 'p') : ''}${d === td ? ' t' : ''}${d > td ? ' f' : ''}">${d}<small>${r ? (r.win ? `★${r.stars}` : '✗') : ''}</small></div>`;
    }
    $('daily').innerHTML =
      `<div class="in">${hdr('Daily challenge', now.toLocaleString('en', { month: 'long', year: 'numeric' }))}` +
      `<div class="card"><h3>Today</h3><div class="stt"><div><span>Goal</span><b>${c.goal}</b></div><div><span>Moves</span><b>${c.moves}</b></div><div><span>Best today</span><b>${tr ? tr.score : '—'}</b></div></div></div>` +
      `<button class="btn big" data-act="dplay">${tr ? '↻ Play again' : '▶ Play today'}</button>` +
      `<div class="card"><h3>Your days</h3><div class="stt"><div><span>Days won</span><b>${won}</b></div><div><span>Streak</span><b>${streak}</b></div><div><span>Best day</span><b>${best ? `${best.slice(5).replace('-', '/')}<br><small>${D.daily[best].score}</small>` : '—'}</b></div></div></div>` +
      `<div class="card"><div class="cal">${cells}</div><small class="daily-note">Green = won · pink = played, goal missed</small></div></div>`;
    go('daily', p);
  }

  /* ---------- statistics ---------- */
  function openStats(p = true) {
    const s = D.st;
    const d = D.days[dk()] || { games: 0, chains: 0, longest: 0, stars: 0, time: 0, maxT: 0 };
    const RV: Record<Rating, number> = { Excellent: 3, Good: 2, Fair: 1, Bad: 0 };
    const rc = D.recent;
    const avg = rc.length ? rc.reduce((a, r) => a + RV[r.r], 0) / rc.length : -1;
    const ov = avg < 0 ? '—' : avg >= 2.4 ? 'Excellent' : avg >= 1.6 ? 'Good' : avg >= 0.8 ? 'Fair' : 'Bad';
    const cell = (l: string, v: string | number) => `<div><span>${l}</span><b>${v}</b></div>`;
    $('stats').innerHTML =
      `<div class="in">${hdr('Statistics', 'Your Mergloo journey')}` +
      `<div class="card"><h3>Today</h3><div class="stt">${cell('Games', d.games)}${cell('Play time', fmt(d.time))}${cell('Longest game', fmt(d.maxT))}${cell('Chains merged', d.chains)}${cell('Longest chain', d.longest)}${cell('Stars earned', d.stars)}</div></div>` +
      `<div class="card"><h3>How you play <span class="chip ${ov}">${ov}</span></h3>${rc.length ? rc.map((r) => `<div class="row"><i>${r.m === 'daily' ? '📅' : r.m === 'endless' ? '♾️' : r.m === 'hard' ? '🔥' : '🌤'}</i><span>${r.n ? `Level ${r.n}` : r.m === 'daily' ? r.d : 'Endless'} · ${r.s.toLocaleString()}</span><em class="chip ${r.r}">${r.r}</em></div>`).join('') : '<small>Play a game to see how you are doing.</small>'}</div>` +
      `<div class="card"><h3>All time</h3><div class="stt">${cell('Games', s.games)}${cell('Wins', s.wins)}${cell('Stars', s.stars)}${cell('Chains merged', s.chains)}${cell('Longest chain', s.longest)}${cell('Highest tile', s.high)}${cell('Best score', s.best.toLocaleString())}${cell('Play time', fmt(s.time))}${cell('Best combo', `×${s.maxCombo}`)}</div></div></div>`;
    go('stats', p);
  }

  /* ---------- achievements ---------- */
  type AchievementDef = [string, string, string, string, () => boolean];
  const ACH: AchievementDef[] = [
    ['first', '🧩', 'First Merge', 'Complete your first merge.', () => D.st.chains >= 1],
    ['c5', '🔗', 'Chain of 5', 'Create a chain of 5 tiles.', () => D.st.longest >= 5],
    ['c8', '⛓️', 'Chain of 8', 'Create a chain of 8 tiles.', () => D.st.longest >= 8],
    ['t64', '💎', 'Create 64', 'Create a 64 tile.', () => D.st.high >= 64],
    ['t128', '💠', 'Create 128', 'Create a 128 tile.', () => D.st.high >= 128],
    ['t256', '👑', 'Create 256', 'Create a 256 tile.', () => D.st.high >= 256],
    ['cb5', '⚡', '5× Combo', 'Hit a 5× merge combo.', () => D.st.maxCombo >= 5],
    ['l10', '🏁', 'Level Hopper', 'Clear 10 levels.', () => Object.keys(D.cl).length >= 10],
    ['s30', '⭐', 'Star Collector', 'Earn 30 stars.', () => D.st.stars >= 30],
    ['dly', '📅', 'Daily Player', 'Finish a daily challenge.', () => Object.keys(D.daily).length >= 1],
  ];

  function checkAch() {
    ACH.forEach((a) => {
      if (!D.ach[a[0]] && a[4]()) {
        D.ach[a[0]] = 1;
        toastMsg(`🏆 ${a[2]} unlocked!`);
        AU.ach();
      }
    });
  }

  function openAch(p = true) {
    const n = ACH.filter((a) => D.ach[a[0]]);
    const pc = Math.round((n.length / ACH.length) * 100);
    const card = (a: AchievementDef, u: number) =>
      `<div class="ac${u ? '' : ' lk'}"><div class="bd">${a[1]}</div>${u ? '<span class="ck">✓</span>' : ''}<b>${a[2]}</b><small>${a[3]}</small></div>`;
    $('ach').innerHTML =
      `<div class="in">${hdr('Achievements', `${n.length} / ${ACH.length} unlocked`)}` +
      `<div class="card ban"><svg class="ring" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="12"/><circle cx="50" cy="50" r="40" fill="none" stroke="#ffe36b" stroke-width="12" stroke-linecap="round" stroke-dasharray="${(251.3 * pc) / 100} 251.3" transform="rotate(-90 50 50)"/><text x="50" y="57" text-anchor="middle" fill="#fff" font-size="22" font-weight="700">${pc}%</text></svg><div><b class="ach-title">${n.length} unlocked</b><small>${ACH.length} achievements in total</small></div></div>` +
      `<h3 class="sec">Unlocked</h3><div class="ach">${n.map((a) => card(a, 1)).join('') || '<small>Nothing yet. Start merging!</small>'}</div>` +
      `<h3 class="sec">Locked</h3><div class="ach">${ACH.filter((a) => !D.ach[a[0]]).map((a) => card(a, 0)).join('')}</div></div>`;
    go('ach', p);
  }

  /* ---------- settings ---------- */
  const TG: [string, [ToggleKey, string, string][]][] = [
    [
      'Gameplay',
      [
        ['haptic', '📳', 'Haptic feedback'],
        ['hints', '💡', 'Show hints'],
        ['aiHints', '🤖', 'Gemini AI hints'],
        ['rm', '🌀', 'Reduce motion'],
      ],
    ],
    [
      'Audio',
      [
        ['mus', '🎵', 'Music'],
        ['sfx', '🔔', 'Sound effects'],
      ],
    ],
    [
      'Accessibility',
      [
        ['hc', '◐', 'High contrast'],
        ['cb', '◆', 'Colorblind patterns'],
        ['lh', '↔', 'Left-handed HUD'],
      ],
    ],
  ];

  const tgv = (k: ToggleKey) => (k === 'mus' ? AU.mus : k === 'sfx' ? AU.sfx : D.set[k]);

  function openSettings(p = true) {
    let h = `<div class="in">${hdr('Settings', 'Customize your game')}`;
    TG.forEach(([t, rows]) => {
      h += `<div class="card"><h3>${t}</h3>${rows
        .map(
          ([k, i, l]) =>
            `<div class="btn row" data-act="tg" data-v="${k}"><i>${i}</i><span>${l}</span><em class="tg${tgv(k) ? ' on' : ''}"></em></div>`
        )
        .join('')}</div>`;
    });
    h +=
      '<div class="card"><h3>Support</h3>' +
      [
        ['how', '❓', 'How to play'],
        ['priv', '🔒', 'Privacy policy'],
        ['about', 'ℹ️', 'About us'],
        ['rtut', '↩️', 'Reset tutorial'],
      ]
        .map(
          ([k, i, l]) =>
            `<div class="btn row" data-act="info" data-v="${k}"><i>${i}</i><span>${l}</span><b>›</b></div>`
        )
        .join('') +
      '</div></div>';
    $('settings').innerHTML = h;
    go('settings', p);
  }

  function prefs() {
    const s = D.set;
    const b = document.body.classList;
    b.toggle('rm', !!s.rm);
    b.toggle('hc', !!s.hc);
    b.toggle('cbp', !!s.cb);
    b.toggle('lh', !!s.lh);
    $('bHint').style.visibility = s.hints ? '' : 'hidden';
  }

  const INFO: Record<string, [string, string]> = {
    how: [
      'How to play',
      '<p>🔗 Drag across touching tiles with the same number, or use <b>Tap Link</b> and tap them one by one.</p><p>✨ Let go to merge. 2 or more tiles become one bigger tile, and longer chains score more.</p><p>⭐ Reach the goal before your moves run out. Fewer moves used means more stars.</p><p>🔥 Chains of 3+ back to back build a combo bonus.</p>',
    ],
    priv: [
      'Privacy policy',
      '<p>Mergloo keeps your progress, settings and scores on your device only.</p><p>When Gemini AI hints are enabled and you tap Hint, the current board numbers and score are sent to the server to suggest a move.</p><p>If ads or purchases are switched on, the ad or payment provider may collect data under its own policy. We do not sell your data.</p>',
    ],
    about: [
      'About us',
      '<p>Mergloo: Merge Your Little World 💜</p><p>A cozy hexagon merge puzzle with fluffy friends.</p><p>Version 1.0</p>',
    ],
  };

  const OP: Record<string, (p?: boolean) => void> = {
    home: openHome,
    levels: (p = true) => openLevels(LV, p),
    daily: openDaily,
    stats: openStats,
    ach: openAch,
    settings: openSettings,
  };

  Object.assign(A, {
    back,
    close: closeDlg,
    play: () => tryLevel('classic', curLevel()),
    mode: (m: string) =>
      m === 'endless' ? start('endless') : m === 'daily' ? openDaily() : openLevels(m as Mode),
    lvl: (v: string) => tryLevel(LV, +v),
    dplay: () => start('daily'),
    stats: () => openStats(),
    ach: () => openAch(),
    set: () => openSettings(),
    next: () => {
      closeAll();
      tryLevel(S.mode, S.n + 1);
    },
    retry: () => start(S.mode, S.n),
    menu: () => {
      closeAll();
      nav.pop();
      if (S.mode === 'daily') openDaily(false);
      else if (S.n) openLevels(S.mode, false);
      else openHome(false);
    },
    adx: () => {
      clearManagedInterval(adIv);
      adIv = undefined;
      closeDlg();
    },
    ad: (v: string) => {
      const [m, n] = v.split(':');
      adFlow(() => {
        D.unl.push(+n);
        save();
        closeDlg();
        toastMsg(`Level ${n} unlocked! 🎉`);
        AU.win();
        start(m as Mode, +n);
      });
    },
    buy: (v: string) => {
      const [m, n] = v.split(':');
      payFlow(() => {
        D.all = 1;
        save();
        closeDlg();
        toastMsg('All levels unlocked! 🎉');
        AU.win();
        start(m as Mode, +n);
      });
    },
    tg: (k: string, el?: HTMLElement) => {
      const tk = k as ToggleKey;
      if (tk === 'mus') {
        AU.mus = !AU.mus;
        if (AU.mus) AU.startMusic();
        else AU.stopMusic();
        AU.save();
      } else if (tk === 'sfx') {
        AU.sfx = !AU.sfx;
        AU.save();
      } else {
        D.set[tk] = D.set[tk] ? 0 : 1;
        save();
        prefs();
      }
      const tgEl = el?.querySelector('.tg');
      if (tgEl) tgEl.classList.toggle('on', !!tgv(tk));
    },
    info: (k: string) => {
      if (k === 'rtut') {
        D.tut = 0;
        save();
        toastMsg('Tutorial reset 👍');
        return;
      }
      const i = INFO[k];
      if (!i) return;
      dlg(`<h2>${i[0]}</h2>${i[1]}<button class="btn" data-act="close">Got it</button>`);
    },
  });

  /* ---------- document & control wiring ---------- */
  const onDocPointerDown = (e: PointerEvent) => {
    const target = e.target as HTMLElement | null;
    const b = target?.closest('.btn') as HTMLElement | null;
    if (!b) return;
    AU.init();
    AU.click();
    const r = b.getBoundingClientRect();
    const s = document.createElement('span');
    s.className = 'rip';
    s.style.left = `${e.clientX - r.left}px`;
    s.style.top = `${e.clientY - r.top}px`;
    b.appendChild(s);
    addTimer(() => s.remove(), 600);
  };

  const onVisibilityChange = () => {
    if (document.hidden) AU.stopMusic();
    else if ($('splash').classList.contains('out')) AU.startMusic();
  };

  const onDocClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    const a = target?.closest('[data-act]') as HTMLElement | null;
    if (a && a.dataset.act && A[a.dataset.act]) {
      A[a.dataset.act](a.dataset.v ?? '', a);
    }
  };

  document.addEventListener('pointerdown', onDocPointerDown);
  document.addEventListener('visibilitychange', onVisibilityChange);
  document.addEventListener('click', onDocClick);

  $('bPlay').onclick = () => {
    AU.init();
    AU.win();
    $('splash').classList.add('out');
    openHome(false);
    addTimer(() => AU.startMusic(), 900);
  };
  $('bPause').onclick = () => {
    S.pt = Date.now();
    $('ovPause').classList.add('show');
  };
  $('rs').onclick = () => {
    S.pz += Date.now() - S.pt;
    $('ovPause').classList.remove('show');
  };
  $('rst').onclick = () => start(S.mode, S.n);
  $('qt').onclick = () => A.menu('', $('qt'));
  $('bSnd').onclick = () => {
    const on = !(AU.sfx || AU.mus);
    AU.sfx = AU.mus = on;
    if (on) AU.startMusic();
    else AU.stopMusic();
    AU.save();
  };

  prefs();
  syncSnd();

  /* splash: tap the mascot */
  const hero = document.querySelector('.hero') as HTMLElement | null;
  const onHeroPointerDown = (e: PointerEvent) => {
    if (!hero) return;
    AU.init();
    hero.animate(
      [
        { scale: 1, rotate: '0deg' },
        { scale: 0.9, rotate: '-3deg', offset: 0.25 },
        { scale: 1.1, rotate: '3deg', offset: 0.55 },
        { scale: 1, rotate: '0deg' },
      ],
      { duration: 650, easing: 'ease-out' }
    );
    [0, 4, 7, 12].forEach((st, i) => AU.tone(AU.hz(st + 12), 0.18, 'sine', 0.16, i * 0.06));
    for (let i = 0; i < 7; i++) {
      const p = document.createElement('div');
      p.textContent = i % 2 ? '💜' : '✨';
      p.style.cssText = `position:fixed;z-index:6;pointer-events:none;font-size:${18 + Math.random() * 16}px;left:${e.clientX}px;top:${e.clientY}px`;
      document.body.appendChild(p);
      const dx = (Math.random() - 0.5) * 160;
      p.animate(
        [
          { transform: 'translate(-50%,-50%) scale(.4)', opacity: 1 },
          { transform: `translate(calc(-50% + ${dx}px),-260%) scale(1.2)`, opacity: 0 },
        ],
        { duration: 900 + Math.random() * 500, easing: 'ease-out' }
      ).onfinish = () => p.remove();
    }
  };
  if (hero) hero.addEventListener('pointerdown', onHeroPointerDown);

  return () => {
    AU.stopMusic();
    if (AU.ctx && AU.ctx.state !== 'closed') {
      void AU.ctx.close().catch(() => {});
    }
    timers.forEach((id) => window.clearTimeout(id));
    timers.clear();
    intervals.forEach((id) => window.clearInterval(id));
    intervals.clear();
    document.removeEventListener('pointerdown', onDocPointerDown);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    document.removeEventListener('click', onDocClick);
    B.removeEventListener('pointerdown', onBoardDown);
    B.removeEventListener('pointermove', onBoardMove);
    B.removeEventListener('pointerup', onBoardUp);
    B.removeEventListener('pointercancel', onBoardUp);
    if (hero) hero.removeEventListener('pointerdown', onHeroPointerDown);
    ['bPlay', 'bPause', 'rs', 'rst', 'qt', 'bSnd', 'bChain', 'bUndo', 'bShuf', 'bMulti', 'bHint'].forEach(
      (id) => {
        const el = $opt(id);
        if (el) el.onclick = null;
      }
    );
  };
}
