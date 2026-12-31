// Email por cada encomenda paga (opcional): precisa de RESEND_API_KEY e EMAIL_ENCOMENDAS.
import { regras } from './ementa.mjs';

const { env } = process;

export function textoDaEncomenda(e) {
  const { euro, textoDia, textoHora, textoTelefone, conteudo } = regras;
  return [
    `${e.nome}, ${textoTelefone(e.telefone)}`,
    `${textoDia(e.dia)}, às ${textoHora(e.hora)}`,
    e.modo === 'entrega' ? `Entregar em: ${e.morada}, ${e.localidade}` : 'Levanta na loja',
    ...(e.notas ? [`Notas: ${e.notas}`] : []),
    '',
    ...e.linhas.flatMap((l) => [`${l.qtd} × ${l.nome}`, ...conteudo(l).map((c) => `   ${c}`)]),
    '',
    `Pago: ${euro(e.total)}${e.entrega ? ` (inclui ${euro(e.entrega)} de entrega)` : ''}`,
    `Encomenda ${e.codigo}${e.recibo ? `, pagamento SumUp ${e.recibo}` : ''}`,
  ].join('\n').replace(/\u00a0/g, ' ');
}

export async function avisar(e) {
  if (!env.RESEND_API_KEY || !env.EMAIL_ENCOMENDAS) return;
  try {
    const r = await fetch((env.RESEND_API_URL || 'https://api.resend.com') + '/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: 'Há Festa <onboarding@resend.dev>',
        to: [env.EMAIL_ENCOMENDAS],
        subject: `Encomenda paga: ${e.nome}, ${regras.textoDia(e.dia)} às ${regras.textoHora(e.hora)}`,
        text: textoDaEncomenda(e),
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) throw new Error(`resposta ${r.status}`);
  } catch (erro) {
    console.error(`${e.codigo}: o email de aviso não seguiu (${erro.message})`); // a encomenda está guardada na mesma
  }
}
