export interface MercadoPagoDonationConfig {
  enabled: boolean;
  recipientName: string;
  alias: string;
  cvu: string;
  paymentLink: string;
  suggestedAmountsARS: number[];
}

export function getClientDonationConfig(): MercadoPagoDonationConfig {
  const env = (typeof import.meta !== 'undefined' && (import.meta as unknown as { env?: Record<string, string> }).env) || {};
  return {
    enabled: env.VITE_MERCADOPAGO_ENABLED !== 'false',
    recipientName: env.VITE_MERCADOPAGO_RECIPIENT || 'Creador de NEXORA PARTY',
    alias: env.VITE_MERCADOPAGO_ALIAS || 'nexora.party.mp',
    cvu: env.VITE_MERCADOPAGO_CVU || '',
    paymentLink: env.VITE_MERCADOPAGO_LINK || 'https://link.mercadopago.com.ar/nexoraparty',
    suggestedAmountsARS: [1000, 3000, 5000, 10000],
  };
}
