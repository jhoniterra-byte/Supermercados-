// Os três pedidos que fazemos à SumUp: https://developer.sumup.com/api/checkouts
const { env } = process;

export const ligada = () => Boolean(env.SUMUP_API_KEY && env.SUMUP_MERCHANT_CODE);

async function pedir(metodo, caminho, corpo) {
  const r = await fetch((env.SUMUP_API_URL || 'https://api.sumup.com') + caminho, {
    method: metodo,
    headers: { authorization: `Bearer ${env.SUMUP_API_KEY}`, 'content-type': 'application/json' },
    body: corpo && JSON.stringify(corpo),
    signal: AbortSignal.timeout(6000),
  });
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`A SumUp respondeu ${r.status} a ${metodo}: ${dados.error_code || dados.title || 'sem detalhe'}`);
  return dados;
}

// abre uma página de pagamento da SumUp, válida durante 30 minutos
export const criarPagamento = ({ referencia, total, descricao, voltar, avisar }) => pedir('POST', '/v0.1/checkouts', {
  checkout_reference: referencia,
  amount: total / 100,
  currency: 'EUR',
  merchant_code: env.SUMUP_MERCHANT_CODE,
  description: descricao,
  redirect_url: voltar, // botão que traz o cliente de volta ao site
  return_url: avisar, // aviso da SumUp ao servidor
  valid_until: new Date(Date.now() + 30 * 60e3).toISOString(),
  hosted_checkout: { enabled: true },
});

export const verPagamento = (id) => pedir('GET', `/v0.1/checkouts/${encodeURIComponent(id)}`);
export const anularPagamento = (id) => pedir('DELETE', `/v0.1/checkouts/${encodeURIComponent(id)}`);
