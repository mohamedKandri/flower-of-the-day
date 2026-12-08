import { useEffect, useRef } from 'react';
import { LilyScene } from '../scene/LilyScene.js';

export default function LilyCanvas() {
  const hostRef = useRef(null);

  useEffect(() => {
    const scene = new LilyScene(hostRef.current);
    scene.start();
    return () => scene.dispose();
  }, []);

  return <div ref={hostRef} className="canvas-host" aria-label="A generative bouquet of pink lilies drawn from points in real time" role="img" />;
}
