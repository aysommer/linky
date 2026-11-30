import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Box, Button, Flex, Heading, Text } from '@chakra-ui/react';
import { Background, Controls, ReactFlow } from '@xyflow/react';
import type { NodeOrigin, ReactFlowInstance } from '@xyflow/react';

import { BackupActions } from './BackupActions';
import { Settings } from './Settings';
import { applySystemTheme, readThemePreference, saveThemePreference } from './system-theme';
import type { ThemePreference } from './system-theme';
import { RelationshipCard } from './RelationshipCard';
import { RelationshipDialog } from './RelationshipDialog';
import type { Editor } from './RelationshipDialog';
import { createRelationshipGraph } from './relationship-graph';
import type { RelationshipNode } from './relationship-graph';
import { useRelationshipStore } from './relationship-store';
import { layerForCategory, RELATIONSHIP_LABELS } from './relationships';
import type { RelationshipCategory, RelationshipDetails, RelationshipLayer } from './relationships';

import './app.css';
import './relationship-graph.css';

const NODE_ORIGIN: NodeOrigin = [0.5, 0.5];
const NODE_TYPES = { relationship: RelationshipCard };
const FIT_OPTIONS = { maxZoom: 1 };

const FAMILY_CATEGORIES: RelationshipCategory[] = ['relative'];
const SOCIAL_CATEGORIES: RelationshipCategory[] = ['friend', 'acquaintance'];


export function App() {
  const people = useRelationshipStore((state) => state.people);
  const addPerson = useRelationshipStore((state) => state.addPerson);
  const updatePerson = useRelationshipStore((state) => state.updatePerson);
  const removePerson = useRelationshipStore((state) => state.removePerson);
  const [layer, setLayer] = useState<RelationshipLayer>('family');
  const [theme, setTheme] = useState(readThemePreference);
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>('light');
  const visiblePeople = useMemo(
    () => people.filter(({ category }) => layerForCategory(category) === layer),
    [layer, people],
  );
  const categories = layer === 'family' ? FAMILY_CATEGORIES : SOCIAL_CATEGORIES;
  const { nodes, edges } = useMemo(() => createRelationshipGraph(visiblePeople), [visiblePeople]);
  const [editor, setEditor] = useState<Editor | null>(null);
  const graph = useRef<ReactFlowInstance<RelationshipNode> | null>(null);
  const editorTrigger = useRef<HTMLElement | null>(null);
  const firstAction = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => applySystemTheme(theme, setResolvedTheme), [theme]);

  useEffect(() => {
    void graph.current?.fitView(FIT_OPTIONS);
  }, [visiblePeople.length, layer]);

  function changeTheme(preference: ThemePreference) {
    saveThemePreference(preference);
    setTheme(preference);
  }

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
    setLayer(layerForCategory(details.category));
    closeEditor();
  }

  function deleteRelationship(id: string) {
    removePerson(id);
    closeEditor();
  }

  return (
    <Box className="app-shell">
      <Flex as="header" className="app-header" align="center" justify="space-between" wrap="wrap" gap="3">
        <Heading as="h1" size="xl" letterSpacing="-0.045em">Linky</Heading>
        <Flex gap="2" wrap="wrap" align="center">
          <BackupActions />
          <Settings theme={theme} onThemeChange={changeTheme} />
        </Flex>
      </Flex>
      <Box as="main" className="app-main">
        <Flex gap="2" wrap="wrap" role="group" aria-label="Relationship layer">
          <Button size="sm" variant={layer === 'family' ? 'solid' : 'outline'} aria-pressed={layer === 'family'} onClick={() => setLayer('family')}>
            Relatives
          </Button>
          <Button size="sm" variant={layer === 'social' ? 'solid' : 'outline'} aria-pressed={layer === 'social'} onClick={() => setLayer('social')}>
            Friends &amp; acquaintances
          </Button>
        </Flex>
        <Flex align="flex-end" justify="space-between" wrap="wrap" gap="4">
          <Box>
            <Heading as="h2" size="2xl" letterSpacing="-0.045em">{layer === 'family' ? 'Relatives' : 'Friends & acquaintances'}</Heading>
            <Text className="graph-summary" mt="1" role="status">
              {visiblePeople.length === 0
                ? 'Add someone to start your graph.'
                : `${visiblePeople.length} ${visiblePeople.length === 1 ? 'person' : 'people'} connected to you`}
            </Text>
          </Box>
          <Flex gap="2" wrap="wrap" role="group" aria-label="Add a relationship">
            {categories.map((category, index) => (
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
          <Box className="graph-viewport">
            <ReactFlow
              aria-label="Relationship graph"
              key={layer}
              colorMode={resolvedTheme}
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
      </Box>
      {editor && (
        <RelationshipDialog
          editor={editor}
          people={people}
          finalFocus={getFinalFocus}
          onClose={closeEditor}
          onRemove={deleteRelationship}
          onSave={saveRelationship}
        />
      )}
    </Box>
  );
}
