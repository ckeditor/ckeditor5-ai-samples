export type Person = { id: string; name: string };

const USER_PARAMETER = 'user';

export function currentPerson<P extends Person>(people: readonly P[]): P {
  const requested = new URLSearchParams(location.search).get(USER_PARAMETER);

  return people.find(person => person.id === requested) ?? people[0];
}

export function addressFor(person: Person): string {
  const url = new URL(location.href);

  url.searchParams.set(USER_PARAMETER, person.id);

  return url.href;
}

export function showPersonLinks(container: HTMLElement, people: readonly Person[], current: Person): void {
  container.append(
    `You are ${current.name}. Open as `,
    ...people
      .filter(other => other.id !== current.id)
      .flatMap((other, index) => [
        index ? ' or ' : '',
        Object.assign(document.createElement('a'), { href: addressFor(other), target: '_blank', textContent: other.name }),
      ]),
  );
}
