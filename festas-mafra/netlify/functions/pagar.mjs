// POST /api/pagar: verifica a encomenda, abre o pagamento na SumUp e devolve o endereço para onde o cliente vai pagar.
import { randomBytes, randomInt } from 'node:crypto';
import { json, lerJSON } from '../../servidor/http.mjs';
import { lerEmenta, regras } from '../../servidor/ementa.mjs';
import { criarPagamento, ligada } from '../../servidor/sumup.mjs';
import { guardarNova, idValido } from '../../servidor/arquivo.mjs';
import { confirmar, desistir } from '../../servidor/pagamento.mjs';

const LETRAS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // sem 0, O, 1, I nem L, que se confundem ao telefone
const novoCodigo = () => `HF-${Array.from({ length: 4 }, () => LETRAS[randomInt(LETRAS.length)]).join('')}`;

export default async (req) => {
  const corpo = await lerJSON(req);
  if (!corpo) return json({ motivo: 'pedido' }, 400);
  if (!ligada()) return json({ motivo: 'indisponivel' }, 503);

  try {
    const { erros, pedido } = regras.validar(corpo, lerEmenta());
    if (Object.keys(erros).length) return json({ erros }, 422);
    if (corpo.total !== pedido.total) return json({ motivo: 'precos' }, 409); // a página do cliente é antiga

    const paginaFinal = (id) => new URL(`/obrigado.html?e=${id}`, req.url).href;

    // tentativa anterior deste cliente: se afinal foi paga, não se cobra outra vez
    if (idValido(corpo.anterior)) {
      let anterior = await confirmar(corpo.anterior);
      if (anterior?.estado === 'por-pagar') anterior = await desistir(anterior);
      if (anterior && anterior.estado !== 'por-pagar') return json({ id: anterior.id, ir: paginaFinal(anterior.id) });
    }

    const id = randomBytes(18).toString('base64url');
    const codigo = novoCodigo();
    const referencia = `${codigo}-${randomBytes(6).toString('hex')}`;
    const pagamento = await criarPagamento({
      referencia,
      total: pedido.total,
      descricao: `${codigo}: ${pedido.nome}, ${regras.textoTelefone(pedido.telefone)}, para ${regras.textoDia(pedido.dia)} às ${regras.textoHora(pedido.hora)}`,
      voltar: paginaFinal(id),
      avisar: new URL(`/api/sumup?e=${id}`, req.url).href,
    });
    // só se manda o cliente pagar depois de a encomenda estar guardada
    await guardarNova({ id, codigo, referencia, pagamento: pagamento.id, estado: 'por-pagar', criadaEm: new Date().toISOString(), ...pedido });
    return json({ id, ir: pagamento.hosted_checkout_url });
  } catch (erro) {
    console.error(erro.message);
    return json({ motivo: 'indisponivel' }, 502);
  }
};

export const config = { path: '/api/pagar', method: 'POST', rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
