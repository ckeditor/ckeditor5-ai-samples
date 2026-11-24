/** The person on the page. `tone` names the colour of the person, such as the team: see `.tone_*` in `workspace.css`. */
export type WorkspacePerson = { name: string; role: string; tone?: string };

/**
 * Shows the person who is signed in, in the two places of the workspace page:
 *
 * - `me`: at the bottom of the sidebar, with the role.
 * - `badge`: at the top of the page, with `detail`, a short line such as what the person can change. So two windows
 *   side by side say who is who.
 */
export function showPerson(
  { me, badge }: { me: HTMLElement; badge: HTMLElement },
  { name, role, tone }: WorkspacePerson,
  detail: string,
): void {
  const toneClass = tone ? ` tone_${tone}` : '';

  me.innerHTML = `
    <span class="avatar${toneClass}"></span>
    <div class="me__text"><div class="me__name"></div><div class="me__role"></div></div>`;
  me.querySelector('.avatar')!.textContent = initials(name);
  me.querySelector('.me__name')!.textContent = name;
  me.querySelector('.me__role')!.textContent = role;

  badge.className = `whoami${toneClass}`;
  badge.innerHTML = '<span class="avatar"></span><span class="whoami__text"><b></b><span></span></span>';
  badge.querySelector('.avatar')!.textContent = initials(name);
  badge.querySelector('b')!.textContent = name;
  badge.querySelector('.whoami__text span')!.textContent = detail;
}

/** "FC" for "Finn Carter": the text of an avatar. */
export function initials(name: string): string {
  return name.split(' ').map(part => part[0]).join('').slice(0, 2);
}
