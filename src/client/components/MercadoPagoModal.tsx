import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, ExternalLink, HeartHandshake, X } from 'lucide-react';
import { getClientDonationConfig, type MercadoPagoDonationConfig } from '../../shared/donationConfig.js';
import { t } from '../../shared/localization.js';
import type { Language } from '../../shared/types.js';
import { NativeDialog } from './NativeDialog.js';

export function MercadoPagoModal({
  open,
  onClose,
  lang,
}: {
  open: boolean;
  onClose: () => void;
  lang: Language;
}) {
  const [config] = useState<MercadoPagoDonationConfig>(getClientDonationConfig());
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [selectedAmount, setSelectedAmount] = useState<number>(3000);

  useEffect(() => {
    if (!open || !config.paymentLink) return;
    QRCode.toDataURL(config.paymentLink, {
      width: 210,
      margin: 1,
      color: { dark: '#04121f', light: '#ffffff' },
    })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [open, config.paymentLink]);

  const copyText = async (label: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedField(label);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  return (
    <NativeDialog open={open} onClose={onClose} labelledBy="mp-donate-title" maxWidth={560}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              background: 'linear-gradient(135deg, #009ee3, #006fb8)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <HeartHandshake size={22} color="#ffffff" />
          </div>
          <div>
            <h1 id="mp-donate-title" style={{ fontSize: '1.22rem' }}>
              {t(lang, 'donateTitle')}
            </h1>
            <span style={{ fontSize: '0.8rem', color: '#38bdf8', fontWeight: 600 }}>
              Mercado Pago · {config.recipientName}
            </span>
          </div>
        </div>
        <button type="button" className="nx-btn" onClick={onClose} aria-label={t(lang, 'close')} style={{ padding: 8 }}>
          <X size={18} />
        </button>
      </div>

      <p style={{ color: 'var(--nx-text-muted)', lineHeight: 1.55, marginTop: 14 }}>{t(lang, 'donateDesc')}</p>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: 16,
          marginTop: 16,
          alignItems: 'center',
        }}
      >
        <div
          style={{
            background: '#ffffff',
            borderRadius: 16,
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8,
            color: '#0f172a',
          }}
        >
          {qrDataUrl ? (
            <img src={qrDataUrl} alt="QR Mercado Pago" width={180} height={180} style={{ borderRadius: 8 }} />
          ) : (
            <div style={{ width: 180, height: 180, background: '#e2e8f0', borderRadius: 8 }} />
          )}
          <span style={{ fontSize: '0.76rem', fontWeight: 700, textAlign: 'center', color: '#0369a1' }}>
            {t(lang, 'donateScanQr')}
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {config.suggestedAmountsARS.map((amt) => (
              <button
                key={amt}
                type="button"
                className={`nx-btn ${selectedAmount === amt ? 'nx-btn-mp' : ''}`}
                style={{ padding: '7px 12px', fontSize: '0.82rem' }}
                onClick={() => setSelectedAmount(amt)}
              >
                ${amt.toLocaleString('es-AR')}
              </button>
            ))}
          </div>

          <div className="nx-card" style={{ padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--nx-text-muted)' }}>{t(lang, 'donateAlias')}</div>
              <div style={{ fontWeight: 700, fontSize: '0.96rem', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {config.alias}
              </div>
            </div>
            <button
              type="button"
              className="nx-btn"
              style={{ padding: '6px 10px', fontSize: '0.78rem' }}
              onClick={() => void copyText('alias', config.alias)}
            >
              {copiedField === 'alias' ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
              {copiedField === 'alias' ? t(lang, 'copied') : t(lang, 'donateCopy')}
            </button>
          </div>

          {config.cvu && (
            <div className="nx-card" style={{ padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--nx-text-muted)' }}>{t(lang, 'donateCvu')}</div>
                <div style={{ fontWeight: 700, fontSize: '0.85rem', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {config.cvu}
                </div>
              </div>
              <button
                type="button"
                className="nx-btn"
                style={{ padding: '6px 10px', fontSize: '0.78rem' }}
                onClick={() => void copyText('cvu', config.cvu)}
              >
                {copiedField === 'cvu' ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
              </button>
            </div>
          )}

          <a
            href={config.paymentLink}
            target="_blank"
            rel="noopener noreferrer"
            className="nx-btn nx-btn-mp"
            style={{ textDecoration: 'none', width: '100%' }}
          >
            <ExternalLink size={16} />
            {t(lang, 'donateOpenLink')} (${selectedAmount.toLocaleString('es-AR')} ARS)
          </a>
        </div>
      </div>

      <p style={{ fontSize: '0.75rem', color: 'var(--nx-text-muted)', marginTop: 14, marginBottom: 0 }}>
        {t(lang, 'donateConfigNote')}
      </p>
    </NativeDialog>
  );
}
