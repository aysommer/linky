import { useMemo } from 'react';
import { Box, Heading } from '@chakra-ui/react';
import { Background, ReactFlow } from '@xyflow/react';
import type { NodeOrigin } from '@xyflow/react';

import { createRelationshipGraph } from './relationship-graph';
import { useRelationshipStore } from './relationship-store';

const NODE_ORIGIN: NodeOrigin = [0.5, 0.5];

export function App() {
  const people = useRelationshipStore((state) => state.people);
  const { nodes, edges } = useMemo(() => createRelationshipGraph(people), [people]);

  return (
    <Box display="flex" flexDirection="column" height="100dvh">
      <Box as="header" borderBottomWidth="1px" px="6" py="4">
        <Heading as="h1" size="xl">Linky</Heading>
      </Box>
      <Box as="main" flex="1" minHeight="0" aria-label="Relationship graph">
        <ReactFlow
          aria-label="Relationship graph"
          colorMode="system"
          edges={edges}
          elementsSelectable={false}
          fitView
          fitViewOptions={{ maxZoom: 1 }}
          nodeOrigin={NODE_ORIGIN}
          nodes={nodes}
          nodesConnectable={false}
          nodesDraggable={false}
        >
          <Background />
        </ReactFlow>
      </Box>
    </Box>
  );
}
