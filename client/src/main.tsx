import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(<App />);

// 调试用：在控制台里查看位置与状态
import { local, useStore } from './store';
import { others } from './store';
(window as any).__dbg = { local, useStore, others };
