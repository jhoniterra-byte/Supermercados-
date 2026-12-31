// POST /api/sumup?e=…: a SumUp avisa que um pagamento mudou. O aviso não é prova: perguntamos-lhe o estado.
import { confirmar } from '../../servidor/pagamento.mjs';
import { idValido } from '../../servidor/arquivo.mjs';

export default async (req) => {
  const id = new URL(req.url).searchParams.get('e');
  if (!idValido(id)) return new Response(null, { status: 404 });
  try {
    return new Response(null, { status: await confirmar(id) ? 204 : 404 });
  } catch (erro) {
    console.error(erro.message);
    return new Response(null, { status: 502 }); // a SumUp volta a avisar
  }
};

export const config = { path: '/api/sumup', method: 'POST' };
