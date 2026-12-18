import { useEffect, useRef, useState } from 'react';
import { GardenScene } from '../garden/GardenScene.js';
import Caption from './Caption.jsx';

const coarse = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

/** The garden of every day's flower, with the caption and the way back. */
export default function GardenView({ days }) {
  const hostRef = useRef(null);
  const sceneRef = useRef(null);
  const [focus, setFocus] = useState(null);
  const [visits, setVisits] = useState(0);

  useEffect(() => {
    const scene = new GardenScene(hostRef.current, days, {
      onChange: ({ day }) => {
        setFocus(day);
        setVisits((n) => n + 1);
      },
    });
    sceneRef.current = scene;
    if (import.meta.env.DEV) {
      // dev only: ?_focus=<patch index> walks straight to a patch (for screenshots)
      window.__garden = scene;
      const f = new URLSearchParams(window.location.search).get('_focus');
      if (f != null) {
        const wait = setInterval(() => {
          if (scene.mode !== 'field') return;
          clearInterval(wait);
          scene.focus(scene.garden.patches[Number(f)]);
        }, 200);
      }
    }
    scene.start();
    return () => scene.dispose();
  }, [days]);

  const label = focus
    ? focus.flower.label
    : `A garden of every flower of the day so far, drawn from points in real time. ${coarse ? 'Tap' : 'Click'} a patch to step closer.`;

  return (
    <main className={`stage garden${focus ? ' is-focus' : ''}`} data-flower={focus ? focus.flower.id : 'garden'}>
      <div ref={hostRef} className="canvas-host" aria-label={label} role="img" />
      <button type="button" className="garden-back" onClick={() => sceneRef.current?.back()} tabIndex={focus ? 0 : -1}>
        ← back to the garden
      </button>
      {focus ? (
        <Caption
          key={`f${visits}`}
          delay={1.2}
          text={focus.today ? 'this is ur flower of the day' : `this was ur flower of ${focus.label}`}
          note={`${focus.label} · ${focus.flower.name}`}
        />
      ) : (
        <Caption
          key={`g${visits}`}
          delay={visits ? 0.4 : 2.6}
          text="this is ur garden of flowers"
          note={`${coarse ? 'tap' : 'click'} any flower to step closer`}
        />
      )}
    </main>
  );
}
