// Member view: an account button where claude.ai's own account menu would be. Opens Claude Family settings.
export function renderAccountChip(doc, { memberName, onOpen }) {
  if (doc.getElementById('cf-account')) return;
  const chip = doc.createElement('button');
  chip.type = 'button';
  chip.id = 'cf-account';
  chip.setAttribute('aria-label', `${memberName}: Claude Family settings`);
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
  chip.addEventListener('click', onOpen);
  doc.body.append(chip);
}
