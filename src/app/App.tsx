import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Box, Flex, Heading, SegmentGroup } from '@chakra-ui/react';
import { Background, Controls, ReactFlow } from '@xyflow/react';
import type { NodeOrigin, ReactFlowInstance } from '@xyflow/react';

import { Button, ButtonGroup } from '../controls/button';
import { useRelationshipStore } from '../data/relationship-store';
import { RelationshipActionContext, RelationshipCard } from '../features/graph/RelationshipCard';
import { createFamilyGraph, createRelationshipGraph } from '../features/graph/relationship-graph';
import { DeleteRelationshipDialog, RelationshipDialog } from '../features/relationships/RelationshipDialog';
import { RELATIONSHIP_LABELS } from '../features/relationships/options';
import { layerForCategory } from '../features/relationships/relationships';
import { Settings } from '../features/settings/Settings';
import { applySystemTheme, readThemePreference, saveThemePreference } from '../theme/system-theme';
import type { Editor, RelationshipAction } from '../types/editor';
import type { RelationshipNode } from '../types/graph';
import type { ThemePreference } from '../types/theme';
import type { Person, RelationshipCategory, RelationshipDetails, RelationshipLayer } from '../types/relationships';

import './app.css';
import '../features/graph/relationship-graph.css';

const NODE_ORIGIN: NodeOrigin = [0.5, 0.5];
const NODE_TYPES = { relationship: RelationshipCard };
const FIT_OPTIONS = { maxZoom: 1 };

const FAMILY_CATEGORIES: RelationshipCategory[] = ['relative'];
const SOCIAL_CATEGORIES: RelationshipCategory[] = ['friend', 'acquaintance'];
const LAYERS = [
  { value: 'family', label: 'Relatives' },
  { value: 'social', label: 'Friends & acquaintances' },
];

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
  const { nodes, edges } = useMemo(() => layer === 'family' ? createFamilyGraph(visiblePeople) : createRelationshipGraph(visiblePeople), [layer, visiblePeople]);
  const [editor, setEditor] = useState<Editor | null>(null);
  const graph = useRef<ReactFlowInstance<RelationshipNode> | null>(null);
  const editorTrigger = useRef<HTMLElement | null>(null);
  const firstAction = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => applySystemTheme(theme, setResolvedTheme), [theme]);

  useEffect(() => {
    void graph.current?.fitView(FIT_OPTIONS);
  }, [nodes]);

  function changeTheme(preference: ThemePreference) {
    saveThemePreference(preference);
    setTheme(preference);
  }

  const openRelationship = useCallback((person: Person, action: RelationshipAction, trigger: HTMLButtonElement) => {
    editorTrigger.current = trigger;
    setEditor({ person, action });
  }, []);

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
          <Settings theme={theme} onThemeChange={changeTheme} />
        </Flex>
      </Flex>
      <Box as="main" className="app-main">
        <Flex align="center" justify="space-between" wrap="wrap" gap="3">
          <ButtonGroup attached size="sm" variant="outline" role="group" aria-label="Add a relationship">
            {categories.map((category, index) => (
              <Button
                key={category}
                ref={index === 0 ? firstAction : undefined}
                rounded="full"
                px="3"
                onClick={(event) => {
                  editorTrigger.current = event.currentTarget;
                  setEditor({ category });
                }}
              >
                <span className="category-dot" data-category={category} aria-hidden="true" />
                Add {RELATIONSHIP_LABELS[category]}
              </Button>
            ))}
          </ButtonGroup>
          <SegmentGroup.Root
            aria-label="Relationship layer"
            className="layer-switch"
            size="sm"
            value={layer}
            onValueChange={({ value }) => {
              if (value === 'family' || value === 'social') setLayer(value);
            }}
          >
            {LAYERS.map(({ value, label }) => (
              <SegmentGroup.Item key={value} value={value}>
                <span className="layer-switch-check" aria-hidden="true">✓</span>
                <SegmentGroup.ItemText>{label}</SegmentGroup.ItemText>
                <SegmentGroup.ItemHiddenInput />
              </SegmentGroup.Item>
            ))}
          </SegmentGroup.Root>
        </Flex>
        <Box as="section" className="graph-canvas" aria-label="Relationship graph">
          <Box className="graph-viewport">
            <RelationshipActionContext.Provider value={openRelationship}>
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
              >
                <Background gap={24} size={1.2} />
                <Controls showInteractive={false} />
              </ReactFlow>
            </RelationshipActionContext.Provider>
          </Box>
        </Box>
      </Box>
      {editor && ('person' in editor && editor.action === 'delete' ? (
        <DeleteRelationshipDialog
          person={editor.person}
          open
          finalFocus={getFinalFocus}
          onClose={closeEditor}
          onRemove={deleteRelationship}
        />
      ) : (
        <RelationshipDialog
          editor={editor}
          people={people}
          finalFocus={getFinalFocus}
          onClose={closeEditor}
          onRemove={deleteRelationship}
          onSave={saveRelationship}
        />
      ))}
    </Box>
  );
}
