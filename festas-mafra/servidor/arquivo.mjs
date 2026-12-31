// As encomendas ficam guardadas na Netlify (Blobs), na União Europeia: uma por chave.
import { getStore } from '@netlify/blobs';

const arquivo = () => getStore({ name: 'encomendas', region: 'eu-central-1', consistency: 'strong' });

export const idValido = (id) => typeof id === 'string' && /^[\w-]{24}$/.test(id);

export const guardarNova = (encomenda) => arquivo().setJSON(encomenda.id, encomenda, { onlyIfNew: true });

// { encomenda, versao }, ou null se não existir
export async function ler(id) {
  const r = await arquivo().getWithMetadata(id, { type: 'json' });
  return r && { encomenda: r.data, versao: r.etag };
}

// só grava se ninguém mexeu na encomenda desde a leitura; diz se gravou
export const atualizar = async (encomenda, versao) => (await arquivo().setJSON(encomenda.id, encomenda, { onlyIfMatch: versao })).modified;

export const apagar = (id) => arquivo().delete(id);

export async function listar() {
  const { blobs } = await arquivo().list();
  const todas = [];
  for (let i = 0; i < blobs.length; i += 25) {
    todas.push(...await Promise.all(blobs.slice(i, i + 25).map((b) => ler(b.key))));
  }
  return todas.filter(Boolean).map((r) => r.encomenda);
}
