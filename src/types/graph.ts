import type { Edge, Node, XYPosition } from '@xyflow/react';

import type { Person } from './relationships';

export type RelationshipNode = Node<
  { person: Person | null },
  'relationship'
>;

export type GraphNode = RelationshipNode | Node<Record<string, never>, 'routeBounds'>;

export type RelationshipEdge = Edge<{ points: XYPosition[] }, 'routed'>;
