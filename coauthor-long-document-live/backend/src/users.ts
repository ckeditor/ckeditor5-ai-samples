export type User = {
  id: string;
  name: string;
  team: string;
  role: string;
};

export const USERS: readonly User[] = [
  { id: 'finn', name: 'Finn Carter', team: 'finance', role: 'Finance lead' },
  { id: 'leo', name: 'Leo Grant', team: 'legal', role: 'Legal counsel' },
  { id: 'rita', name: 'Rita Stone', team: 'risk', role: 'Risk manager' },
  { id: 'ada', name: 'Ada Brooks', team: 'business', role: 'Business lead' },
];
