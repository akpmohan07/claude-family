// Member view: an account button where claude.ai's own account menu would be. A small menu offers
// Claude Family settings and leaving member mode (both open the settings page).
export function renderAccountChip(doc, { memberName, onOpen }) {
  if (doc.getElementById('cf-account')) return;
  const chip = doc.createElement('button');
  chip.type = 'button';
  chip.id = 'cf-account';
  chip.setAttribute('aria-label', `${memberName}: Claude Family`);
  chip.setAttribute('aria-haspopup', 'menu');
  const avatar = doc.createElement('span');
  avatar.className = 'cf-avatar';
  avatar.textContent = [...memberName.trim()][0]?.toUpperCase() ?? '?';
  const text = doc.createElement('span');
  text.className = 'cf-account-text';
  const name = doc.createElement('strong');
  name.textContent = memberName;
  const role = doc.createElement('small');
  role.textContent = 'Member · Claude Family';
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
  menu.append(item('Settings'), item('Leave member mode', 'settings'));
  chip.addEventListener('click', () => {
    menu.hidden = !menu.hidden;
  });
  doc.body.append(chip, menu);
}
