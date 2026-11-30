import type { Edge, Node } from '@xyflow/react';

import type { Person } from './relationships';

const ME_NODE_ID = 'me';
const MIN_LAYOUT_RADIUS = 180;
const NODE_SPACING = 220;

export type RelationshipNode = Node<
  { person: Person | null },
  'relationship'
>;

export function createRelationshipGraph(people: readonly Person[]) {
  const nodes: RelationshipNode[] = [
    {
      id: ME_NODE_ID,
      type: 'relationship',
      position: { x: 0, y: 0 },
      data: { person: null },
    },
  ];
  const edges: Edge[] = [];
  const radius = Math.max(
    MIN_LAYOUT_RADIUS,
    (people.length * NODE_SPACING) / (2 * Math.PI),
  );

  people.forEach((person, index) => {
    const nodeId = `person:${person.id}`;
    const angle = (index / people.length) * 2 * Math.PI + Math.PI / 2;

    nodes.push({
      id: nodeId,
      type: 'relationship',
      position: { x: radius * Math.cos(angle), y: radius * Math.sin(angle) },
      data: { person },
    });

    edges.push({ id: nodeId, source: ME_NODE_ID, target: nodeId, type: 'straight' });
  });

  return { nodes, edges };
}
