import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { AlertTriangle, Check, Copy, ExternalLink, HeartHandshake, Lock, Send, ShieldCheck, X } from 'lucide-react';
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
  const [amountInput, setAmountInput] = useState<string>('3000');
  const [holderName, setHolderName] = useState<string>('');
  const [keyword, setKeyword] = useState<string>('');
  const [senderAlias, setSenderAlias] = useState<string>('');
  const [noticeType, setNoticeType] = useState<'donation' | 'refund'>('donation');
  const [noticeConfirmed, setNoticeConfirmed] = useState<boolean>(false);
  const [sending, setSending] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null);

  const parsedAmount = Number(amountInput);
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
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || !holderName.trim() || !keyword.trim()) {
      setStatusMessage({ kind: 'error', text: t(lang, 'donateNeedFields') });
      return false;
    }
    if (noticeType === 'refund' && !senderAlias.trim()) {
      setStatusMessage({ kind: 'error', text: t(lang, 'donateNeedRefundFields') });
      return false;
    }
    setStatusMessage(null);
    return true;
  };

  const handleSubmitNotice = async () => {
    if (!validateFields()) return;

    const endpoint = config.notifyEndpointUrl.trim();
    if (!endpoint) {
      setStatusMessage({ kind: 'error', text: t(lang, 'donateEndpointMissing') });
      return;
    }

    setSending(true);
    setStatusMessage(null);

    const payload = {
      type: noticeType,
      holderName: holderName.trim(),
      keyword: keyword.trim(),
      amountARS: parsedAmount,
      recipientAlias: config.alias,
      senderAlias: noticeType === 'refund' ? senderAlias.trim() : undefined,
      submittedAt: new Date().toISOString(),
    };

    try {
      const isAppsScript = endpoint.includes('script.google.com');
      if (isAppsScript) {
        await fetch(endpoint, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(payload),
        });
      } else {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
      }

      if (noticeType === 'donation') {
        setNoticeConfirmed(true);
        setStatusMessage({ kind: 'ok', text: t(lang, 'donateSentOk') });
      } else {
        setStatusMessage({ kind: 'ok', text: t(lang, 'donateRefundSentOk') });
      }
    } catch {
      setStatusMessage({
        kind: 'error',
        text: lang === 'es' ? 'No se pudo enviar el aviso en este momento. Intenta nuevamente.' : 'Could not send notice right now. Please try again.',
      });
    } finally {
      setSending(false);
    }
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

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
        <button
          type="button"
          className={`nx-btn ${noticeType === 'donation' ? 'nx-btn-primary' : ''}`}
          style={{ flex: 1, padding: '8px 12px', fontSize: '0.84rem' }}
          onClick={() => {
            setNoticeType('donation');
            setStatusMessage(null);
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
            setStatusMessage(null);
          }}
        >
          {t(lang, 'donateTypeRefund')}
        </button>
      </div>

      <div className="nx-card" style={{ padding: 14, marginTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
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

        {/* Free amount input + quick suggestions */}
        <div>
          <label htmlFor="nx-mp-amount" style={{ display: 'block', fontSize: '0.76rem', color: 'var(--nx-text-muted)', marginBottom: 4 }}>
            {t(lang, 'donateAmountLabel')} *
          </label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              id="nx-mp-amount"
              type="number"
              min={1}
              step="any"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder={t(lang, 'donateAmountPlaceholder')}
              style={{
                flex: '1 1 150px',
                padding: '8px 10px',
                borderRadius: 10,
                background: '#080d1e',
                border: '1px solid rgba(56,189,248,0.45)',
                color: '#ffffff',
                fontSize: '0.95rem',
                fontWeight: 700,
              }}
            />
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {config.suggestedAmountsARS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  className={`nx-btn ${parsedAmount === amt ? 'nx-btn-mp' : ''}`}
                  style={{ padding: '6px 9px', fontSize: '0.76rem' }}
                  onClick={() => setAmountInput(String(amt))}
                >
                  ${amt.toLocaleString('es-AR')}
                </button>
              ))}
            </div>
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

        {statusMessage && (
          <div
            style={{
              fontSize: '0.82rem',
              fontWeight: 600,
              color: statusMessage.kind === 'ok' ? '#34d399' : '#fda4af',
            }}
          >
            {statusMessage.text}
          </div>
        )}

        <button
          type="button"
          disabled={sending}
          className={`nx-btn ${noticeType === 'refund' ? 'nx-btn-danger' : 'nx-btn-mp'}`}
          style={{ width: '100%', padding: '10px 14px' }}
          onClick={() => void handleSubmitNotice()}
        >
          <Send size={16} />
          {sending
            ? t(lang, 'donateSending')
            : noticeType === 'refund'
            ? t(lang, 'donateSendRefundBtn')
            : t(lang, 'donateSendNoticeBtn')}
        </button>
      </div>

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
                    {t(lang, 'donateOpenLink')} ($
                    {(Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : 0).toLocaleString('es-AR')} ARS)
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
