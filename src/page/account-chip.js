// Member view: an account button where claude.ai's own account menu would be. A small menu offers
// Family Spaces settings and leaving member mode (both open the settings page).
import { syncLabels } from '../lib/copy.js';
import { toast } from '../ui/busy.js';

export function renderAccountChip(doc, { memberName, onOpen, onSync = async () => {} }) {
  if (doc.getElementById('cf-account')) return;
  const chip = doc.createElement('button');
  chip.type = 'button';
  chip.id = 'cf-account';
  chip.setAttribute('aria-label', `${memberName}: Family Spaces`);
  chip.setAttribute('aria-haspopup', 'menu');
  const avatar = doc.createElement('span');
  avatar.className = 'cf-avatar';
  avatar.textContent = [...memberName.trim()][0]?.toUpperCase() ?? '?';
  const text = doc.createElement('span');
  text.className = 'cf-account-text';
  const name = doc.createElement('strong');
  name.textContent = memberName;
  const role = doc.createElement('small');
  role.textContent = 'Member · Family Spaces';
  text.append(name, role);
  chip.append(avatar, text);

  const menu = doc.createElement('div');
  menu.id = 'cf-account-menu';
  menu.setAttribute('role', 'menu');
  menu.hidden = true;
  const item = (label, section) => {
    const b = doc.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'menuitem');
    b.textContent = label;
    b.addEventListener('click', () => {
      menu.hidden = true;
      onOpen(section);
    });
    return b;
  };
  // Sync now: read the family data and chat lists at once, skipping the 5-minute gate.
  const labels = syncLabels();
  const sync = doc.createElement('button');
  sync.type = 'button';
  sync.setAttribute('role', 'menuitem');
  sync.textContent = labels.idle;
  sync.addEventListener('click', async () => {
    if (sync.disabled) return;
    sync.disabled = true;
    sync.classList.add('cf-busy');
    sync.textContent = labels.busy;
    try {
      await onSync();
      sync.textContent = labels.done;
      toast(doc, labels.upToDate);
    } catch (e) {
      sync.textContent = labels.failed;
      toast(doc, e?.message ?? labels.failed, { kind: 'error' });
    } finally {
      sync.disabled = false;
      sync.classList.remove('cf-busy');
    }
  });
  menu.append(sync, item('Settings'), item('Leave member mode', 'settings'));
  chip.addEventListener('click', () => {
    menu.hidden = !menu.hidden;
  });
  doc.body.append(chip, menu);
}
