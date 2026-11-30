import type { Node } from '@xyflow/react';

import type { Person } from './relationships';

export type RelationshipNode = Node<
  { person: Person | null },
  'relationship'
>;
