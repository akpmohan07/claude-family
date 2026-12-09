// Rules for adding a member: one space per person, one person per Project.

export function validateNewMember({ name, projectId }, existing) {
  const clean = String(name ?? '').trim();
  if (!clean) return "Type the member's name.";
  if (clean.length > 40) return 'Use a name of 40 characters or fewer.';
  const sameName = existing.find((m) => m.name.trim().toLowerCase() === clean.toLowerCase());
  if (sameName) return `${clean} already has a space.`;
  if (projectId === undefined) return null; // name-only check, before a Project is chosen
  if (!projectId) return "Pick the member's Project.";
  const sameProject = existing.find((m) => m.projectId === projectId);
  if (sameProject) return `That Project is already ${sameProject.name}'s space.`;
  return null;
}
