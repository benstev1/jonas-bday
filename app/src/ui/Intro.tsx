import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Frame, Icon } from './components';
import { Onboarding, type FinishIntro } from './Onboarding';
import { PHOTOS } from './photos';
import { TypeIcon } from './TypeIcon';

/**
 * The birthday opening: a greeting, a welcome to the app, then picking what's in the bar.
 * Each move between pages plays its own transition: velvet curtains, then a champagne pour.
 * The move into the app itself (a gold iris and a toast) is played by App, since it outlives this.
 */

type Step = 'hello' | 'welcome' | 'setup';
type Fx = 'curtain' | 'pour';

/** When each transition has covered the screen and swaps the page beneath (ms), and when it is over. */
const FX: Record<Fx, { swap: number; end: number }> = {
  curtain: { swap: 760, end: 1750 },
  pour: { swap: 900, end: 1900 },
};

/** The toast into the app: covered, starts fading, gone (ms). */
export const CHEERS_MS = { cover: 800, reveal: 2000, end: 2700 };

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The corner radius of this iPhone's screen (pt, from Apple's display specs), plus a little so the gold edge
 * stays inside the curve. Keyed by screen size; iPhones with a home button, and other phones, stay square.
 */
const CORNERS: Record<string, number> = {
  '375x812': 44, // X, XS, 11 Pro, 12 mini, 13 mini
  '414x896': 42, // XR, XS Max, 11, 11 Pro Max
  '390x844': 48, // 12, 13, 14, 16e
  '428x926': 54, // 12 Pro Max, 13 Pro Max, 14 Plus
  '393x852': 55, // 14 Pro, 15, 15 Pro, 16
  '430x932': 55, // 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus
  '402x874': 62, // 16 Pro, 17, 17 Pro
  '420x912': 62, // Air
  '440x956': 62, // 16 Pro Max, 17 Pro Max
};
function screenCorner(): number {
  if (!/iPhone/.test(navigator.userAgent)) return 0;
  const w = Math.min(screen.width, screen.height), h = Math.max(screen.width, screen.height);
  const r = CORNERS[`${w}x${h}`] ?? (h >= 812 ? 55 : 0);
  return r ? r + 4 : 0;
}

/** Delay before an element plays its entrance, in seconds. */
const at = (s: number) => ({ '--d': `${s}s` }) as CSSProperties;

export function Intro({ onFinish }: { onFinish: FinishIntro }) {
  const [step, setStep] = useState<Step>('hello');
  const [fx, setFx] = useState<Fx>();
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);
  // Fetch the later photos now, so they're ready the moment their page or toast appears.
  useEffect(() => { for (const src of [PHOTOS.pour, PHOTOS.cheers]) new Image().src = src; }, []);

  const go = (next: Step, kind: Fx) => {
    if (fx) return;
    if (reducedMotion()) { setStep(next); return; }
    setFx(kind);
    timers.current.push(
      window.setTimeout(() => setStep(next), FX[kind].swap),
      window.setTimeout(() => setFx(undefined), FX[kind].end),
    );
  };

  return (
    <div
      className={'app ' + (step === 'setup' ? 'onboarding' : 'intro')}
      style={step === 'setup' ? undefined : ({ '--frame-r': `${screenCorner()}px` } as CSSProperties)}
    >
      <Frame />
      {step === 'hello' && <Hello onNext={() => go('welcome', 'curtain')} />}
      {step === 'welcome' && <Welcome onNext={() => go('setup', 'pour')} />}
      {step === 'setup' && <Onboarding onFinish={onFinish} />}
      {fx === 'curtain' && <Curtain />}
      {fx === 'pour' && <Pour />}
    </div>
  );
}

function Hello({ onNext }: { onNext: () => void }) {
  return (
    <div className="intro-page hello">
      <Sparkles />
      <div className="intro-copy">
        <p className="intro-hi reveal" style={at(0.3)}>Hi Jonas,</p>
        <h1 className="intro-title">
          <span className="word reveal" style={at(0.75)}>happy</span>{' '}
          <span className="word reveal" style={at(1.05)}>birthday!</span>
        </h1>
        <Flourish delay={1.5} />
        <button className="btn primary intro-next reveal" style={at(2.1)} onClick={onNext}>
          Continue<Icon name="chevron" />
        </button>
      </div>
      <img className="intro-photo" src={PHOTOS.hello} alt="Jonas" decoding="async" style={at(1.2)} />
    </div>
  );
}

const FEATURES = [
  { icon: 'drinks', text: 'find drink recipes,' },
  { icon: 'bar', text: 'manage your ingredients list,' },
  { icon: 'star', text: 'and save the ones you like!' },
];

function Welcome({ onNext }: { onNext: () => void }) {
  return (
    <div className="intro-page welcome">
      <Sparkles />
      <div className="intro-copy">
        <p className="intro-hi reveal" style={at(0.45)}>Welcome to your</p>
        <h1 className="intro-title brand"><span className="word reveal" style={at(0.7)}>BarCart,</span></h1>
        <Flourish delay={1.05} />
        <p className="intro-lead reveal" style={at(1.25)}>an app I built for you to</p>
        <ul className="intro-features">
          {FEATURES.map((f, i) => (
            <li key={f.icon} className="reveal" style={at(1.55 + i * 0.28)}>
              <span className="feature-badge"><Icon name={f.icon} /></span>
              {f.text}
            </li>
          ))}
        </ul>
      </div>
      <div className="intro-foot">
        <button className="btn primary block reveal" style={at(2.6)} onClick={onNext}>Let's get started</button>
      </div>
    </div>
  );
}

/** A thin gold rule that draws out from a diamond. */
function Flourish({ delay }: { delay: number }) {
  return <div className="flourish" style={at(delay)} aria-hidden="true"><i /><b /><i /></div>;
}

// Fixed positions so the sparkles don't jump around on re-render.
const SPARKS = Array.from({ length: 18 }, (_, i) => ({
  left: (i * 37 + 9) % 96, top: (i * 53 + 5) % 60, size: 7 + ((i * 7) % 10),
  delay: (i * 0.41) % 3.4, dur: 2.6 + (i % 5) * 0.45,
}));

function Sparkles() {
  return (
    <div className="sparkles" aria-hidden="true">
      {SPARKS.map((s, i) => (
        <i key={i} style={{ left: `${s.left}%`, top: `${s.top}%`, width: s.size, height: s.size, animationDelay: `${s.delay}s`, animationDuration: `${s.dur}s` }} />
      ))}
    </div>
  );
}

/** Velvet curtains close, a gold seal shows, and they part on the next page. */
function Curtain() {
  return (
    <div className="fx curtain" aria-hidden="true">
      <div className="curtain-panel l" />
      <div className="curtain-panel r" />
      <div className="curtain-seal"><TypeIcon type="sour" /></div>
    </div>
  );
}

const BUBBLES = Array.from({ length: 18 }, (_, i) => ({
  left: (i * 29 + 4) % 96, size: 5 + ((i * 5) % 10), delay: 0.1 + ((i * 0.17) % 1.1), dur: 1 + (i % 4) * 0.3,
}));

/** Champagne fills the screen from the bottom, bubbling, and drains away upward. */
function Pour() {
  return (
    <div className="fx pour" aria-hidden="true">
      <div className="pour-liquid">
        {BUBBLES.map((b, i) => (
          <i key={i} style={{ left: `${b.left}%`, width: b.size, height: b.size, animationDelay: `${b.delay}s`, animationDuration: `${b.dur}s` }} />
        ))}
      </div>
    </div>
  );
}

/** A gold iris opens from the button he tapped, he rises in raising a glass, it glints, then it fades onto the app. */
export function Cheers({ x, y, out }: { x: number; y: number; out: boolean }) {
  return (
    <div className={'fx cheers' + (out ? ' out' : '')} style={{ '--x': `${x}px`, '--y': `${y}px` } as CSSProperties} role="status">
      <p className="cheers-text">Cheers, Jonas!</p>
      <div className="cheers-photo" aria-hidden="true">
        <img src={PHOTOS.cheers} alt="" />
        <i className="spark" />
      </div>
    </div>
  );
}
