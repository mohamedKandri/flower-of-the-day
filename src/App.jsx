import LilyCanvas from './components/LilyCanvas.jsx';
import Caption from './components/Caption.jsx';
import { currentFlower } from './flowers.js';

const flower = currentFlower();

export default function App() {
  return (
    <main className="stage" data-flower={flower.id}>
      <LilyCanvas flower={flower} />
      <Caption />
    </main>
  );
}
