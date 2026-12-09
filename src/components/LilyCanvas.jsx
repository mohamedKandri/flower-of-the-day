import { useEffect, useRef } from 'react';
import { LilyScene } from '../scene/LilyScene.js';

export default function LilyCanvas({ flower }) {
  const hostRef = useRef(null);

  useEffect(() => {
    const scene = new LilyScene(hostRef.current, flower.Bouquet);
    scene.start();
    return () => scene.dispose();
  }, [flower]);

  return <div ref={hostRef} className="canvas-host" aria-label={flower.label} role="img" />;
}
