import type { XYPosition } from '@xyflow/react';

import { canLinkFamilyBranch, familyGeneration } from '../relationships/relationships.ts';
import type { GraphNode, RelationshipEdge, RelationshipNode } from '../../types/graph';
import type { Person } from '../../types/relationships';

const ME_NODE_ID = 'me';
const MIN_LAYOUT_RADIUS = 180;
const NODE_SPACING = 220;
const GENERATION_SPACING = 160;
const ROW_CLEARANCE = 58;
const SIDE_LANE_SPACING = 12;

function card(person: Person | null, x: number, y: number) {
  return {
    id: person ? `person:${person.id}` : ME_NODE_ID,
    type: 'relationship',
    position: { x, y },
    width: person ? 160 : 72,
    height: person ? (person.kinshipType || person.kinshipLabel || person.meetingYear ? 84 : 64) : 43,
    data: { person },
  } satisfies RelationshipNode;
}

type Card = ReturnType<typeof card>;

function edge(from: Card, to: Card, points: XYPosition[], generation = 0): RelationshipEdge {
  return {
    id: to.id,
    source: generation < 0 ? to.id : from.id,
    target: generation < 0 ? from.id : to.id,
    sourceHandle: generation ? 'down' : 'center',
    targetHandle: generation ? 'up' : 'center',
    type: 'routed',
    data: { points: generation < 0 ? points.reverse() : points },
    ...(from.id === ME_NODE_ID && Math.abs(generation) > 1 ? { style: { strokeDasharray: '5 4' } } : {}),
  };
}

function radialPort(node: Card, dx: number, dy: number) {
  const scale = Math.max(Math.abs(dx) / (node.width / 2), Math.abs(dy) / (node.height / 2));
  return { x: node.position.x + dx / scale, y: node.position.y + dy / scale };
}

export function createRelationshipGraph(people: readonly Person[]) {
  const me = card(null, 0, 0);
  const nodes: GraphNode[] = [me];
  const edges: RelationshipEdge[] = [];
  const radius = Math.max(MIN_LAYOUT_RADIUS, (people.length * NODE_SPACING) / (2 * Math.PI));

  people.forEach((person, index) => {
    const angle = (index / people.length) * 2 * Math.PI + Math.PI / 2;
    const x = radius * Math.cos(angle);
    const y = radius * Math.sin(angle);
    const node = card(person, x, y);
    nodes.push(node);
    edges.push(edge(me, node, [radialPort(me, x, y), radialPort(node, -x, -y)]));
  });

  return { nodes, edges };
}

export function createFamilyGraph(people: readonly Person[]) {
  const me = card(null, 0, 0);
  const nodes: GraphNode[] = [me];
  const edges: RelationshipEdge[] = [];
  const relatives = people.filter(({ category }) => category === 'relative');
  const byId = new Map(relatives.map((person) => [person.id, person]));
  const branches = new Map<string, Person[]>();
  const ancestors: Person[] = [];
  const descendants: Person[] = [];
  let sideCount = 0;

  for (const person of relatives) {
    const generation = familyGeneration(person);
    if (generation === 0) {
      const rank = Math.ceil(++sideCount / 2);
      const side = sideCount % 2 === 0 ? 1 : -1;
      const node = card(person, side * rank * NODE_SPACING, 0);
      const laneY = -(ROW_CLEARANCE + (rank - 1) * SIDE_LANE_SPACING);
      nodes.push(node);
      edges.push(edge(me, node, [
        { x: side * me.width / 2, y: 0 },
        { x: side * NODE_SPACING / 2, y: laneY },
        { x: node.position.x, y: laneY },
        { x: node.position.x, y: -node.height / 2 },
      ]));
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

  const sideClearance = sideCount ? ROW_CLEARANCE + (Math.ceil(sideCount / 2) - 1) * SIDE_LANE_SPACING : 0;

  function layoutRow(row: Person[], start: number, via: Card) {
    let offset = start;
    row.forEach((person, index) => {
      const width = subtreeWidth(person) * NODE_SPACING;
      const generation = familyGeneration(person);
      const direction = Math.sign(generation);
      const clearance = direction < 0 ? sideClearance : 0;
      const x = offset + width / 2;
      const y = generation * GENERATION_SPACING + direction * clearance;
      const node = card(person, x, y);
      nodes.push(node);

      const points = [{ x: via.position.x, y: via.position.y + direction * via.height / 2 }];
      if (via === me) {
        // Keep the root fan between the side ports, then enter each subtree's own column.
        points.push(
          { x: -28 + 56 * (index + 1) / (row.length + 1), y: direction * (clearance + 16 + me.height / 2) },
          { x, y: direction * (clearance + GENERATION_SPACING - ROW_CLEARANCE) },
        );
      } else {
        points.push({ x, y: y - direction * ROW_CLEARANCE });
      }
      points.push({ x, y: y - direction * node.height / 2 });
      edges.push(edge(via, node, points, generation));

      const branch = branches.get(person.id);
      if (branch) layoutRow(branch, offset, node);
      offset += width;
    });
  }

  for (const row of [ancestors, descendants]) {
    const width = row.reduce((total, person) => total + subtreeWidth(person), 0);
    layoutRow(row, -width * NODE_SPACING / 2, me);
  }

  if (sideClearance && !ancestors.length) {
    // React Flow fits node bounds, so include the uppermost bend when it lies above every card.
    nodes.push({
      id: 'route-bounds',
      type: 'routeBounds',
      position: { x: 0, y: -sideClearance },
      width: 1,
      height: 1,
      data: {},
      domAttributes: { 'aria-hidden': true },
    });
  }
  return { nodes, edges };
}
