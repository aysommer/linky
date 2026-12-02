import assert from 'node:assert/strict';
import test from 'node:test';

import { createFamilyGraph, createRelationshipGraph } from '../src/features/graph/relationship-graph.ts';

const EPSILON = 1e-8;
const subtract = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
const cross = (a, b) => a.x * b.y - a.y * b.x;
const dot = (a, b) => a.x * b.x + a.y * b.y;
const atEnd = (t) => Math.abs(t) < EPSILON || Math.abs(t - 1) < EPSILON;
const onSegment = (t) => t >= -EPSILON && t <= 1 + EPSILON;

function pathsIntersect([a, b], [c, d], allowEndpoint = () => false) {
  const offset = subtract(c, a);
  const u = subtract(b, a);
  const v = subtract(d, c);
  const determinant = cross(u, v);
  if (Math.abs(determinant) < EPSILON) {
    if (Math.abs(cross(u, offset)) >= EPSILON) return false;
    const start = dot(offset, u) / dot(u, u);
    const end = dot(subtract(d, a), u) / dot(u, u);
    const low = Math.max(0, Math.min(start, end));
    const high = Math.min(1, Math.max(start, end));
    return high - low > EPSILON || (
      high >= low - EPSILON && !allowEndpoint(low, (low - start) / (end - start))
    );
  }
  const t = cross(offset, v) / determinant;
  const s = cross(offset, u) / determinant;
  return onSegment(t) && onSegment(s) && !allowEndpoint(t, s);
}

function segments(points) {
  return points.slice(1).map((point, index) => [points[index], point]);
}

function edgeEndpoint(edge, segmentIndex, t) {
  if (segmentIndex === 0 && Math.abs(t) < EPSILON) return edge.source;
  if (segmentIndex === edge.data.points.length - 2 && Math.abs(t - 1) < EPSILON) return edge.target;
  return null;
}

function checkRoutes({ nodes, edges }) {
  for (const [index, edge] of edges.entries()) {
    const route = segments(edge.data.points);
    for (const node of nodes.filter(({ type }) => type === 'relationship')) {
      // Inset the rectangle so the card's own port counts as boundary, not interior.
      const { x, y } = node.position;
      const left = x - node.width / 2 + 0.01;
      const right = x + node.width / 2 - 0.01;
      const top = y - node.height / 2 + 0.01;
      const bottom = y + node.height / 2 - 0.01;
      const outline = segments([{ x: left, y: top }, { x: right, y: top },
        { x: right, y: bottom }, { x: left, y: bottom }, { x: left, y: top }]);

      for (const [a, b] of route) {
        assert.ok(!outline.some((side) => pathsIntersect([a, b], side)), `${edge.id} enters ${node.id}`);
      }
    }

    for (const other of edges.slice(index + 1)) {
      for (const [i, segment] of route.entries()) {
        for (const [j, otherSegment] of segments(other.data.points).entries()) {
          const sharedPort = (t, s) => {
            if (!atEnd(t) || !atEnd(s)) return false;
            const port = edgeEndpoint(edge, i, t);
            return port !== null && port === edgeEndpoint(other, j, s);
          };
          assert.ok(!pathsIntersect(segment, otherSegment, sharedPort), `${edge.id} crosses ${other.id}`);
        }
      }
    }
  }
}

function relative(id, kinshipType, lineageViaId) {
  return { id, displayName: id, category: 'relative', kinshipType, lineageViaId };
}

test('family routes clear cards and other branches across skipped generations and side lanes', () => {
  const siblings = Array.from({ length: 14 }, (_, i) => relative(`sibling-${i}`, 'Sister'));
  const family = [
    relative('grandmother', 'Grandmother'),
    relative('father', 'Father'),
    relative('paternal-grandfather', 'Grandfather', 'father'),
    relative('mother', 'Mother'),
    relative('maternal-grandfather', 'Grandfather', 'mother'),
    relative('maternal-grandmother', 'Grandmother', 'mother'),
    relative('unassigned-grandson', 'Grandson'),
    relative('daughter', 'Daughter'),
    relative('grandson', 'Grandson', 'daughter'),
    relative('granddaughter', 'Granddaughter', 'daughter'),
    ...siblings,
  ];

  checkRoutes(createFamilyGraph(family));
  checkRoutes(createFamilyGraph(family.toReversed()));
  const sideOnly = createFamilyGraph(siblings);
  checkRoutes(sideOnly);
  assert.equal(sideOnly.nodes.find(({ type }) => type === 'routeBounds').position.y,
    Math.min(...sideOnly.edges.flatMap(({ data }) => data.points.map(({ y }) => y))));
});

test('radial routes clear the cards in sparse and dense social graphs', () => {
  const contacts = Array.from({ length: 40 }, (_, i) => ({
    id: `contact-${i}`,
    displayName: `Contact ${i}`,
    category: i % 2 ? 'friend' : 'acquaintance',
    meetingYear: i % 3 ? 2020 : undefined,
  }));
  for (let count = 1; count <= contacts.length; count++) {
    checkRoutes(createRelationshipGraph(contacts.slice(0, count)));
  }
});
