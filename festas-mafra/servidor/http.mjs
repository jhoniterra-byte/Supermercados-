export const json = (dados, status = 200, cabecalhos = {}) =>
  Response.json(dados, { status, headers: { 'cache-control': 'no-store', ...cabecalhos } });

// null quando o corpo não é um objeto JSON pequeno
export async function lerJSON(req) {
  if (!req.headers.get('content-type')?.startsWith('application/json')) return null;
  const texto = await req.text();
  if (texto.length > 10_000) return null;
  try {
    const dados = JSON.parse(texto);
    return dados && typeof dados === 'object' ? dados : null;
  } catch {
    return null;
  }
}
