export interface MercadoPagoDonationConfig {
  enabled: boolean;
  recipientName: string;
  alias: string;
  cvu: string;
  contactEmail: string;
  paymentLink: string;
  suggestedAmountsARS: number[];
}

export function getClientDonationConfig(): MercadoPagoDonationConfig {
  const env =
    (typeof import.meta !== 'undefined' &&
      (import.meta as unknown as { env?: Record<string, string> }).env) ||
    {};
  return {
    enabled: env.VITE_MERCADOPAGO_ENABLED !== 'false',
    recipientName: env.VITE_MERCADOPAGO_RECIPIENT || 'Matías — NEXORA PARTY',
    alias: env.VITE_MERCADOPAGO_ALIAS || 'matias.q00',
    cvu: env.VITE_MERCADOPAGO_CVU || '',
    contactEmail: env.VITE_MERCADOPAGO_EMAIL || 'soalguien50@gmail.com',
    paymentLink: env.VITE_MERCADOPAGO_LINK || '',
    suggestedAmountsARS: [1000, 3000, 5000, 10000],
  };
}
