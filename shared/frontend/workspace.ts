export type WorkspacePerson = { name: string; role: string; tone?: string };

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

export function initials(name: string): string {
  return name
    .split(' ')
    .map(part => part[0])
    .join('')
    .slice(0, 2);
}
