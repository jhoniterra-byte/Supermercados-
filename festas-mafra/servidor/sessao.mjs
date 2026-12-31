// Entrada na página das encomendas: uma palavra-passe e um cookie assinado, que dura 30 dias.
import { createHmac, scryptSync, timingSafeEqual } from 'node:crypto';

const { env } = process;
const DIAS = 30;
const COOKIE = 'encomendas';
const chaves = new Map();

const chave = (palavra) => {
  if (!chaves.has(palavra)) chaves.set(palavra, scryptSync(palavra, 'ha-festa', 32));
  return chaves.get(palavra);
};
const assinar = (validade) => createHmac('sha256', chave(env.PALAVRA_PASSE)).update(validade).digest('base64url');
const iguais = (a, b) => a.length === b.length && timingSafeEqual(a, b);
const cookie = (valor, segundos) => `${COOKIE}=${valor}; Max-Age=${segundos}; Path=/api/encomendas; HttpOnly; Secure; SameSite=Strict`;

export const definida = () => (env.PALAVRA_PASSE || '').length >= 10;

export const certa = (palavra) => typeof palavra === 'string' && palavra.length <= 200
  && iguais(scryptSync(palavra, 'ha-festa', 32), chave(env.PALAVRA_PASSE));

export function abrir() {
  const validade = String(Date.now() + DIAS * 864e5);
  return cookie(`${validade}.${assinar(validade)}`, DIAS * 86400);
}
export const fechar = () => cookie('', 0);

export function entrou(req) {
  const valor = new RegExp(`(?:^|;\\s*)${COOKIE}=(\\d+)\\.([\\w-]+)`).exec(req.headers.get('cookie') || '');
  return Boolean(valor) && Number(valor[1]) > Date.now() && iguais(Buffer.from(valor[2]), Buffer.from(assinar(valor[1])));
}
