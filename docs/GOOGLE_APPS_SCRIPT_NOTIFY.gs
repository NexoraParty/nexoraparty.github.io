/**
 * Google Apps Script — Receptor privado de avisos de donación / devolución para NEXORA PARTY
 *
 * Pasos para activarlo (100% gratis, sin exponer tu correo):
 * 1. Inicia sesión con tu cuenta de Google en https://script.google.com y crea un proyecto nuevo.
 * 2. Pega este código completo y guárdalo.
 * 3. Haz clic en "Implementar" -> "Nueva implementación" -> tipo "Aplicación web".
 *    - Ejecutar como: "Yo" (tu cuenta de Google)
 *    - Quién tiene acceso: "Cualquier usuario"
 * 4. Autoriza los permisos de envío de correo y copia la URL ".../exec".
 * 5. En tu repo de GitHub (Settings -> Secrets and variables -> Actions -> Variables),
 *    crea la variable VITE_DONATION_NOTIFY_URL con esa URL ".../exec" y vuelve a ejecutar el workflow.
 */
function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents || '{}');
    var ownerEmail = Session.getEffectiveUser().getEmail();
    var isRefund = data.type === 'refund';

    var subject = isRefund
      ? '[NEXORA PARTY] DEVOLUCIÓN - Titular: ' + (data.holderName || '') + ' - Clave: ' + (data.keyword || '')
      : '[NEXORA PARTY] AVISO DONACIÓN - Titular: ' + (data.holderName || '') + ' - Clave: ' + (data.keyword || '');

    var lines = [
      isRefund ? 'Solicitud de devolución por error:' : 'Aviso previo de donación:',
      '',
      'Titular de la transferencia: ' + (data.holderName || '-'),
      'Palabra clave: ' + (data.keyword || '-'),
      'Monto informado (ARS): $' + (data.amountARS || 0),
      'Alias destino: ' + (data.recipientAlias || 'matias.q00'),
    ];

    if (isRefund) {
      lines.push('Alias del remitente (para devolver): ' + (data.senderAlias || '-'));
    }
    lines.push('Fecha UTC: ' + (data.submittedAt || new Date().toISOString()));

    MailApp.sendEmail(ownerEmail, subject, lines.join('\n'));

    return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(
      ContentService.MimeType.JSON
    );
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: String(err) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}
