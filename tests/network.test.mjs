import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {parseTarget,isPublicIPv4,startPublicProxy,resolvePublic} from '../src/network.mjs';
test('public URL accepted; embedded credentials, nonstandard ports, loopback and private IPs denied',()=>{
 assert.equal(parseTarget('https://www.example.com/a#fragment').href,'https://www.example.com/a');
 for(const u of ['file:///etc/passwd','ftp://example.com','http://127.0.0.1','http://2130706433','http://0x7f000001','http://10.1.2.3','http://172.16.0.1','http://192.168.1.1','http://[::1]','http://localhost','http://x.local','http://example.com:8080','https://guest:pass@example.com'])assert.throws(()=>parseTarget(u),u);
});
test('IP allowlist blocks special networks',()=>{for(const ip of ['0.0.0.0','100.64.1.1','169.254.169.254','192.0.2.1','198.18.0.1','198.51.100.1','203.0.113.4','224.0.0.1','255.255.255.255'])assert.equal(isPublicIPv4(ip),false,ip);assert.equal(isPublicIPv4('8.8.8.8'),true)});
test('private literal cannot resolve',async()=>{await assert.rejects(resolvePublic('127.0.0.1'))});
test('proxy denies private HTTP and CONNECT requests',async()=>{
 const proxy=await startPublicProxy();try{
 const port=Number(new URL(proxy.url).port);
 async function raw(req){return await new Promise((resolve,reject)=>{const socket=net.connect(port,'127.0.0.1',()=>socket.write(req));let data='';socket.on('data',s=>data+=s);socket.on('end',()=>resolve(data));socket.on('error',reject);socket.setTimeout(4000,()=>socket.destroy(new Error('timeout')))})}
 assert.match(await raw('GET http://127.0.0.1/ HTTP/1.0\r\nHost: 127.0.0.1\r\n\r\n'),/403/);
 assert.match(await raw('CONNECT 127.0.0.1:443 HTTP/1.1\r\nHost: 127.0.0.1:443\r\n\r\n'),/403/);
 }finally{proxy.close()}
});
