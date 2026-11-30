import { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Button, Flex, Heading } from '@chakra-ui/react';
import { Background, Controls, ReactFlow } from '@xyflow/react';
import type { NodeOrigin, ReactFlowInstance } from '@xyflow/react';

import { RelationshipCard } from './RelationshipCard';
import { RelationshipDialog } from './RelationshipDialog';
import type { Editor } from './RelationshipDialog';
import { createRelationshipGraph } from './relationship-graph';
import type { RelationshipNode } from './relationship-graph';
import { useRelationshipStore } from './relationship-store';
import { RELATIONSHIP_LABELS } from './relationships';
import type { RelationshipCategory, RelationshipDetails } from './relationships';

import './relationship-graph.css';

const NODE_ORIGIN: NodeOrigin = [0.5, 0.5];
const NODE_TYPES = { relationship: RelationshipCard };
const FIT_OPTIONS = { maxZoom: 1 };

const CATEGORIES: RelationshipCategory[] = ['relative', 'friend', 'acquaintance'];

export function App() {
  const people = useRelationshipStore((state) => state.people);
  const addPerson = useRelationshipStore((state) => state.addPerson);
  const updatePerson = useRelationshipStore((state) => state.updatePerson);
  const removePerson = useRelationshipStore((state) => state.removePerson);
  const { nodes, edges } = useMemo(() => createRelationshipGraph(people), [people]);
  const [editor, setEditor] = useState<Editor | null>(null);
  const graph = useRef<ReactFlowInstance<RelationshipNode> | null>(null);
  const editorTrigger = useRef<HTMLElement | null>(null);
  const firstAction = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    void graph.current?.fitView(FIT_OPTIONS);
  }, [people.length]);

  function getFinalFocus() {
    return editorTrigger.current?.isConnected ? editorTrigger.current : firstAction.current;
  }

  function closeEditor() {
    setEditor(null);
    requestAnimationFrame(() => getFinalFocus()?.focus());
  }

  function saveRelationship(details: RelationshipDetails) {
    if (editor && 'person' in editor) {
      updatePerson(editor.person.id, details);
    } else {
      addPerson(details);
    }
    closeEditor();
  }

  function deleteRelationship(id: string) {
    removePerson(id);
    closeEditor();
  }

  return (
    <Box display="flex" flexDirection="column" height="100dvh">
      <Flex as="header" borderBottomWidth="1px" px={{ base: '3', md: '6' }} py="3" gap="3" align="center" wrap="wrap">
        <Heading as="h1" size="xl">Linky</Heading>
        <Flex gap="2" wrap="wrap" role="group" aria-label="Add a relationship">
          {CATEGORIES.map((category, index) => (
            <Button
              key={category}
              ref={index === 0 ? firstAction : undefined}
              size="sm"
              variant="outline"
              onClick={(event) => {
                editorTrigger.current = event.currentTarget;
                setEditor({ category });
              }}
            >
              Add {RELATIONSHIP_LABELS[category]}
            </Button>
          ))}
        </Flex>
      </Flex>
      <Box as="main" flex="1" minHeight="0" aria-label="Relationship graph">
        <ReactFlow
          aria-label="Relationship graph"
          colorMode="system"
          edges={edges}
          edgesFocusable={false}
          elementsSelectable={false}
          fitView
          fitViewOptions={FIT_OPTIONS}
          minZoom={0.05}
          nodeOrigin={NODE_ORIGIN}
          nodeTypes={NODE_TYPES}
          nodes={nodes}
          nodesConnectable={false}
          nodesDraggable={false}
          nodesFocusable={false}
          onInit={(instance) => { graph.current = instance; }}
          onNodeClick={(event, { data: { person } }) => {
            if (person && event.target instanceof Element) {
              editorTrigger.current = event.target.closest('button');
              setEditor({ person });
            }
          }}
        >
          <Background />
          <Controls showInteractive={false} />
        </ReactFlow>
      </Box>
      {editor && (
        <RelationshipDialog
          editor={editor}
          finalFocus={getFinalFocus}
          onClose={closeEditor}
          onRemove={deleteRelationship}
          onSave={saveRelationship}
        />
      )}
    </Box>
  );
}
