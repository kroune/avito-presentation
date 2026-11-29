import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import architectureSource from '../architecture.svg?raw';

const QaCanvas = lazy(() => import('./QaCanvas.jsx'));
const FULL_VIEW = [0, 0, 4613.846071636623, 1862.599161144844];
const LAST_SLIDE = 7;
const EXPORT_MODE = new URLSearchParams(window.location.search).has('export');
const svgDocument = new DOMParser().parseFromString(architectureSource, 'image/svg+xml');
const architectureMarkup = svgDocument.documentElement.innerHTML;

const slides = [
  { layout: 'title' },
  {
    title: 'Артефакт → проверка → feedback',
    view: [-30, 870, 910, 920],
    fade: false,
  },
  {
    title: 'Два режима генерации тестов. Остальное заполняем fuzzer’ом',
    view: [1255, 15, 1240, 690],
    cue: <><code>ValidatorIO = testlib</code><code>GeneratorIO = jngen</code></>,
  },
  {
    title: 'Тесты LLM в приоритете, остальное время гоняем тесты fuzzer’а',
    view: [1725, -10, 1775, 555],
    masks: [[2500, 520, 1050, 30]],
    cue: <><span>90 s head start · приоритет model queue</span><span>warnings + verdicts возвращаются в сессию</span></>,
    metric: '42–44/50',
    metricLabel: 'без attack-запросов к LLM',
  },
  {
    title: 'Candidate → доказательство',
    view: [1250, 700, 1310, 1200],
    cue: <><code>spec OK · reference OK · target fails</code><span>multi-answer → output checker · cross-gating</span></>,
  },
  {
    title: 'Локальная проверка',
    view: [2520, 475, 1200, 785],
    masks: [[2800, 475, 500, 52]],
    cue: <><span>compile/run cache · CPU time · judge environment</span><span>результат уходит и в gate, и в LLM feedback</span><span>у C++ и Python разная калибровка TL</span></>,
  },
  {
    title: 'Только HACKED останавливает работу',
    view: [2050, 900, 2620, 990],
    masks: [[2050, 900, 1670, 362]],
    cue: <><span>≤ 1 PENDING · NOT_HACKED → next candidate</span><span>cleanup гасит стратегии и LLM-сессии</span></>,
  },
  {
    title: 'Вся система',
    view: FULL_VIEW,
    layout: 'map',
    cue: <><code>spec → fuzz → attack → gate → submit</code></>,
    metric: '48/50',
    metricLabel: 'итоговый local evaluation',
  },
];

const hotspots = [
  { target: 1, label: 'Generation feedback loop', rect: [0, 900, 800, 900] },
  { target: 2, label: 'Bidirectional spec', rect: [1300, 40, 1050, 760] },
  { target: 3, label: 'LLM attack queue', rect: [2700, 20, 850, 650] },
  { target: 4, label: 'Gate', rect: [1250, 780, 1100, 1050] },
  { target: 5, label: 'Runner', rect: [2450, 500, 1250, 900] },
  { target: 6, label: 'Contest lifecycle', rect: [2100, 1500, 2600, 330] },
  { target: 6, label: 'Cleanup', rect: [3900, 950, 690, 570] },
];

function ArrowIcon({ direction = 'right' }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={direction === 'left' ? 'flip' : ''}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

const FADE_PX = 36;

function Architecture({ index, onHotspot }) {
  const svgRef = useRef(null);
  const clipRef = useRef(null);
  const fadeRef = useRef(null);
  const currentView = useRef([...FULL_VIEW]);

  useEffect(() => {
    const svg = svgRef.current;
    const target = slides[index].view || FULL_VIEW;
    const from = [...currentView.current];
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = reduceMotion ? 0 : 900;
    const fadeEnabled = slides[index].layout !== 'map' && slides[index].fade !== false;
    let frame;
    let cancelled = false;

    const draw = (view) => {
      currentView.current = view;
      svg?.setAttribute('viewBox', view.join(' '));
      clipRef.current?.setAttribute('x', view[0]);
      clipRef.current?.setAttribute('y', view[1]);
      clipRef.current?.setAttribute('width', view[2]);
      clipRef.current?.setAttribute('height', view[3]);

      const fade = fadeRef.current;
      if (!fade || !svg) return;
      if (!fadeEnabled) {
        fade.setAttribute('display', 'none');
        return;
      }
      // Fade width is constant on screen, so convert it into user units of the current view.
      const box = svg.getBoundingClientRect();
      const scale = Math.min(box.width / view[2], box.height / view[3]) || 1;
      const size = FADE_PX / scale;
      const [x, y, w, h] = view;
      const [left, right, top, bottom] = fade.children;
      fade.removeAttribute('display');
      left.setAttribute('x', x); left.setAttribute('y', y); left.setAttribute('width', size); left.setAttribute('height', h);
      right.setAttribute('x', x + w - size); right.setAttribute('y', y); right.setAttribute('width', size); right.setAttribute('height', h);
      top.setAttribute('x', x); top.setAttribute('y', y); top.setAttribute('width', w); top.setAttribute('height', size);
      bottom.setAttribute('x', x); bottom.setAttribute('y', y + h - size); bottom.setAttribute('width', w); bottom.setAttribute('height', size);
    };

    if (duration === 0) {
      draw(target);
      return;
    }

    const startedAt = performance.now();
    const tick = (now) => {
      if (cancelled) return;
      const t = Math.min(1, (now - startedAt) / duration);
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      draw(target.map((value, i) => from[i] + (value - from[i]) * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [index]);

  return (
    <div className={`architecture ${index === 0 ? 'architecture--hidden' : ''}`}>
      <svg
        ref={svgRef}
        className="architecture__svg"
        viewBox={FULL_VIEW.join(' ')}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Архитектура hackagent"
      >
        <defs>
          <clipPath id="presentation-crop" clipPathUnits="userSpaceOnUse">
            <rect ref={clipRef} x={FULL_VIEW[0]} y={FULL_VIEW[1]} width={FULL_VIEW[2]} height={FULL_VIEW[3]} />
          </clipPath>
          <linearGradient id="fade-left" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="fade-right" x1="1" y1="0" x2="0" y2="0">
            <stop offset="0" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="fade-top" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="fade-bottom" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <g clipPath="url(#presentation-crop)">
          <g dangerouslySetInnerHTML={{ __html: architectureMarkup }} />
        </g>
        {slides[index].masks?.map((rect) => (
          <rect key={rect.join('-')} className="scene-mask" x={rect[0]} y={rect[1]} width={rect[2]} height={rect[3]} />
        ))}
        <g ref={fadeRef} className="edge-fade" display="none">
          <rect fill="url(#fade-left)" />
          <rect fill="url(#fade-right)" />
          <rect fill="url(#fade-top)" />
          <rect fill="url(#fade-bottom)" />
        </g>
        {index === LAST_SLIDE && (
          <g className="map-hotspots">
            {hotspots.map(({ target, label, rect }) => (
              <rect
                key={`${target}-${label}`}
                x={rect[0]}
                y={rect[1]}
                width={rect[2]}
                height={rect[3]}
                rx="28"
                onClick={(event) => {
                  event.stopPropagation();
                  onHotspot(target);
                }}
              >
                <title>{label}</title>
              </rect>
            ))}
          </g>
        )}
      </svg>
    </div>
  );
}

function Help({ onClose }) {
  return (
    <div className="help-backdrop" onClick={onClose}>
      <div className="help" onClick={(event) => event.stopPropagation()}>
        <div className="help__head"><span>Навигация</span><button onClick={onClose} aria-label="Закрыть">×</button></div>
        <dl>
          <div><dt>→ / Space / click</dt><dd>следующее состояние</dd></div>
          <div><dt>←</dt><dd>предыдущее состояние</dd></div>
          <div><dt>0</dt><dd>полная схема / назад</dd></div>
          <div><dt>H</dt><dd>скрыть подсказки</dd></div>
          <div><dt>E</dt><dd>Excalidraw на финальной схеме</dd></div>
          <div><dt>F</dt><dd>полноэкранный режим</dd></div>
        </dl>
        <p>На полной схеме блоки кликабельны.</p>
      </div>
    </div>
  );
}

export default function App() {
  const [index, setIndex] = useState(() => {
    const fromHash = Number(window.location.hash.slice(1));
    return Number.isInteger(fromHash) && fromHash >= 1 && fromHash <= LAST_SLIDE ? fromHash : 0;
  });
  const [mode, setMode] = useState('presentation');
  const [cuesVisible, setCuesVisible] = useState(true);
  const [helpVisible, setHelpVisible] = useState(false);
  const mapReturn = useRef(1);

  const goTo = useCallback((next) => {
    setIndex(Math.max(0, Math.min(LAST_SLIDE, next)));
  }, []);
  const next = useCallback(() => setIndex((value) => Math.min(LAST_SLIDE, value + 1)), []);
  const previous = useCallback(() => setIndex((value) => Math.max(0, value - 1)), []);
  const toggleMap = useCallback(() => {
    setIndex((value) => {
      if (value === LAST_SLIDE) return mapReturn.current;
      mapReturn.current = value || 1;
      return LAST_SLIDE;
    });
  }, []);

  useEffect(() => {
    const syncFromHash = () => {
      const fromHash = Number(window.location.hash.slice(1));
      setIndex(Number.isInteger(fromHash) && fromHash >= 1 && fromHash <= LAST_SLIDE ? fromHash : 0);
    };
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, []);

  useEffect(() => {
    window.history.replaceState(null, '', index ? `#${index}` : window.location.pathname);
    document.title = index
      ? `${slides[index].title} — hackagent`
      : 'Как найти 44/50 контртестов без LLM?';
  }, [index]);

  useEffect(() => {
    if (mode !== 'presentation') return;
    const onKeyDown = (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'ArrowRight' || event.key === 'PageDown' || event.key === ' ') {
        event.preventDefault();
        next();
      } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
        event.preventDefault();
        previous();
      } else if (event.key === 'Home') {
        goTo(0);
      } else if (event.key === 'End' || event.key === '0') {
        event.preventDefault();
        toggleMap();
      } else if (event.key.toLowerCase() === 'h') {
        setCuesVisible((value) => !value);
      } else if (event.key.toLowerCase() === 'e' && index === LAST_SLIDE) {
        setMode('editor');
      } else if (event.key.toLowerCase() === 'f') {
        if (document.fullscreenElement) document.exitFullscreen();
        else document.documentElement.requestFullscreen?.();
      } else if (event.key === '?') {
        setHelpVisible(true);
      } else if (event.key === 'Escape') {
        setHelpVisible(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goTo, index, mode, next, previous, toggleMap]);

  useEffect(() => {
    let touchStart = null;
    const onTouchStart = (event) => { touchStart = event.changedTouches[0].clientX; };
    const onTouchEnd = (event) => {
      if (touchStart === null || mode !== 'presentation' || helpVisible) return;
      const delta = event.changedTouches[0].clientX - touchStart;
      if (Math.abs(delta) > 60) delta < 0 ? next() : previous();
      touchStart = null;
    };
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [helpVisible, mode, next, previous]);

  if (mode === 'editor') {
    return (
      <main className="qa-mode">
        <div className="qa-toolbar">
          <button className="qa-back" onClick={() => setMode('presentation')}><ArrowIcon direction="left" /> к презентации</button>
          <span>Q&amp;A · полная сцена Excalidraw</span>
        </div>
        <div className="qa-editor">
          <Suspense fallback={<div className="editor-loading">Загружаем Excalidraw…</div>}>
            <QaCanvas />
          </Suspense>
        </div>
      </main>
    );
  }

  const slide = slides[index];

  return (
    <main
      className={`deck layout-${slide.layout || 'focus'} ${cuesVisible ? '' : 'cues-hidden'} ${EXPORT_MODE ? 'export' : ''}`}
      onClick={(event) => {
        if (helpVisible || event.target.closest('button, a')) return;
        if (index < LAST_SLIDE) next();
      }}
    >
      <div className="ambient ambient--one" />
      <div className="ambient ambient--two" />
      <Architecture index={index} onHotspot={goTo} />

      {index === 0 ? (
        <header className="title-slide" key="title">
          <h1>Как найти <span>44/50</span><br />контртестов без LLM?</h1>
        </header>
      ) : (
        <header className="slide-header" key={index}>
          <span className="slide-header__index">{String(index).padStart(2, '0')}</span>
          <h2>{slide.title}</h2>
        </header>
      )}

      {index > 0 && (slide.cue || slide.metric || index === LAST_SLIDE) && (
        <aside className="cue" key={`cue-${index}`}>
          <div className="cue__notes">{slide.cue}</div>
          {slide.metric && (
            <div className="metric">
              <strong>{slide.metric}</strong>
              <span>{slide.metricLabel}</span>
            </div>
          )}
          {index === LAST_SLIDE && (
            <button className="editor-launch" onClick={() => setMode('editor')}>
              Открыть в Excalidraw <span>↗</span>
            </button>
          )}
        </aside>
      )}

      <div className="slide-number">{index === 0 ? 'hackagent' : `${index} / ${LAST_SLIDE}`}</div>
      <nav className="controls" aria-label="Навигация по презентации" onClick={(event) => event.stopPropagation()}>
        <button onClick={previous} disabled={index === 0} aria-label="Назад"><ArrowIcon direction="left" /></button>
        <button onClick={index === LAST_SLIDE ? toggleMap : next} disabled={index === LAST_SLIDE} aria-label="Вперёд"><ArrowIcon /></button>
        <button className={`map-button ${index === LAST_SLIDE ? 'active' : ''}`} onClick={toggleMap} aria-label="Полная схема" title="Полная схема (0)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="7" height="6" rx="1" /><rect x="14" y="4" width="7" height="6" rx="1" /><rect x="3" y="14" width="7" height="6" rx="1" /><rect x="14" y="14" width="7" height="6" rx="1" /></svg>
        </button>
        <button className="help-button" onClick={() => setHelpVisible(true)} aria-label="Горячие клавиши">?</button>
      </nav>
      <div className="progress" aria-hidden="true"><span style={{ width: `${(index / LAST_SLIDE) * 100}%` }} /></div>
      {helpVisible && <Help onClose={() => setHelpVisible(false)} />}
    </main>
  );
}
