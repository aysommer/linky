import { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Button, Flex, Heading, Text } from '@chakra-ui/react';
import { Background, Controls, ReactFlow } from '@xyflow/react';
import type { NodeOrigin, ReactFlowInstance } from '@xyflow/react';

import { BackupActions } from './BackupActions';
import { RelationshipCard } from './RelationshipCard';
import { RelationshipDialog } from './RelationshipDialog';
import type { Editor } from './RelationshipDialog';
import { createRelationshipGraph } from './relationship-graph';
import type { RelationshipNode } from './relationship-graph';
import { useRelationshipStore } from './relationship-store';
import { RELATIONSHIP_LABELS } from './relationships';
import type { RelationshipCategory, RelationshipDetails } from './relationships';

import './app.css';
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
    <Box className="app-shell">
      <Flex as="header" className="app-header" align="center" justify="space-between" wrap="wrap" gap="3">
        <Flex align="center" gap="2.5">
          <img className="brand-icon" src="/icons/linky-192.png" width="32" height="32" alt="" />
          <Heading as="h1" size="xl" letterSpacing="-0.045em">Linky</Heading>
        </Flex>
        <BackupActions />
      </Flex>
      <Box as="main" className="app-main">
        <Flex align="flex-end" justify="space-between" wrap="wrap" gap="4">
          <Box>
            <Heading as="h2" size="2xl" letterSpacing="-0.045em">Relationships</Heading>
            <Text className="graph-summary" mt="1" role="status">
              {people.length === 0
                ? 'Add someone to start your graph.'
                : `${people.length} ${people.length === 1 ? 'person' : 'people'} connected to you`}
            </Text>
          </Box>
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
                <span className="category-dot" data-category={category} aria-hidden="true" />
                Add {RELATIONSHIP_LABELS[category]}
              </Button>
            ))}
          </Flex>
        </Flex>
        <Box as="section" className="graph-canvas" aria-label="Relationship graph">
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
            <Background gap={24} size={1.2} />
            <Controls showInteractive={false} />
          </ReactFlow>
        </Box>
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
