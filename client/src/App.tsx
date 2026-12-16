import { useStore } from './store';
import { Scene } from './world/Scene';
import { HUD } from './ui/HUD';
import { Select } from './ui/Select';
import { Director } from './ui/Director';

export function App() {
  const entered = useStore((s) => s.entered);
  if (!entered) return <Select />;
  return (
    <>
      <Scene />
      <HUD />
      <Director />
    </>
  );
}
