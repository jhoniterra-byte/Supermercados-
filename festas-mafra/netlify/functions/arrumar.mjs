// De hora a hora: regista pagamentos cujo aviso se perdeu e apaga dados antigos.
import { arrumar } from '../../servidor/pagamento.mjs';

export default async () => { await arrumar(); };

export const config = { schedule: '@hourly' };
