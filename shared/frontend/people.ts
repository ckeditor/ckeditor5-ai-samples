// For the examples where several people use the page. The example has no sign-in: the address picks the person with
// `?user=<id>`. Your application takes the person from its sign-in.

export type Person = { id: string; name: string };

const USER_PARAMETER = 'user';

/** The person that the address of the page names, or the first person of the example. */
export function currentPerson<P extends Person>(people: readonly P[]): P {
  const requested = new URLSearchParams(location.search).get(USER_PARAMETER);

  return people.find(person => person.id === requested) ?? people[0];
}

/** The address of this page for another person. */
export function addressFor(person: Person): string {
  const url = new URL(location.href);

  url.searchParams.set(USER_PARAMETER, person.id);

  return url.href;
}

/**
 * "You are Alex Kim. Open as Sam Lee or Robin Diaz": the links open the page as another person in a new tab, so you can
 * try the page as several people at once.
 */
export function showPersonLinks(container: HTMLElement, people: readonly Person[], current: Person): void {
  container.append(
    `You are ${current.name}. Open as `,
    ...people.filter(other => other.id !== current.id).flatMap((other, index) => [
      index ? ' or ' : '',
      Object.assign(document.createElement('a'), { href: addressFor(other), target: '_blank', textContent: other.name }),
    ]),
  );
}
