# Synthetic songs with known structure, for testing section detection.
# python3 synth.py outdir  -> writes NAME.wav + NAME.truth.json for each song spec
import numpy as np, json, sys, os, wave

SR = 44100
rng = np.random.default_rng(7)
NOTE = {'C':0,'C#':1,'Db':1,'D':2,'D#':3,'Eb':3,'E':4,'F':5,'F#':6,'Gb':6,'G':7,'G#':8,'Ab':8,'A':9,'A#':10,'Bb':10,'B':11}
QUAL = {'':[0,4,7],'m':[0,3,7],'7':[0,4,7,10],'maj7':[0,4,7,11],'m7':[0,3,7,10],'sus4':[0,5,7]}

def chord(name):
    r = name[:2] if len(name) > 1 and name[1] in '#b' else name[:1]
    return NOTE[r], QUAL[name[len(r):]]

def mtof(m): return 440.0 * 2 ** ((m - 69) / 12)

def env(n, a=0.005, d=0.3, s=0.6, r=0.05):
    t = np.arange(n) / SR
    e = np.minimum(1, t / max(a, 1e-4)) * (s + (1 - s) * np.exp(-t / d))
    rn = int(r * SR)
    if rn and n > rn: e[-rn:] *= np.linspace(1, 0, rn)
    return e

def osc(f, n, kind='saw', ph=0.0):
    t = np.arange(n) / SR
    if kind == 'sine': return np.sin(2 * np.pi * f * t + ph)
    x = (f * t + ph) % 1.0
    if kind == 'saw': return 2 * x - 1
    if kind == 'square': return np.where(x < 0.5, 1.0, -1.0)
    if kind == 'tri': return 4 * np.abs(x - 0.5) - 1
    raise ValueError(kind)

def lp(x, a):  # one-pole lowpass, a in (0,1)
    y = np.empty_like(x); acc = 0.0
    # vectorised via cumulative filter
    from itertools import accumulate
    y = np.fromiter(accumulate(x, lambda p, v: p + a * (v - p), initial=0.0), float, len(x) + 1)[1:]
    return y

def ks(f, n, damp=0.996, bright=0.5):  # Karplus-Strong plucked string
    N = max(2, int(SR / f)); buf = rng.uniform(-1, 1, N)
    buf = lp(buf, bright) if bright < 1 else buf
    out = np.empty(n); idx = 0
    b = buf.copy()
    for i in range(0, n, N):
        k = min(N, n - i)
        out[i:i + k] = b[:k]
        nb = damp * 0.5 * (b + np.roll(b, -1))
        b = nb
    return out

def add(dst, src, at):
    if at >= len(dst): return
    k = min(len(src), len(dst) - at)
    dst[at:at + k] += src[:k]

def kick(n=int(0.35 * SR)):
    t = np.arange(n) / SR
    f = 50 + 90 * np.exp(-t * 25)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9)

def snare(n=int(0.25 * SR)):
    t = np.arange(n) / SR
    return (rng.uniform(-1, 1, n) * 0.7 + 0.3 * np.sin(2 * np.pi * 190 * t)) * np.exp(-t * 18)

def hat(n=int(0.06 * SR), open_=False):
    t = np.arange(n if not open_ else int(0.25 * SR)) / SR
    x = rng.uniform(-1, 1, len(t)); x = x - lp(x, 0.3)
    return x * np.exp(-t * (60 if not open_ else 12))

def crash():
    n = int(1.5 * SR); t = np.arange(n) / SR
    x = rng.uniform(-1, 1, n); x = x - lp(x, 0.2)
    return x * np.exp(-t * 2.5)

KICK, SNARE, HAT, OHAT, CRASH = kick(), snare(), hat(), hat(open_=True), crash()

# section arrangement styles
STY = {
    'intro':  dict(drums='hat', bass=False, gtr=False, pad=True,  lead=False, organ=False, gain=0.55, arp=True),
    'verse':  dict(drums='basic', bass=True, gtr=True, pad=False, lead='low', organ=False, gain=0.75, arp=False),
    'pre':    dict(drums='build', bass=True, gtr=True, pad=True,  lead='low', organ=False, gain=0.8, arp=False),
    'chorus': dict(drums='full', bass=True, gtr=True, pad=True,  lead='high', organ=False, gain=1.0, arp=False),
    'bridge': dict(drums='half', bass=True, gtr=False, pad=False, lead=False, organ=True, gain=0.7, arp=True),
    'solo':   dict(drums='full', bass=True, gtr=True, pad=False, lead='solo', organ=False, gain=0.95, arp=False),
    'post':   dict(drums='full', bass=True, gtr=True, pad=False, lead='solo', organ=True, gain=0.9, arp=True),
    'outro':  dict(drums='hat', bass=True, gtr=False, pad=True, lead=False, organ=False, gain=0.5, arp=True),
}

def render(spec):
    bpm, meter = spec['bpm'], spec.get('meter', 4)
    bt = 60.0 / bpm
    lead_in = spec.get('lead_in', 0.0)       # seconds of silence before the music
    pickup = spec.get('pickup', 0)            # beats of anacrusis (melody only) before bar 1
    tonic = spec.get('key', 0)
    # timeline of bars
    bars = []  # (section_idx, chord, style)
    truth = []
    t_bar0 = lead_in + pickup * bt
    nb = 0
    for si, (kind, label, prog, nbar, *_) in enumerate(spec['form']):
        truth.append({'start': t_bar0 + nb * meter * bt, 'label': label, 'kind': kind, 'bars': nbar})
        for b in range(nbar):
            bars.append((si, prog[b % len(prog)], kind, b, nbar))
        nb += nbar
    dur = t_bar0 + nb * meter * bt + 2.5
    N = int(dur * SR)
    out = np.zeros(N)
    jit = spec.get('jitter', 0.008)
    def T(x): return int(max(0, (x + rng.normal(0, jit)) * SR))
    # pickup melody
    for k in range(pickup):
        add(out, 0.18 * osc(mtof(72 + tonic + [7, 9, 11, 12][k % 4]), int(bt * SR * 0.9), 'tri') * env(int(bt * SR * 0.9), d=0.2, s=0.3), T(lead_in + k * bt))
    melo_seed = {}
    for bi, (si, ch, kind, b, nbar) in enumerate(bars):
        st = STY[kind]; g = st['gain'] * spec.get('gain', {}).get(kind, 1.0)
        t0 = t_bar0 + bi * meter * bt
        r, iv = chord(ch); r = (r + tonic + (spec['form'][si][4] if len(spec['form'][si]) > 4 else 0)) % 12
        barlen = int(meter * bt * SR)
        # drums
        d = st['drums']
        if b == 0 and kind in ('chorus', 'solo'): add(out, 0.25 * g * CRASH, T(t0))
        for q in range(meter * 2):  # eighths
            tq = t0 + q * bt / 2; beat = q // 2; on = q % 2 == 0
            if d in ('basic', 'full', 'build', 'hat', 'half'):
                add(out, (0.10 if d != 'hat' else 0.07) * g * (OHAT if (d == 'full' and not on) else HAT), T(tq))
            if d in ('basic', 'full', 'build'):
                if on and (beat == 0 or (meter == 4 and beat == 2 and d != 'basic') or (meter == 4 and beat == 2 and d == 'basic' and b % 2 == 1)):
                    add(out, 0.55 * g * KICK, T(tq))
                if on and ((meter == 4 and beat in (1, 3)) or (meter == 3 and beat in (1, 2))):
                    add(out, 0.32 * g * SNARE, T(tq))
                if d == 'build' and b == nbar - 1 and q >= meter:
                    add(out, 0.25 * g * SNARE, T(tq))
                if d == 'full' and not on and q == meter * 2 - 1: add(out, 0.4 * g * KICK, T(tq))
            if d == 'half':
                if on and beat == 0: add(out, 0.45 * g * KICK, T(tq))
                if on and beat == (2 if meter == 4 else 1): add(out, 0.25 * g * SNARE, T(tq))
        # bass: root on each beat (eighths in chorus)
        if st['bass']:
            steps = meter * (2 if kind == 'chorus' else 1); sl = int(meter * bt / steps * SR)
            for q in range(steps):
                m = 36 + r + (7 if (kind == 'verse' and q % 4 == 3) else 0)
                x = lp(osc(mtof(m), sl, 'saw'), 0.08) * env(sl, d=0.15, s=0.5)
                add(out, 0.35 * g * x, T(t0 + q * sl / SR))
        # strummed guitar: down-strums on beats (8ths in chorus)
        if st['gtr']:
            steps = meter * (2 if kind in ('chorus', 'solo') else 1); sl = int(meter * bt / steps * SR)
            notes = [52 + ((r + i - 4) % 12) for i in iv] + [64 + ((r + iv[0] - 4) % 12)]
            for q in range(steps):
                for j, m in enumerate(sorted(notes)):
                    add(out, 0.09 * g * ks(mtof(m), sl, damp=0.995, bright=0.6 if kind == 'chorus' else 0.35), T(t0 + q * sl / SR + j * 0.012))
        # pad (detuned saws, filtered)
        if st['pad']:
            x = np.zeros(barlen)
            for i in iv:
                f = mtof(60 + ((r + i) % 12))
                x += osc(f, barlen, 'saw') + osc(f * 1.004, barlen, 'saw', 0.3)
            x = lp(x, 0.05 if kind != 'chorus' else 0.12) * env(barlen, a=0.08, d=10, s=1, r=0.05)
            add(out, 0.08 * g * x, T(t0))
        if st['organ']:
            x = np.zeros(barlen)
            for i in iv:
                f = mtof(55 + ((r + i - 7) % 12) + 5)
                x += osc(f, barlen, 'sine') + 0.5 * osc(2 * f, barlen, 'sine') + 0.3 * osc(3 * f, barlen, 'sine')
            add(out, 0.06 * g * x * env(barlen, a=0.02, d=10, s=1, r=0.03), T(t0))
        if st['arp']:
            sl = int(bt / 2 * SR)
            for q in range(meter * 2):
                m = 67 + ((r + iv[q % len(iv)]) % 12)
                add(out, 0.08 * g * osc(mtof(m), sl, 'tri') * env(sl, d=0.12, s=0.1), T(t0 + q * bt / 2))
        # lead melody: phrase per section kind, deterministic per (section kind, bar in phrase)
        if st['lead']:
            key = (kind, b % 4, si if kind == 'verse' else 0)
            if key not in melo_seed:
                rr = np.random.default_rng(abs(hash((spec['name'],) + key)) % (2 ** 32))
                lengths = rr.choice([0.5, 1, 1, 1.5, 2], size=8)
                melo_seed[key] = (rr.integers(0, 3, 8), lengths)
            degs, lens = melo_seed[key]
            base = {'low': 64, 'high': 72, 'solo': 76}[st['lead']]
            tt = 0.0
            for dg, ln in zip(degs, lens):
                if tt >= meter: break
                ln = min(ln, meter - tt)
                m = base + ((r + iv[dg % len(iv)]) % 12)
                n = int(ln * bt * SR)
                kindw = 'square' if st['lead'] == 'solo' else 'saw'
                x = lp(osc(mtof(m), n, kindw), 0.15 if st['lead'] != 'low' else 0.07)
                x *= env(n, a=0.02, d=0.5, s=0.7, r=0.03) * (1 + 0.02 * np.sin(2 * np.pi * 5.5 * np.arange(n) / SR))
                add(out, (0.10 if st['lead'] == 'low' else 0.13) * g * x, T(t0 + tt * bt))
                tt += ln
    # fade out the last section a little and normalise
    out /= np.max(np.abs(out)) + 1e-9
    out *= 0.89
    return out, truth, dur

def write(path, x):
    y = (np.clip(x, -1, 1) * 32767).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(y.tobytes())

V1 = ['C', 'G', 'Am', 'F']; C1 = ['F', 'G', 'C', 'Am']; P1 = ['Dm', 'Em', 'F', 'G']; B1 = ['Am', 'Em', 'F', 'C']
SONGS = [
    dict(name='pop_estandar', bpm=100, key=2, form=[
        ('intro', 'Intro', C1, 4), ('verse', 'Estrofa', V1, 8), ('pre', 'Pre-coro', P1, 4), ('chorus', 'Coro', C1, 8),
        ('verse', 'Estrofa', V1, 8), ('pre', 'Pre-coro', P1, 4), ('chorus', 'Coro', C1, 8), ('bridge', 'Puente', B1, 8),
        ('chorus', 'Coro', C1, 8), ('chorus', 'Coro', C1, 8), ('outro', 'Final', C1, 4)]),
    dict(name='misma_armonia', bpm=92, key=7, pickup=1, form=[   # verso y coro con la MISMA progresión: solo cambia el arreglo
        ('verse', 'Estrofa', V1, 8), ('chorus', 'Coro', V1, 8), ('verse', 'Estrofa', V1, 8), ('chorus', 'Coro', V1, 8),
        ('bridge', 'Puente', ['F', 'G', 'Em', 'Am'], 8), ('chorus', 'Coro', V1, 8), ('outro', 'Final', V1, 4)]),
    dict(name='vals_34', bpm=150, meter=3, key=9, form=[
        ('intro', 'Intro', ['C', 'G'], 4), ('verse', 'Estrofa', ['Am', 'Dm', 'G', 'C', 'F', 'Dm', 'E7', 'Am'], 16),
        ('chorus', 'Coro', ['F', 'G', 'C', 'Am', 'F', 'G', 'C', 'C'], 16), ('verse', 'Estrofa', ['Am', 'Dm', 'G', 'C', 'F', 'Dm', 'E7', 'Am'], 16),
        ('chorus', 'Coro', ['F', 'G', 'C', 'Am', 'F', 'G', 'C', 'C'], 16), ('outro', 'Final', ['C', 'G'], 4)]),
    dict(name='aaba_silencio', bpm=120, key=5, lead_in=1.4, form=[   # sin intro, empieza tras silencio
        ('verse', 'A', ['C', 'Am', 'Dm', 'G7', 'C', 'Am', 'Dm', 'G7'], 8), ('verse', 'A', ['C', 'Am', 'Dm', 'G7', 'C', 'Am', 'Dm', 'G7'], 8),
        ('bridge', 'B', ['F', 'F', 'C', 'C', 'D7', 'D7', 'G7', 'G7'], 8), ('verse', 'A', ['C', 'Am', 'Dm', 'G7', 'C', 'Am', 'Dm', 'G7'], 8),
        ('solo', 'Solo', ['C', 'Am', 'Dm', 'G7', 'C', 'Am', 'Dm', 'G7'], 8), ('bridge', 'B', ['F', 'F', 'C', 'C', 'D7', 'D7', 'G7', 'G7'], 8),
        ('verse', 'A', ['C', 'Am', 'Dm', 'G7', 'C', 'Am', 'Dm', 'G7'], 8)]),
    dict(name='balada_coro16', bpm=72, key=4, form=[
        ('intro', 'Intro', ['Em', 'C'], 2), ('verse', 'Estrofa', ['Em', 'C', 'G', 'D'], 8), ('chorus', 'Coro', ['C', 'D', 'G', 'Em', 'C', 'D', 'G', 'G'], 16),
        ('verse', 'Estrofa', ['Em', 'C', 'G', 'D'], 8), ('chorus', 'Coro', ['C', 'D', 'G', 'Em', 'C', 'D', 'G', 'G'], 16),
        ('bridge', 'Puente', ['Am', 'Bm', 'C', 'D'], 8), ('chorus', 'Coro', ['C', 'D', 'G', 'Em', 'C', 'D', 'G', 'G'], 16)]),
    dict(name='rock_rapido', bpm=148, key=0, form=[
        ('intro', 'Intro', ['E', 'D', 'A', 'E'], 8), ('verse', 'Estrofa', ['E', 'E', 'D', 'A'], 16), ('chorus', 'Coro', ['A', 'B', 'E', 'C#m'], 8),
        ('verse', 'Estrofa', ['E', 'E', 'D', 'A'], 16), ('chorus', 'Coro', ['A', 'B', 'E', 'C#m'], 8), ('solo', 'Solo', ['E', 'D', 'A', 'E'], 16),
        ('chorus', 'Coro', ['A', 'B', 'E', 'C#m'], 8), ('chorus', 'Coro', ['A', 'B', 'E', 'C#m'], 8), ('outro', 'Final', ['E'], 2)]),
    dict(name='blues_12', bpm=110, key=7, form=[
        ('intro', 'Intro', ['G7', 'C7', 'G7', 'D7'], 4),
        ('verse', 'Estrofa', ['G7', 'G7', 'G7', 'G7', 'C7', 'C7', 'G7', 'G7', 'D7', 'C7', 'G7', 'D7'], 12),
        ('verse', 'Estrofa', ['G7', 'G7', 'G7', 'G7', 'C7', 'C7', 'G7', 'G7', 'D7', 'C7', 'G7', 'D7'], 12),
        ('solo', 'Solo', ['G7', 'G7', 'G7', 'G7', 'C7', 'C7', 'G7', 'G7', 'D7', 'C7', 'G7', 'D7'], 12),
        ('verse', 'Estrofa', ['G7', 'G7', 'G7', 'G7', 'C7', 'C7', 'G7', 'G7', 'D7', 'C7', 'G7', 'D7'], 12), ('outro', 'Final', ['G7'], 2)]),
    dict(name='pop_sin_intro', bpm=116, key=10, form=[   # empieza directo en la estrofa y termina en coro
        ('verse', 'Estrofa', ['Am', 'F', 'C', 'G'], 8), ('chorus', 'Coro', ['F', 'C', 'G', 'Am'], 8), ('verse', 'Estrofa', ['Am', 'F', 'C', 'G'], 8),
        ('chorus', 'Coro', ['F', 'C', 'G', 'Am'], 8), ('bridge', 'Puente', ['Dm', 'Em', 'F', 'G'], 8), ('chorus', 'Coro', ['F', 'C', 'G', 'Am'], 8),
        ('chorus', 'Coro', ['F', 'C', 'G', 'Am'], 8)]),
]

# ---- key changes and post-choruses (Estrellitas-like forms)
VE = ['A', 'A', 'G', 'G', 'D', 'D', 'A', 'Em']; CE = ['D', 'D', 'A', 'A', 'Em', 'G', 'A', 'G']; HE = ['D', 'D', 'A7', 'A7', 'D', 'F#m', 'A7', 'A7']
SONGS4 = [
    dict(name='mod_postcoro', bpm=122, key=0, form=[
        ('verse', 'Estrofa', VE, 8), ('verse', 'Estrofa', VE, 8), ('chorus', 'Coro', CE, 16), ('post', 'Post-coro', HE, 8),
        ('verse', 'Estrofa', VE, 8), ('verse', 'Estrofa', VE, 8), ('chorus', 'Coro', CE, 16), ('post', 'Post-coro', HE, 8),
        ('chorus', 'Coro', CE, 16, 2), ('post', 'Post-coro', HE, 16, 2)]),
    dict(name='pop_modula', bpm=104, key=5, form=[
        ('intro', 'Intro', C1, 4), ('verse', 'Estrofa', V1, 8), ('chorus', 'Coro', C1, 8), ('verse', 'Estrofa', V1, 8),
        ('chorus', 'Coro', C1, 8), ('bridge', 'Puente', B1, 8), ('chorus', 'Coro', C1, 8, 1), ('chorus', 'Coro', C1, 8, 1), ('outro', 'Final', C1, 4, 1)]),
    dict(name='balada_modula', bpm=76, key=9, form=[
        ('verse', 'Estrofa', ['Am', 'F', 'C', 'G'], 8), ('pre', 'Pre-coro', P1, 4), ('chorus', 'Coro', ['F', 'G', 'Em', 'Am'], 8),
        ('verse', 'Estrofa', ['Am', 'F', 'C', 'G'], 8), ('pre', 'Pre-coro', P1, 4), ('chorus', 'Coro', ['F', 'G', 'Em', 'Am'], 8),
        ('chorus', 'Coro', ['F', 'G', 'Em', 'Am'], 8, 2), ('chorus', 'Coro', ['F', 'G', 'Em', 'Am'], 8, 2)]),
    dict(name='postcoro_sin_mod', bpm=96, key=3, form=[
        ('intro', 'Intro', HE, 4), ('verse', 'Estrofa', VE, 8), ('chorus', 'Coro', CE, 8), ('post', 'Post-coro', HE, 4),
        ('verse', 'Estrofa', VE, 8), ('chorus', 'Coro', CE, 8), ('post', 'Post-coro', HE, 4), ('bridge', 'Puente', B1, 8),
        ('chorus', 'Coro', CE, 8), ('post', 'Post-coro', HE, 8)]),
]

# ---- random songs (held-out set): random forms, progressions, tempos, arrangements, melody that changes per verse
PROGS = [['C','G','Am','F'],['Am','F','C','G'],['F','G','C','Am'],['C','Am','F','G'],['Dm','G','C','Am'],['Em','C','G','D'],
         ['G','D','Em','C'],['C','F','G','F'],['Am','Dm','E7','Am'],['F','C','Dm','Bb'],['C','Em','F','G'],['Am','G','F','E7'],
         ['D','A','Bm','G'],['Cmaj7','Am7','Dm7','G7'],['Em','D','C','B7'],['Bb','F','Gm','Eb']]
FORMS = [
    [('intro',4),('verse',8),('chorus',8),('verse',8),('chorus',8),('bridge',8),('chorus',8),('outro',4)],
    [('verse',16),('chorus',8),('verse',16),('chorus',8),('solo',8),('chorus',8),('chorus',8)],
    [('intro',8),('verse',8),('pre',4),('chorus',8),('verse',8),('pre',4),('chorus',8),('bridge',8),('chorus',8)],
    [('intro',2),('verse',8),('verse',8),('chorus',8),('verse',8),('chorus',8),('outro',8)],
    [('verse',8),('pre',8),('chorus',8),('verse',8),('pre',8),('chorus',8),('bridge',4),('chorus',16)],
    [('intro',4),('chorus',8),('verse',8),('chorus',8),('verse',8),('chorus',8),('outro',4)],
    [('intro',4),('verse',12),('chorus',8),('verse',12),('chorus',8),('solo',12),('chorus',8),('outro',2)],
]
LABEL = {'intro':'Intro','verse':'Estrofa','pre':'Pre-coro','chorus':'Coro','bridge':'Puente','solo':'Solo','outro':'Final'}
def random_songs(seed, count):
    rr = np.random.default_rng(seed); out = []
    for i in range(count):
        form = FORMS[rr.integers(len(FORMS))]
        kinds = sorted(set(k for k, _ in form))
        picks = rr.choice(len(PROGS), size=len(kinds), replace=False)
        prog = {k: PROGS[p] for k, p in zip(kinds, picks)}
        if rr.random() < 0.3 and 'chorus' in prog: prog['chorus'] = prog['verse']   # verse and chorus on the same chords
        if 'intro' in prog and rr.random() < 0.6: prog['intro'] = prog.get('chorus', prog['intro'])
        if 'outro' in prog and rr.random() < 0.6: prog['outro'] = prog.get('chorus', prog['outro'])
        meter = 3 if rr.random() < 0.15 else 4
        spec = dict(name='r%d_%02d' % (seed, i), bpm=int(rr.integers(70, 160)), meter=meter, key=int(rr.integers(12)),
                    pickup=int(rr.choice([0, 0, 0, 1, 2])), lead_in=float(rr.choice([0, 0, 0.6, 1.5])), jitter=0.012,
                    gain={k: float(rr.uniform(0.8, 1.15)) for k in kinds},
                    form=[(k, LABEL[k], prog[k], nb) for k, nb in form])
        out.append(spec)
    return out

if __name__ == '__main__':
    od = sys.argv[1]; os.makedirs(od, exist_ok=True)
    only = sys.argv[2:]
    lst = SONGS
    if only and only[0] == 'set4': lst = SONGS4; only = []
    if only and only[0].startswith('random:'):
        _, sd, cnt = only[0].split(':'); lst = random_songs(int(sd), int(cnt)); only = []
    for s in lst:
        if only and s['name'] not in only: continue
        x, truth, dur = render(s)
        write(os.path.join(od, s['name'] + '.wav'), x)
        json.dump({'name': s['name'], 'bpm': s['bpm'], 'meter': s.get('meter', 4), 'duration': dur, 'sections': truth},
                  open(os.path.join(od, s['name'] + '.truth.json'), 'w'), indent=1)
        print(s['name'], round(dur, 1), 's', len(truth), 'secciones')

