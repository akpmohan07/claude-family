// Replay the explainer full screen over the console. Closes with ×, Escape, or "I agree".
import { renderExplainer } from '../explainer.js';
import { renderRisks } from '../risks.js';

export function openExplainer(doc, { rooms, agreement, notice = null, risks = false }) {
  doc.querySelector('.cf-overlay')?.remove();
  const overlay = doc.createElement('div');
  overlay.className = 'cf-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'How your spaces work');
  const close = doc.createElement('button');
  close.type = 'button';
  close.className = 'cf-overlay-close';
  close.setAttribute('aria-label', 'Close');
  close.textContent = 'Close';
  const body = doc.createElement('div');
  body.className = 'cf-overlay-body';
  overlay.append(close, body);
  doc.body.append(overlay);

  let explainer = null;
  const onKey = (e) => e.key === 'Escape' && done();
  function done() {
    explainer?.destroy?.();
    overlay.remove();
    doc.removeEventListener('keydown', onKey);
  }
  close.addEventListener('click', done);
  doc.addEventListener('keydown', onKey);
  const showExplainer = () => {
    body.replaceChildren();
    explainer = renderExplainer(body, { rooms, agreement, notice, onAgree: done });
  };
  if (risks) renderRisks(body, { onContinue: showExplainer, onBack: done });
  else showExplainer();
  close.focus();
  return { close: done };
}
