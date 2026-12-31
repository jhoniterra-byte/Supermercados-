import { anularPagamento, verPagamento } from './sumup.mjs';
import { apagar, atualizar, ler, listar } from './arquivo.mjs';
import { avisar } from './aviso.mjs';

const HORA = 3600e3;
const DIAS_GUARDADA = 90; // depois do dia da entrega; está escrito também em condicoes.html

// Pergunta à SumUp se a encomenda foi paga e, se foi, regista-o. Pode ser chamada as vezes que for preciso.
export async function confirmar(id) {
  const guardada = await ler(id);
  if (!guardada) return null;
  const { encomenda, versao } = guardada;
  if (encomenda.estado !== 'por-pagar') return encomenda;

  const p = await verPagamento(encomenda.pagamento);
  if (p.status !== 'PAID') return encomenda;
  if (Math.round(p.amount * 100) !== encomenda.total || p.currency !== 'EUR' || p.checkout_reference !== encomenda.referencia) {
    throw new Error(`${encomenda.codigo}: o pagamento na SumUp não corresponde à encomenda`);
  }

  const paga = { ...encomenda, estado: 'paga', pagaEm: new Date().toISOString(), recibo: p.transaction_code };
  if (!await atualizar(paga, versao)) return (await ler(id))?.encomenda ?? null; // outro aviso chegou primeiro
  await avisar(paga);
  return paga;
}

// O cliente voltou atrás e vai pagar outra vez: fecha a página de pagamento antiga, para não haver dois pagamentos.
// Devolve null, ou a encomenda, se a SumUp já não deixar fechá-la: pode ter sido paga nesse instante.
export async function desistir(encomenda) {
  try {
    await anularPagamento(encomenda.pagamento);
  } catch (erro) {
    console.error(`${encomenda.codigo}: ${erro.message}`);
    return confirmar(encomenda.id);
  }
  await apagar(encomenda.id);
  return null;
}

// Apanha pagamentos cujo aviso se perdeu e apaga o que já não faz falta. Devolve as encomendas pagas.
export async function arrumar(agora = Date.now()) {
  const vistas = await Promise.all((await listar()).map(async (e) => {
    try {
      if (e.estado === 'por-pagar') {
        const idade = agora - Date.parse(e.criadaEm);
        if (idade < 60e3) return null; // o cliente ainda está a pagar
        const atual = await confirmar(e.id);
        if (atual?.estado !== 'por-pagar') return atual;
        if (idade > 48 * HORA) await apagar(e.id);
        return null;
      }
      if (agora - Date.parse(e.dia) > DIAS_GUARDADA * 24 * HORA) {
        await apagar(e.id);
        return null;
      }
      return e;
    } catch (erro) {
      console.error(erro.message);
      return null;
    }
  }));
  return vistas.filter(Boolean);
}
