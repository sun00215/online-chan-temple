import { Server } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { createServer } from 'http';
import { TempleRoom } from './TempleRoom';

const port = Number(process.env.PORT ?? 2567);
const http = createServer((req, res) => {
  if (req.url === '/health') { res.writeHead(200); res.end('ok'); return; }
  res.writeHead(404); res.end();
});
const gameServer = new Server({ transport: new WebSocketTransport({ server: http }) });
gameServer.define('temple', TempleRoom);
gameServer.listen(port).then(() => console.log(`禅寺多人服务已启动 ws://localhost:${port}`));
