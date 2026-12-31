import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { AlertTriangle, Check, Copy, ExternalLink, HeartHandshake, Lock, Mail, ShieldCheck, X } from 'lucide-react';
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
  const [holderName, setHolderName] = useState<string>('');
  const [keyword, setKeyword] = useState<string>('');
  const [senderAlias, setSenderAlias] = useState<string>('');
  const [noticeType, setNoticeType] = useState<'donation' | 'refund'>('donation');
  const [noticeConfirmed, setNoticeConfirmed] = useState<boolean>(false);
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

  const validateFields = (): boolean => {
    if (!holderName.trim() || !keyword.trim()) {
      setFormHint(t(lang, 'donateNeedFields'));
      return false;
    }
    if (noticeType === 'refund' && !senderAlias.trim()) {
      setFormHint(t(lang, 'donateNeedRefundFields'));
      return false;
    }
    setFormHint(null);
    return true;
  };

  const buildEmailPayload = () => {
    const cleanHolder = holderName.trim();
    const cleanKeyword = keyword.trim();
    const cleanSenderAlias = senderAlias.trim();
    const isRefund = noticeType === 'refund';

    const subject = isRefund
      ? `[NEXORA PARTY] Solicitud de devolución - Titular: ${cleanHolder} - Palabra clave: ${cleanKeyword}`
      : `[NEXORA PARTY] Aviso previo de donación - Titular: ${cleanHolder} - Palabra clave: ${cleanKeyword}`;

    const bodyLines =
      lang === 'es'
        ? isRefund
          ? [
              'Hola, envié una transferencia por error y solicito verificación para la devolución:',
              '',
              `Nombre del titular de la transferencia: ${cleanHolder}`,
              `Palabra clave registrada al avisar: ${cleanKeyword}`,
              `Mi alias de Mercado Pago (para devolverme): ${cleanSenderAlias}`,
              `Monto aproximado enviado: $${selectedAmount.toLocaleString('es-AR')} ARS`,
              `Alias destino al que envié: ${config.alias}`,
            ]
          : [
              'Hola, aviso que voy a realizar / acabo de realizar una donación a NEXORA PARTY:',
              '',
              `Nombre del titular de la transferencia: ${cleanHolder}`,
              `Palabra clave de verificación: ${cleanKeyword}`,
              `Monto a transferir: $${selectedAmount.toLocaleString('es-AR')} ARS`,
              `Alias destino: ${config.alias}`,
            ]
        : isRefund
        ? [
            'Hi, I sent a transfer by mistake and request a refund verification:',
            '',
            `Transfer account holder name: ${cleanHolder}`,
            `Registered verification keyword: ${cleanKeyword}`,
            `My Mercado Pago alias (for refund): ${cleanSenderAlias}`,
            `Approximate amount sent: $${selectedAmount.toLocaleString('es-AR')} ARS`,
            `Recipient alias: ${config.alias}`,
          ]
        : [
            'Hi, I am notifying my donation to NEXORA PARTY:',
            '',
            `Transfer account holder name: ${cleanHolder}`,
            `Verification keyword: ${cleanKeyword}`,
            `Amount to transfer: $${selectedAmount.toLocaleString('es-AR')} ARS`,
            `Recipient alias: ${config.alias}`,
          ];

    const body = bodyLines.join('\n');
    const mailtoHref = `mailto:${encodeURIComponent(config.contactEmail)}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(body)}`;

    return { subject, body, mailtoHref };
  };

  const handleSendMailClick = () => {
    if (!validateFields()) return;
    const { mailtoHref } = buildEmailPayload();
    if (noticeType === 'donation') setNoticeConfirmed(true);
    window.location.href = mailtoHref;
  };

  const handleCopyEmailTemplate = async () => {
    if (!validateFields()) return;
    const { subject, body } = buildEmailPayload();
    if (noticeType === 'donation') setNoticeConfirmed(true);
    await copyText('emailTemplate', `Para: ${config.contactEmail}\nAsunto: ${subject}\n\n${body}`);
  };

  return (
    <NativeDialog open={open} onClose={onClose} labelledBy="mp-donate-title" maxWidth={650}>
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
            <h1 id="mp-donate-title" style={{ fontSize: '1.18rem' }}>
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

      {/* Mandatory pre-transfer warning */}
      <div
        className="nx-card"
        style={{
          marginTop: 12,
          padding: '12px 14px',
          borderColor: '#f59e0b',
          background: 'rgba(245, 158, 11, 0.14)',
          display: 'flex',
          gap: 10,
          alignItems: 'flex-start',
        }}
      >
        <AlertTriangle size={20} color="#fbbf24" style={{ flexShrink: 0, marginTop: 2 }} />
        <div style={{ fontSize: '0.83rem', lineHeight: 1.45 }}>
          <div style={{ fontWeight: 800, color: '#fbbf24' }}>{t(lang, 'donateWarningTitle')}</div>
          <div style={{ color: '#fef3c7', marginTop: 2 }}>{t(lang, 'donateWarningBody')}</div>
        </div>
      </div>

      {/* Mode switch */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
        <button
          type="button"
          className={`nx-btn ${noticeType === 'donation' ? 'nx-btn-primary' : ''}`}
          style={{ flex: 1, padding: '8px 12px', fontSize: '0.84rem' }}
          onClick={() => {
            setNoticeType('donation');
            setFormHint(null);
          }}
        >
          {t(lang, 'donateTypeDonation')}
        </button>
        <button
          type="button"
          className={`nx-btn ${noticeType === 'refund' ? 'nx-btn-danger' : ''}`}
          style={{ flex: 1, padding: '8px 12px', fontSize: '0.84rem' }}
          onClick={() => {
            setNoticeType('refund');
            setFormHint(null);
          }}
        >
          {t(lang, 'donateTypeRefund')}
        </button>
      </div>

      {/* Step 1: Mandatory verification form */}
      <div className="nx-card" style={{ padding: 14, marginTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: '0.9rem', color: '#22d3ee' }}>
            <ShieldCheck size={17} />
            <span>
              {noticeType === 'donation'
                ? lang === 'es'
                  ? 'Paso 1: Registra tu aviso antes de transferir'
                  : 'Step 1: Register your notice before transferring'
                : lang === 'es'
                ? 'Datos obligatorios para verificar devolución'
                : 'Required info to verify refund'}
            </span>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {config.suggestedAmountsARS.map((amt) => (
              <button
                key={amt}
                type="button"
                className={`nx-btn ${selectedAmount === amt ? 'nx-btn-mp' : ''}`}
                style={{ padding: '4px 9px', fontSize: '0.76rem' }}
                onClick={() => setSelectedAmount(amt)}
              >
                ${amt.toLocaleString('es-AR')}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
          <div>
            <label htmlFor="nx-mp-holder" style={{ display: 'block', fontSize: '0.76rem', color: 'var(--nx-text-muted)', marginBottom: 4 }}>
              {t(lang, 'donateHolderLabel')} *
            </label>
            <input
              id="nx-mp-holder"
              type="text"
              maxLength={60}
              value={holderName}
              onChange={(e) => setHolderName(e.target.value)}
              placeholder={t(lang, 'donateHolderPlaceholder')}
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
        </div>

        {/* Sender alias ONLY shown on refund request */}
        {noticeType === 'refund' && (
          <div>
            <label htmlFor="nx-mp-sender-alias" style={{ display: 'block', fontSize: '0.76rem', color: '#fda4af', marginBottom: 4 }}>
              {t(lang, 'donateSenderAliasLabel')} *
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
                border: '1px solid rgba(244,63,94,0.45)',
                color: '#ffffff',
                fontSize: '0.88rem',
              }}
            />
          </div>
        )}

        <div className="nx-card" style={{ padding: '8px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--nx-text-muted)' }}>{t(lang, 'donateEmailLabel')}</div>
            <div style={{ fontWeight: 700, fontSize: '0.86rem', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {config.contactEmail}
            </div>
          </div>
          <button
            type="button"
            className="nx-btn"
            style={{ padding: '5px 10px', fontSize: '0.76rem' }}
            onClick={() => void copyText('email', config.contactEmail)}
          >
            {copiedField === 'email' ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
            {copiedField === 'email' ? t(lang, 'copied') : t(lang, 'donateCopy')}
          </button>
        </div>

        {formHint && <div style={{ fontSize: '0.8rem', color: '#fda4af', fontWeight: 600 }}>{formHint}</div>}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`nx-btn ${noticeType === 'refund' ? 'nx-btn-danger' : 'nx-btn-mp'}`}
            style={{ flex: 1 }}
            onClick={handleSendMailClick}
          >
            <Mail size={16} />
            {noticeType === 'refund' ? t(lang, 'donateSendRefundBtn') : t(lang, 'donateSendEmailBtn')}{' '}
            {config.contactEmail}
          </button>
          <button type="button" className="nx-btn" onClick={() => void handleCopyEmailTemplate()}>
            {copiedField === 'emailTemplate' ? <Check size={15} color="#10b981" /> : <Copy size={15} />}
            {copiedField === 'emailTemplate' ? t(lang, 'copied') : t(lang, 'donateCopyEmailBtn')}
          </button>
        </div>
      </div>

      {/* Step 2: Recipient alias unlocked only after pre-notice in donation mode */}
      {noticeType === 'donation' && (
        <div style={{ marginTop: 12 }}>
          {!noticeConfirmed ? (
            <div
              className="nx-card"
              style={{
                padding: '12px 14px',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                color: 'var(--nx-text-muted)',
                borderStyle: 'dashed',
              }}
            >
              <Lock size={17} color="#38bdf8" style={{ flexShrink: 0 }} />
              <span style={{ fontSize: '0.83rem' }}>{t(lang, 'donateUnlockAliasHint')}</span>
            </div>
          ) : (
            <div
              className="nx-card"
              style={{
                padding: 14,
                borderColor: '#10b981',
                display: 'grid',
                gridTemplateColumns: 'auto 1fr',
                gap: 14,
                alignItems: 'center',
              }}
            >
              <div style={{ background: '#ffffff', borderRadius: 12, padding: 8, color: '#0f172a', textAlign: 'center' }}>
                {qrDataUrl && <img src={qrDataUrl} alt="QR Mercado Pago" width={112} height={112} />}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: '0.78rem', color: '#34d399', fontWeight: 700 }}>{t(lang, 'donateScanQr')}</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--nx-text-muted)' }}>{t(lang, 'donateAlias')}</div>
                    <div style={{ fontWeight: 800, fontSize: '1.15rem', color: '#38bdf8' }}>{config.alias}</div>
                  </div>
                  <button
                    type="button"
                    className="nx-btn nx-btn-cyan"
                    style={{ padding: '7px 12px', fontSize: '0.8rem' }}
                    onClick={() => void copyText('alias', config.alias)}
                  >
                    {copiedField === 'alias' ? <Check size={14} /> : <Copy size={14} />}
                    {copiedField === 'alias' ? t(lang, 'copied') : t(lang, 'donateCopy')}
                  </button>
                </div>
                {config.paymentLink && (
                  <a
                    href={config.paymentLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="nx-btn nx-btn-mp"
                    style={{ textDecoration: 'none' }}
                  >
                    <ExternalLink size={15} />
                    {t(lang, 'donateOpenLink')} (${selectedAmount.toLocaleString('es-AR')} ARS)
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <p style={{ fontSize: '0.75rem', color: 'var(--nx-text-muted)', marginTop: 10, marginBottom: 0, lineHeight: 1.45 }}>
        {t(lang, 'donateConfigNote')}
      </p>
    </NativeDialog>
  );
}
