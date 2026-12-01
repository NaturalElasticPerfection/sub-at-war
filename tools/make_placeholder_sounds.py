"""
Makes the PLACEHOLDER sounds in www/audio/.
These are simple computer-generated noises so the game is not silent.
Replace any of them with real recordings (keep the same file name).

You do not need to run this. It is only here in case the placeholders
need to be made again:   python tools/make_placeholder_sounds.py
(needs Python with numpy, and ffmpeg for the mp3 conversion)
"""
import os, subprocess, wave
import numpy as np

SR = 22050
OUT = os.path.join(os.path.dirname(__file__), '..', 'www', 'audio')
rng = np.random.default_rng(1945)


def t(sec): return np.arange(int(SR * sec)) / SR
def noise(sec): return rng.uniform(-1, 1, int(SR * sec))


def lowpass(x, cutoff):
    a = np.exp(-2 * np.pi * cutoff / SR)
    y = np.empty_like(x); acc = 0.0
    for i, v in enumerate(x):
        acc = (1 - a) * v + a * acc; y[i] = acc
    return y


def highpass(x, cutoff): return x - lowpass(x, cutoff)
def env(sec, attack=0.01, release=0.3):
    n = int(SR * sec); e = np.ones(n)
    a = max(1, int(SR * attack)); r = max(1, int(SR * release))
    e[:a] = np.linspace(0, 1, a); e[-r:] *= np.linspace(1, 0, r)
    return e
def decay(sec, rate): return np.exp(-t(sec) * rate)
def norm(x, peak=0.8): m = np.max(np.abs(x)) or 1; return x / m * peak


def loopify(x, fade=0.4):
    # crossfade the end into the start so it loops without a click
    n = int(SR * fade); out = x[:-n].copy()
    out[:n] = out[:n] * np.linspace(0, 1, n) + x[-n:] * np.linspace(1, 0, n)
    return out


def save(name, x):
    x = norm(x)
    wav = os.path.join(OUT, name + '.wav')
    with wave.open(wav, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())
    mp3 = os.path.join(OUT, name + '.mp3')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-ac', '1', '-b:a', '64k', mp3], check=True)
    os.remove(wav)
    print('made', name + '.mp3')


def hum(sec, f, harmonics=4, wobble=0.0):
    tt = t(sec); x = np.zeros_like(tt)
    for h in range(1, harmonics + 1):
        x += np.sin(2 * np.pi * f * h * tt * (1 + wobble * np.sin(tt * 0.7))) / h
    return x


def thump(sec, f=50, rate=6):
    return np.sin(2 * np.pi * f * t(sec)) * decay(sec, rate)


def boom(sec=3.5, f=40):
    x = lowpass(noise(sec), 300) * decay(sec, 1.6) * 3 + thump(sec, f, 2) * 1.5
    return x


def bubbles(sec, count=60, low=300, high=900):
    x = np.zeros(int(SR * sec))
    for _ in range(count):
        s = rng.integers(0, len(x) - 3000); d = rng.uniform(0.02, 0.08); f = rng.uniform(low, high)
        tt = t(d); b = np.sin(2 * np.pi * f * tt * (1 + tt * 8)) * np.exp(-tt * 40)
        x[s:s + len(b)] += b * rng.uniform(0.3, 1)
    return x


def voice_like(sec, base=140, syllables=6, rough=0.0):
    # a mumbling, vowel-ish placeholder for crew voices
    tt = t(sec); x = np.zeros_like(tt)
    pitch = base * (1 + 0.15 * np.sin(tt * syllables * 2.1))
    phase = np.cumsum(2 * np.pi * pitch / SR)
    src = np.sign(np.sin(phase)) * 0.5 + np.sin(phase * 2) * 0.3
    amp = np.clip(np.sin(tt * np.pi * syllables), 0, 1) ** 0.7
    x = lowpass(src, 900) * amp
    if rough: x += lowpass(noise(sec), 1500) * amp * rough
    return x * env(sec, 0.02, 0.1)


def crowd(sec, n=6, base=120, rough=0.2):
    x = np.zeros(int(SR * sec))
    for _ in range(n):
        x += np.roll(voice_like(sec, base * rng.uniform(0.8, 1.6), rng.uniform(3, 7), rough), rng.integers(0, len(x)))
    return x


def ping(sec=2.5, f=1450):
    tt = t(sec); x = np.sin(2 * np.pi * f * tt) * np.exp(-tt * 2.2)
    echo = np.zeros_like(x); d = int(SR * 0.35); echo[d:] = x[:-d] * 0.35
    return x + echo


def make_all():
    os.makedirs(OUT, exist_ok=True)
    # menus
    save('menu_submarine_surfacing', lowpass(noise(5), 600) * np.linspace(0.2, 1, int(SR * 5)) * env(5, 0.3, 1.5) + bubbles(5, 120, 200, 600) * 0.6 + lowpass(noise(5), 2500) * np.concatenate([np.zeros(int(SR * 3)), np.linspace(0, 1, int(SR * 2))]) * 0.6)
    save('game_start_submarine_diving', lowpass(noise(5), 1200) * env(5, 0.05, 2.0) + bubbles(5, 150, 250, 800) + hum(5, 55) * 0.2 * env(5, 1, 1))
    save('ui_button_click', highpass(noise(0.06), 2000) * decay(0.06, 80) + np.sin(2 * np.pi * 900 * t(0.06)) * decay(0.06, 60))
    # ambience
    save('ambient_inside_submarine_hum_loop', loopify(hum(8.4, 60, 5) * 0.25 + lowpass(noise(8.4), 400) * 0.4 + bubbles(8.4, 10, 150, 300) * 0.15))
    save('ambient_surface_waves_loop', loopify(lowpass(noise(8.4), 700) * (0.6 + 0.4 * np.sin(t(8.4) * 2 * np.pi / 4)) + highpass(noise(8.4), 3000) * 0.1))
    save('ambient_storm_wind_loop', loopify(lowpass(highpass(noise(8.4), 200), 1400) * (0.5 + 0.5 * np.sin(t(8.4) * 1.3) ** 2)))
    save('ambient_deep_water_pressure_loop', loopify(lowpass(noise(8.4), 120) * 2 + hum(8.4, 32, 2, 0.05) * 0.4))
    # engines
    tt = t(4.4); diesel = np.sign(np.sin(2 * np.pi * 14 * tt)) * 0.3 + lowpass(noise(4.4), 400) * 0.6
    save('engine_diesel_surfaced_loop', loopify(lowpass(diesel, 600) + hum(4.4, 42, 6) * 0.3))
    save('engine_electric_motor_loop', loopify(hum(4.4, 110, 3) * 0.4 + np.sin(2 * np.pi * 440 * tt) * 0.06 + lowpass(noise(4.4), 800) * 0.2))
    # crew
    save('crew_chatter_background_loop', loopify(crowd(8.4, 5, 120, 0.1) * 0.6 + lowpass(noise(8.4), 300) * 0.2))
    save('crew_order_acknowledged_aye_aye', voice_like(0.8, 120, 2))
    save('crew_cheering_after_hit', crowd(2.5, 10, 180, 0.5) * env(2.5, 0.1, 0.8))
    save('crew_drunk_cheering', crowd(2.0, 6, 200, 0.6) * env(2.0, 0.05, 0.6))
    save('crew_drunk_yelling', voice_like(1.4, 240, 3, 0.8))
    save('crew_drunk_throwing_up', lowpass(noise(1.6), 500) * np.clip(np.sin(t(1.6) * np.pi * 3), 0, 1) + voice_like(1.6, 90, 2, 0.6) * 0.6)
    save('crew_drunk_angry_argument', voice_like(2.2, 150, 8, 0.5) + np.roll(voice_like(2.2, 190, 7, 0.5), 3000) + thump(2.2, 70, 20) * 0.5)
    save('crew_drunk_singing', voice_like(3.0, 160, 5) * (1 + 0.3 * np.sin(t(3.0) * 9)))
    save('rum_bottle_opened_and_poured', np.concatenate([highpass(noise(0.1), 1500) * decay(0.1, 30), lowpass(noise(1.2), 1800) * (0.5 + 0.5 * np.sin(t(1.2) * 60))]))
    # boat actions
    save('ballast_tanks_flooding_dive', lowpass(noise(3.5), 900) * env(3.5, 0.05, 1.5) + bubbles(3.5, 80))
    save('ballast_tanks_blowing_surface', highpass(noise(3.5), 600) * env(3.5, 0.02, 1.8) * 1.2 + bubbles(3.5, 60))
    save('periscope_raise_lower', hum(1.2, 180, 3) * env(1.2, 0.05, 0.2) * 0.5 + lowpass(noise(1.2), 600) * 0.3)
    save('torpedo_loading_into_tube', np.concatenate([thump(0.4, 90, 10), lowpass(noise(1.5), 500) * 0.5, thump(0.6, 60, 8) * 1.5]))
    save('torpedo_launch_whoosh', np.concatenate([thump(0.3, 45, 4) * 2, lowpass(noise(1.5), 1500) * decay(1.5, 2) + bubbles(1.5, 40)]))
    save('own_asdic_ping', ping(2.5, 1500))
    save('oxygen_and_oil_release_bubbles', bubbles(4.5, 300, 150, 700) + lowpass(noise(4.5), 400) * env(4.5, 0.2, 1.5))
    save('engines_starting', hum(2.5, 60, 4) * np.linspace(0, 1, int(SR * 2.5)) + lowpass(noise(2.5), 500) * 0.3)
    save('engines_shutting_down', hum(2.5, 60, 4) * np.linspace(1, 0, int(SR * 2.5)))
    save('surrender_white_flag_raised', lowpass(noise(2), 1200) * 0.3 + voice_like(2, 110, 3) * 0.6)
    # danger
    save('explosion_close_hull_shaking', boom(4.0, 35) + highpass(noise(4.0), 2500) * decay(4.0, 3) * 0.4)
    save('explosion_distant_rumble', lowpass(boom(5.0, 30), 200))
    save('depth_charge_splash_above', highpass(noise(0.8), 800) * decay(0.8, 5))
    save('enemy_asdic_ping_on_hull', ping(2.2, 1200) * 0.9)
    save('destroyer_gunfire', lowpass(noise(1.0), 900) * decay(1.0, 7) * 2 + thump(1.0, 55, 6))
    save('shell_splash_near_boat', highpass(noise(1.2), 500) * decay(1.2, 3))
    tt = t(2.4); save('damage_alarm_klaxon', np.sign(np.sin(2 * np.pi * 420 * tt)) * 0.4 * (np.sin(tt * np.pi * 2.5) > 0))
    save('hull_stress_creak_too_deep', lowpass(np.sin(2 * np.pi * (60 + 30 * t(2.5)) * t(2.5)) + noise(2.5) * 0.3, 300) * env(2.5, 0.4, 0.8))
    save('target_ship_breaking_up_sinking', lowpass(noise(7), 250) * env(7, 1, 3) + bubbles(7, 80, 100, 400))
    save('enemy_torpedo_incoming_propeller', (lowpass(noise(3), 3000) * (0.6 + 0.4 * np.sin(t(3) * 2 * np.pi * 45))) * np.linspace(0.3, 1, int(SR * 3)))
    # hydrophones
    save('hydrophone_background_static_loop', loopify(highpass(noise(6.4), 1000) * 0.4 + lowpass(noise(6.4), 200) * 0.3))
    tt = t(4.4)
    save('hydrophone_destroyer_propellers_loop', loopify(lowpass(noise(4.4), 1500) * (0.5 + 0.5 * np.sin(2 * np.pi * 5.5 * tt) ** 2) + hum(4.4, 90, 3) * 0.1))
    save('hydrophone_uboat_diesel_surfaced_loop', loopify(lowpass(np.sign(np.sin(2 * np.pi * 9 * tt)) * 0.5 + noise(4.4) * 0.3, 500)))
    misfire = np.resize((rng.uniform(0, 1, 30) > 0.8).repeat(SR // 6), len(tt)).astype(float)
    save('hydrophone_uboat_electric_misfiring_loop', loopify(hum(4.4, 75, 3) * 0.3 + lowpass(noise(4.4), 700) * (0.4 + 0.6 * np.sin(2 * np.pi * 2.5 * tt) ** 2) * 0.5 + thump(4.4, 40, 0) * misfire * 0.5))
    save('hydrophone_fishing_boat_engine_loop', loopify(lowpass(np.sign(np.sin(2 * np.pi * 4 * tt)) * 0.5 + noise(4.4) * 0.2, 400)))
    save('hydrophone_torpedo_running_loop', loopify(highpass(noise(3.4), 1500) * (0.6 + 0.4 * np.sin(2 * np.pi * 40 * t(3.4)))))


if __name__ == '__main__':
    make_all()
