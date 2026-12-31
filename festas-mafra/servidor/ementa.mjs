// A ementa do servidor é a própria página: produtos, preços, mínimo, entrega, horário e localidades.
import { readFileSync } from 'node:fs';
import { parse } from 'node-html-parser';
import '../site/regras.js';

export const regras = globalThis.HaFesta;

let ementa;

// a Netlify leva este ficheiro com as funções (included_files, em netlify.toml)
export const lerEmenta = () => ementa ??= regras.lerPagina(parse(readFileSync('site/index.html', 'utf8')));
