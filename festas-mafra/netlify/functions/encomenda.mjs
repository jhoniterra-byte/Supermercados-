// GET /api/encomenda?e=…: o que a página de confirmação mostra ao cliente. O endereço, impossível de adivinhar, é a chave.
import { json } from '../../servidor/http.mjs';
import { confirmar } from '../../servidor/pagamento.mjs';
import { idValido, ler } from '../../servidor/arquivo.mjs';
import { lerEmenta } from '../../servidor/ementa.mjs';

export default async (req) => {
  const id = new URL(req.url).searchParams.get('e');
  if (!idValido(id)) return json({ motivo: 'nao-existe' }, 404);
  let e;
  try {
    e = await confirmar(id);
  } catch (erro) {
    console.error(erro.message);
    e = (await ler(id))?.encomenda; // a SumUp não respondeu: mostra-se o que está guardado
  }
  if (!e) return json({ motivo: 'nao-existe' }, 404);
  const { codigo, nome, telefone, dia, hora, modo, localidade, morada, linhas, entrega, total } = e;
  const { whatsapp, loja } = lerEmenta();
  return json({ paga: e.estado !== 'por-pagar', codigo, nome, telefone, dia, hora, modo, localidade, morada, linhas, entrega, total, whatsapp, loja });
};

export const config = { path: '/api/encomenda', method: 'GET' };
