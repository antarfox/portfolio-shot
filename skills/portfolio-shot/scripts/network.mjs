import http from 'node:http';
import net from 'node:net';
import { lookup } from 'node:dns/promises';

export function isPublicIPv4(ip) {
  if (net.isIP(ip) !== 4) return false;
  const [a,b,c] = ip.split('.').map(Number);
  return !(
    a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 192 && b === 88 && c === 99) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113)
  );
}

export function parseTarget(input) {
  if (typeof input !== 'string' || input.length > 2048) throw new Error('Enter a valid public URL.');
  let u; try { u = new URL(input.trim()); } catch { throw new Error('Enter a complete URL, including https://.'); }
  const host = u.hostname.replace(/\.$/, '').toLowerCase();
  if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password) throw new Error('Only public HTTP(S) URLs without credentials are supported.');
  if (u.port || !host || (!host.includes('.') && !net.isIP(host)) || /(^|\.)(localhost|local|internal|lan|home|onion|test|invalid|example|arpa)$/.test(host)) throw new Error('Only public sites on standard HTTP(S) ports are supported.');
  if (net.isIP(host) && !isPublicIPv4(host)) throw new Error('Local, private and reserved network addresses are blocked.');
  if (host.includes(':') || host.includes('[')) throw new Error('IPv6-only targets are not supported.');
  u.hostname = host;
  u.hash = '';
  return u;
}

export async function resolvePublic(host) {
  if (net.isIP(host)) {
    if (!isPublicIPv4(host)) throw new Error('Network address is blocked.');
    return host;
  }
  const records = await lookup(host, {all:true, family:4});
  if (!records.length || records.some(record => !isPublicIPv4(record.address))) throw new Error('Target resolves to a blocked network address.');
  return records[0].address; // Pin the validated address to the socket; no second DNS lookup.
}

// All browser HTTP and HTTPS requests use this loopback-only proxy. HTTPS remains encrypted end to end.
export async function startPublicProxy() {
  const sockets = new Set();
  const track = socket => { sockets.add(socket); socket.once('close', () => sockets.delete(socket)); };
  const server = http.createServer(async (req,res) => {
    try {
      const u = parseTarget(req.url);
      if (u.protocol !== 'http:' || !['GET','HEAD'].includes(req.method)) throw new Error();
      const address = await resolvePublic(u.hostname);
      const headers = {...req.headers, host:u.host, connection:'close'};
      for (const key of ['proxy-authorization','proxy-connection','upgrade']) delete headers[key];
      const upstream = http.request({hostname:address, port:80, path:u.pathname+u.search, method:req.method, headers, timeout:20000}, response => {
        res.writeHead(response.statusCode, response.headers);
        response.pipe(res);
      });
      upstream.on('timeout', () => upstream.destroy());
      upstream.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end(); });
      req.on('aborted', () => upstream.destroy());
      upstream.end();
    } catch { if (!res.headersSent) res.writeHead(403); res.end(); }
  });
  server.on('connection',track);
  server.on('connect',async (req,client,head) => {
    try {
      if (!/^[a-zA-Z0-9.-]+:443$/.test(req.url)) throw new Error();
      const u = parseTarget('https://'+req.url);
      const address = await resolvePublic(u.hostname);
      if (client.destroyed) return;
      const upstream = net.connect({host:address,port:443}, () => {
        if (client.destroyed) { upstream.destroy(); return; }
        client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        if (head.length) upstream.write(head);
        upstream.pipe(client); client.pipe(upstream);
      });
      track(upstream);
      upstream.setTimeout(60000,()=>upstream.destroy());
      upstream.on('error',()=>client.destroy());
      client.on('error',()=>upstream.destroy());
      client.on('close',()=>upstream.destroy());
      upstream.on('close',()=>client.destroy());
    } catch { client.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); }
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
  return { url:'http://127.0.0.1:'+server.address().port, close:()=>{server.close();for(const socket of sockets)socket.destroy()} };
}
