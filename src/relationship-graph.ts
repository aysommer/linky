import type { Edge, Node } from '@xyflow/react';

import { canLinkFamilyBranch, familyGeneration } from './relationships.ts';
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

    edges.push({ id: nodeId, source: ME_NODE_ID, target: nodeId, sourceHandle: 'center', targetHandle: 'center', type: 'straight' });
  });

  return { nodes, edges };
}

const GENERATION_SPACING = 160;

export function createFamilyGraph(people: readonly Person[]) {
  const { nodes, edges } = createRelationshipGraph([]);
  const relatives = people.filter(({ category }) => category === 'relative');
  const byId = new Map(relatives.map((person) => [person.id, person]));
  const branches = new Map<string, Person[]>();
  const ancestors: Person[] = [];
  const descendants: Person[] = [];
  let sideCount = 0;

  function addNode(person: Person, x: number, y: number) {
    nodes.push({
      id: `person:${person.id}`,
      type: 'relationship',
      position: { x, y },
      data: { person },
    });
  }

  for (const person of relatives) {
    const generation = familyGeneration(person);
    if (generation === 0) {
      const column = Math.ceil(++sideCount / 2) * (sideCount % 2 === 0 ? 1 : -1);
      addNode(person, column * NODE_SPACING, 0);
      edges.push({ id: `person:${person.id}`, source: ME_NODE_ID, target: `person:${person.id}`, sourceHandle: 'center', targetHandle: 'center', type: 'straight' });
      continue;
    }
    const via = person.lineageViaId ? byId.get(person.lineageViaId) : undefined;
    if (via && canLinkFamilyBranch(person, via)) {
      const branch = branches.get(via.id) ?? [];
      branch.push(person);
      branches.set(via.id, branch);
    } else {
      (generation < 0 ? ancestors : descendants).push(person);
    }
  }

  function subtreeWidth(person: Person): number {
    return branches.get(person.id)?.reduce((total, member) => total + subtreeWidth(member), 0) ?? 1;
  }

  function layoutRow(row: Person[], start: number, viaNodeId: string) {
    let offset = start;
    for (const person of row) {
      const width = subtreeWidth(person) * NODE_SPACING;
      const generation = familyGeneration(person);
      const nodeId = `person:${person.id}`;
      addNode(person, offset + width / 2, generation * GENERATION_SPACING);
      edges.push({
        id: nodeId,
        source: generation < 0 ? nodeId : viaNodeId,
        target: generation < 0 ? viaNodeId : nodeId,
        sourceHandle: 'down',
        targetHandle: 'up',
        type: 'smoothstep',
        ...(viaNodeId === ME_NODE_ID && Math.abs(generation) > 1 ? { style: { strokeDasharray: '5 4' } } : {}),
      });
      const branch = branches.get(person.id);
      if (branch) layoutRow(branch, offset, nodeId);
      offset += width;
    }
  }

  for (const row of [ancestors, descendants]) {
    const width = row.reduce((total, person) => total + subtreeWidth(person), 0);
    layoutRow(row, -width * NODE_SPACING / 2, ME_NODE_ID);
  }
  return { nodes, edges };
}
