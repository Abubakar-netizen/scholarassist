const configuredApiBase = String(window.SCHOLARASSIST_API_BASE || '').trim();
const isLocalScholarAssistServer =
  window.location.protocol === 'http:' &&
  ['localhost', '127.0.0.1'].includes(window.location.hostname) &&
  window.location.port === '3000';

window.SCHOLARASSIST_API_BASE = configuredApiBase ||
  (isLocalScholarAssistServer ? window.location.origin : '');
