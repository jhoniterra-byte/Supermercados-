// Substitutos locais da SumUp, do email e do armazenamento, para testar o servidor sem contas nem dinheiro.
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { BlobsServer } from '@netlify/blobs/server';

const servir = (tratar) => new Promise((pronto) => {
  const s = createServer(async (req, res) => {
    let corpo = '';
    for await (const parte of req) corpo += parte;
    const [estado, dados] = tratar(req, corpo && JSON.parse(corpo));
    res.writeHead(estado, { 'content-type': 'application/json' }).end(JSON.stringify(dados));
  });
  s.listen(0, () => pronto({ url: `http://localhost:${s.address().port}`, fechar: () => s.close() }));
});

export async function ligarSumUp() {
  const pagamentos = new Map();
  const pedidos = [];
  const falsa = { pagamentos, pedidos, avariada: false };
  const { url, fechar } = await servir((req, corpo) => {
    pedidos.push({ metodo: req.method, url: req.url, corpo });
    if (falsa.avariada) return [500, { title: 'Internal Server Error' }];
    if (req.headers.authorization !== `Bearer ${process.env.SUMUP_API_KEY}`) return [401, { title: 'Unauthorized', status: 401 }];
    if (req.method === 'POST' && req.url === '/v0.1/checkouts') {
      const id = randomUUID();
      const p = { ...corpo, id, status: 'PENDING', date: new Date().toISOString(), transactions: [], hosted_checkout_url: `${url}/pagar/${id}` };
      pagamentos.set(id, p);
      return [201, p];
    }
    const p = pagamentos.get(/^\/v0\.1\/checkouts\/([^/]+)$/.exec(req.url)?.[1]);
    if (!p) return [404, { error_code: 'NOT_FOUND', message: 'Resource not found' }];
    if (req.method === 'DELETE') {
      falsa.aoAnular?.();
      if (p.status !== 'PENDING') return [409, { error_code: 'CHECKOUT_PROCESSED', message: 'Checkout is already processed' }];
      p.status = 'EXPIRED';
    }
    return [200, p];
  });
  falsa.pagar = (id) => Object.assign(pagamentos.get(id), { status: 'PAID', transaction_code: 'TEENSK4W2K' });
  return Object.assign(falsa, { url, fechar });
}

export async function ligarEmail() {
  const emails = [];
  const { url, fechar } = await servir((req, corpo) => { emails.push(corpo); return [200, { id: randomUUID() }]; });
  return { emails, url, fechar };
}

// o armazenamento verdadeiro só deixa vencer uma de duas gravações simultâneas; o local precisa desta fila para fazer o mesmo
class Arquivo extends BlobsServer {
  fila = Promise.resolve();
  handleRequest(req) {
    if (req.method !== 'PUT') return super.handleRequest(req);
    this.fila = this.fila.then(() => super.handleRequest(req));
    return this.fila;
  }
}

export async function ligarArquivo() {
  const token = 'teste';
  const servidor = new Arquivo({ directory: mkdtempSync(join(tmpdir(), 'ha-festa-')), token });
  const { port } = await servidor.start();
  const url = `http://localhost:${port}`;
  globalThis.netlifyBlobsContext = Buffer.from(JSON.stringify({ edgeURL: url, uncachedEdgeURL: url, token, siteID: 'teste' })).toString('base64');
  return { fechar: () => servidor.stop() };
}
