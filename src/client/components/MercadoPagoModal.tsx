import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, ExternalLink, HeartHandshake, Mail, ShieldCheck, X } from 'lucide-react';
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
  const [keyword, setKeyword] = useState<string>('');
  const [senderAlias, setSenderAlias] = useState<string>('');
  const [noticeType, setNoticeType] = useState<'donation' | 'refund'>('donation');
  const [formHint, setFormHint] = useState<string | null>(null);

  const qrTarget = config.paymentLink || config.alias;

  useEffect(() => {
    if (!open || !qrTarget) return;
    QRCode.toDataURL(qrTarget, {
      width: 210,
      margin: 1,
      color: { dark: '#04121f', light: '#ffffff' },
    })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [open, qrTarget]);

  const copyText = async (label: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedField(label);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  const buildEmailPayload = () => {
    const cleanKeyword = keyword.trim();
    const cleanSenderAlias = senderAlias.trim() || (lang === 'es' ? '(no indicado)' : '(not provided)');
    const isRefund = noticeType === 'refund';

    const subject = isRefund
      ? `[NEXORA PARTY] Devolución por error - Palabra clave: ${cleanKeyword}`
      : `[NEXORA PARTY] Nueva donación - Palabra clave: ${cleanKeyword}`;

    const bodyLines =
      lang === 'es'
        ? [
            isRefund
              ? 'Hola, envié una transferencia por error a tu alias de Mercado Pago y solicito verificación para devolución.'
              : 'Hola, acabo de enviar una donación para apoyar NEXORA PARTY.',
            '',
            `Alias destino: ${config.alias}`,
            `Monto aproximado: $${selectedAmount.toLocaleString('es-AR')} ARS`,
            `Palabra clave de verificación: ${cleanKeyword}`,
            `Mi alias de Mercado Pago: ${cleanSenderAlias}`,
          ]
        : [
            isRefund
              ? 'Hi, I sent a transfer by mistake to your Mercado Pago alias and request a refund verification.'
              : 'Hi, I just sent a donation to support NEXORA PARTY.',
            '',
            `Recipient alias: ${config.alias}`,
            `Approximate amount: $${selectedAmount.toLocaleString('es-AR')} ARS`,
            `Verification keyword: ${cleanKeyword}`,
            `My Mercado Pago alias: ${cleanSenderAlias}`,
          ];

    const body = bodyLines.join('\n');
    const mailtoHref = `mailto:${encodeURIComponent(config.contactEmail)}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(body)}`;

    return { subject, body, mailtoHref };
  };

  const handleSendMailClick = () => {
    if (!keyword.trim()) {
      setFormHint(t(lang, 'donateNeedKeyword'));
      return;
    }
    setFormHint(null);
    const { mailtoHref } = buildEmailPayload();
    window.location.href = mailtoHref;
  };

  const handleCopyEmailTemplate = async () => {
    if (!keyword.trim()) {
      setFormHint(t(lang, 'donateNeedKeyword'));
      return;
    }
    setFormHint(null);
    const { subject, body } = buildEmailPayload();
    await copyText('emailTemplate', `Para: ${config.contactEmail}\nAsunto: ${subject}\n\n${body}`);
  };

  return (
    <NativeDialog open={open} onClose={onClose} labelledBy="mp-donate-title" maxWidth={620}>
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
            <h1 id="mp-donate-title" style={{ fontSize: '1.2rem' }}>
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

      <p style={{ color: 'var(--nx-text-muted)', lineHeight: 1.5, marginTop: 12, fontSize: '0.9rem' }}>
        {t(lang, 'donateDesc')}
      </p>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: 14,
          marginTop: 12,
          alignItems: 'center',
        }}
      >
        <div
          style={{
            background: '#ffffff',
            borderRadius: 16,
            padding: 12,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 6,
            color: '#0f172a',
          }}
        >
          {qrDataUrl ? (
            <img src={qrDataUrl} alt="QR Mercado Pago" width={165} height={165} style={{ borderRadius: 8 }} />
          ) : (
            <div style={{ width: 165, height: 165, background: '#e2e8f0', borderRadius: 8 }} />
          )}
          <span style={{ fontSize: '0.74rem', fontWeight: 700, textAlign: 'center', color: '#0369a1' }}>
            {t(lang, 'donateScanQr')}
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {config.suggestedAmountsARS.map((amt) => (
              <button
                key={amt}
                type="button"
                className={`nx-btn ${selectedAmount === amt ? 'nx-btn-mp' : ''}`}
                style={{ padding: '6px 11px', fontSize: '0.8rem' }}
                onClick={() => setSelectedAmount(amt)}
              >
                ${amt.toLocaleString('es-AR')}
              </button>
            ))}
          </div>

          <div className="nx-card" style={{ padding: '9px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--nx-text-muted)' }}>{t(lang, 'donateAlias')}</div>
              <div style={{ fontWeight: 800, fontSize: '1.04rem', color: '#38bdf8' }}>{config.alias}</div>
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

          <div className="nx-card" style={{ padding: '9px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--nx-text-muted)' }}>{t(lang, 'donateEmailLabel')}</div>
              <div style={{ fontWeight: 700, fontSize: '0.88rem', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {config.contactEmail}
              </div>
            </div>
            <button
              type="button"
              className="nx-btn"
              style={{ padding: '6px 10px', fontSize: '0.78rem' }}
              onClick={() => void copyText('email', config.contactEmail)}
            >
              {copiedField === 'email' ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
              {copiedField === 'email' ? t(lang, 'copied') : t(lang, 'donateCopy')}
            </button>
          </div>

          {config.paymentLink && (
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
          )}
        </div>
      </div>

      {/* Keyword verification & email notification */}
      <div className="nx-card" style={{ padding: 14, marginTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: '0.9rem', color: '#22d3ee' }}>
          <ShieldCheck size={17} />
          <span>{lang === 'es' ? 'Verificación por palabra clave y aviso por correo' : 'Keyword verification & email notice'}</span>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`nx-btn ${noticeType === 'donation' ? 'nx-btn-primary' : ''}`}
            style={{ flex: 1, padding: '7px 10px', fontSize: '0.82rem' }}
            onClick={() => setNoticeType('donation')}
          >
            {t(lang, 'donateTypeDonation')}
          </button>
          <button
            type="button"
            className={`nx-btn ${noticeType === 'refund' ? 'nx-btn-danger' : ''}`}
            style={{ flex: 1, padding: '7px 10px', fontSize: '0.82rem' }}
            onClick={() => setNoticeType('refund')}
          >
            {t(lang, 'donateTypeRefund')}
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
          <div>
            <label htmlFor="nx-mp-keyword" style={{ display: 'block', fontSize: '0.76rem', color: 'var(--nx-text-muted)', marginBottom: 4 }}>
              {t(lang, 'donateKeywordLabel')} *
            </label>
            <input
              id="nx-mp-keyword"
              type="text"
              maxLength={40}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder={t(lang, 'donateKeywordPlaceholder')}
              style={{
                width: '100%',
                padding: '8px 10px',
                borderRadius: 10,
                background: '#080d1e',
                border: '1px solid rgba(255,255,255,0.2)',
                color: '#ffffff',
                fontSize: '0.88rem',
              }}
            />
          </div>

          <div>
            <label htmlFor="nx-mp-sender-alias" style={{ display: 'block', fontSize: '0.76rem', color: 'var(--nx-text-muted)', marginBottom: 4 }}>
              {t(lang, 'donateSenderAliasLabel')}
            </label>
            <input
              id="nx-mp-sender-alias"
              type="text"
              maxLength={48}
              value={senderAlias}
              onChange={(e) => setSenderAlias(e.target.value)}
              placeholder={t(lang, 'donateSenderAliasPlaceholder')}
              style={{
                width: '100%',
                padding: '8px 10px',
                borderRadius: 10,
                background: '#080d1e',
                border: '1px solid rgba(255,255,255,0.2)',
                color: '#ffffff',
                fontSize: '0.88rem',
              }}
            />
          </div>
        </div>

        {formHint && (
          <div style={{ fontSize: '0.8rem', color: '#fda4af', fontWeight: 600 }}>{formHint}</div>
        )}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="nx-btn nx-btn-mp" style={{ flex: 1 }} onClick={handleSendMailClick}>
            <Mail size={16} />
            {t(lang, 'donateSendEmailBtn')} {config.contactEmail}
          </button>
          <button
            type="button"
            className="nx-btn"
            onClick={() => void handleCopyEmailTemplate()}
          >
            {copiedField === 'emailTemplate' ? <Check size={15} color="#10b981" /> : <Copy size={15} />}
            {copiedField === 'emailTemplate' ? t(lang, 'copied') : t(lang, 'donateCopyEmailBtn')}
          </button>
        </div>
      </div>

      <p style={{ fontSize: '0.76rem', color: 'var(--nx-text-muted)', marginTop: 10, marginBottom: 0, lineHeight: 1.45 }}>
        {t(lang, 'donateConfigNote')}
      </p>
    </NativeDialog>
  );
}
