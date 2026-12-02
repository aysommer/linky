import type { Person, RelationshipCategory } from './relationships';

export type RelationshipAction = 'edit' | 'delete';

export type Editor =
  | { category: RelationshipCategory }
  | { person: Person; action: RelationshipAction };
