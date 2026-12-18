import LilyCanvas from './components/LilyCanvas.jsx';
import Caption from './components/Caption.jsx';
import GardenView from './components/GardenView.jsx';
import { gardenDays, requestedFlower } from './flowers.js';

// ?flower=<id> still opens a single flower on its own page
const single = requestedFlower();
const days = gardenDays();

export default function App() {
  if (single) {
    return (
      <main className="stage" data-flower={single.id}>
        <LilyCanvas flower={single} />
        <Caption />
      </main>
    );
  }
  return <GardenView days={days} />;
}
