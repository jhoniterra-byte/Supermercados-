// /api/encomendas: a página do negócio. GET dá as encomendas pagas; POST entra, sai e muda o estado de uma encomenda.
import { json, lerJSON } from '../../servidor/http.mjs';
import { arrumar } from '../../servidor/pagamento.mjs';
import { apagar, atualizar, idValido, ler } from '../../servidor/arquivo.mjs';
import * as sessao from '../../servidor/sessao.mjs';

const MUDAR = { concluir: ['paga', 'concluida'], repor: ['concluida', 'paga'] };

export default async (req) => {
  if (!sessao.definida()) return json({ motivo: 'sem-palavra-passe' }, 503);

  if (req.method === 'GET') {
    if (!sessao.entrou(req)) return json({ motivo: 'entrar' }, 401);
    return json({ encomendas: await arrumar() });
  }

  const corpo = await lerJSON(req);
  if (!corpo) return json({ motivo: 'pedido' }, 400);
  if (corpo.acao === 'entrar') {
    if (!sessao.certa(corpo.palavra)) return json({ motivo: 'palavra-errada' }, 401);
    return json({}, 200, { 'set-cookie': sessao.abrir() });
  }
  if (!sessao.entrou(req)) return json({ motivo: 'entrar' }, 401);
  if (corpo.acao === 'sair') return json({}, 200, { 'set-cookie': sessao.fechar() });

  const guardada = idValido(corpo.id) && await ler(corpo.id);
  if (!guardada) return json({ motivo: 'nao-existe' }, 404);
  const { encomenda, versao } = guardada;
  if (corpo.acao === 'apagar' && encomenda.estado === 'concluida') {
    await apagar(encomenda.id);
    return json({});
  }
  const [de, para] = MUDAR[corpo.acao] ?? [];
  if (!para || encomenda.estado !== de || !await atualizar({ ...encomenda, estado: para }, versao)) return json({ motivo: 'mudou' }, 409);
  return json({});
};

export const config = { path: '/api/encomendas', method: ['GET', 'POST'], rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
