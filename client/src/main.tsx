import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(<App />);

// React 和模型都起来以后，淡出加载页
const boot = document.getElementById('boot');
if (boot) setTimeout(() => { boot.classList.add('out'); setTimeout(() => boot.remove(), 900); }, 900);

// 调试用：在控制台里查看位置与状态
import { local, useStore } from './store';
import { others } from './store';
(window as any).__dbg = { local, useStore, others };
import * as intents from './world/intents';
import * as player from './world/Player';
(window as any).__dbg.intents = intents;
import('./world/Cats').then((m) => { (window as any).__dbg.cats = m; });
(window as any).__dbg.player = player;
import * as interact from './world/interact';
(window as any).__dbg.interact = interact;
