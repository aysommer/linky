import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Radio } from '@base-ui/react/radio';
import { RadioGroup } from '@base-ui/react/radio-group';
import { Background, BaseEdge, Controls, ReactFlow } from '@xyflow/react';
import type { EdgeProps, NodeOrigin, ReactFlowInstance } from '@xyflow/react';

import { Button } from '../controls/button';
import { useRelationshipStore } from '../data/relationship-store';
import { RelationshipActionContext, RelationshipCard } from '../features/graph/RelationshipCard';
import { createFamilyGraph, createRelationshipGraph } from '../features/graph/relationship-graph';
import { usePwaUpdate } from '../features/pwa/usePwaUpdate';
import { DeleteRelationshipDialog, RelationshipDialog } from '../features/relationships/RelationshipDialog';
import { RELATIONSHIP_LABELS } from '../features/relationships/options';
import { layerForCategory } from '../features/relationships/relationships';
import { Settings } from '../features/settings/Settings';
import { LanguageContext } from '../i18n/context';
import { createTranslator, readLanguage, saveLanguage } from '../i18n/language';
import type { Language } from '../i18n/language';
import { applySystemTheme, readThemePreference, saveThemePreference } from '../theme/system-theme';
import type { Editor, RelationshipAction } from '../types/editor';
import type { GraphNode, RelationshipEdge } from '../types/graph';
import type { ThemePreference } from '../types/theme';
import type { Person, RelationshipCategory, RelationshipDetails, RelationshipLayer } from '../types/relationships';

import './app.css';
import '../features/graph/relationship-graph.css';

const NODE_ORIGIN: NodeOrigin = [0.5, 0.5];
function RoutedEdge({ data, style }: EdgeProps<RelationshipEdge>) {
  if (!data) return null;
  const path = data.points.map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'} ${x} ${y}`).join(' ');
  return <BaseEdge path={path} style={style} interactionWidth={0} />;
}

const NODE_TYPES = { relationship: RelationshipCard, routeBounds: () => null };
const EDGE_TYPES = { routed: RoutedEdge };
const FIT_OPTIONS = { maxZoom: 1 };
const MAC_DESKTOP = import.meta.env.MODE === 'macos';

const FAMILY_CATEGORIES: RelationshipCategory[] = ['relative'];
const SOCIAL_CATEGORIES: RelationshipCategory[] = ['friend', 'acquaintance'];
const LAYERS = [
  { value: 'family', label: 'relatives' },
  { value: 'social', label: 'friendsAndAcquaintances' },
] as const;

export function App() {
  const people = useRelationshipStore((state) => state.people);
  const addPerson = useRelationshipStore((state) => state.addPerson);
  const updatePerson = useRelationshipStore((state) => state.updatePerson);
  const removePerson = useRelationshipStore((state) => state.removePerson);
  const [layer, setLayer] = useState<RelationshipLayer>('family');
  const pwaUpdate = usePwaUpdate();
  const [language, setLanguage] = useState(readLanguage);
  const t = createTranslator(language);
  const graphLabels = useMemo(() => {
    const translate = createTranslator(language);
    return {
      'controls.ariaLabel': translate('graphControls'),
      'controls.zoomIn.ariaLabel': translate('zoomIn'),
      'controls.zoomOut.ariaLabel': translate('zoomOut'),
      'controls.fitView.ariaLabel': translate('fitView'),
    };
  }, [language]);
  const [theme, setTheme] = useState(readThemePreference);
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>('light');
  const visiblePeople = useMemo(
    () => people.filter(({ category }) => layerForCategory(category) === layer),
    [layer, people],
  );
  const categories = layer === 'family' ? FAMILY_CATEGORIES : SOCIAL_CATEGORIES;
  const { nodes, edges } = useMemo(() => layer === 'family' ? createFamilyGraph(visiblePeople) : createRelationshipGraph(visiblePeople), [layer, visiblePeople]);
  const [editor, setEditor] = useState<Editor | null>(null);
  const graph = useRef<ReactFlowInstance<GraphNode, RelationshipEdge> | null>(null);
  const graphViewport = useRef<HTMLDivElement>(null);
  const editorTrigger = useRef<HTMLElement | null>(null);
  const firstAction = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => applySystemTheme(theme, setResolvedTheme), [theme]);

  useEffect(() => {
    const viewport = graphViewport.current;
    if (!MAC_DESKTOP || !viewport) return;

    let initialZoom = 1;

    function startGesture(event: Event) {
      event.preventDefault();
      initialZoom = graph.current?.getZoom() ?? 1;
    }

    function changeGesture(event: Event) {
      const { scale } = event as Event & { scale?: number };
      if (typeof scale !== 'number' || !Number.isFinite(scale) || scale <= 0) return;
      event.preventDefault();
      void graph.current?.zoomTo(initialZoom * scale);
    }

    viewport.addEventListener('gesturestart', startGesture);
    viewport.addEventListener('gesturechange', changeGesture);
    return () => {
      viewport.removeEventListener('gesturestart', startGesture);
      viewport.removeEventListener('gesturechange', changeGesture);
    };
  }, []);

  useEffect(() => {
    void graph.current?.fitView(FIT_OPTIONS);
  }, [nodes]);

  useLayoutEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  function changeLanguage(preference: Language) {
    saveLanguage(preference);
    setLanguage(preference);
  }

  function changeTheme(preference: ThemePreference) {
    saveThemePreference(preference);
    setTheme(preference);
  }

  const openRelationship = useCallback((person: Person, action: RelationshipAction, trigger: HTMLButtonElement) => {
    editorTrigger.current = trigger;
    setEditor({ person, action });
  }, []);

  function getFinalFocus(): HTMLElement | null {
    const trigger = editorTrigger.current;
    const relationshipId = trigger?.dataset.relationshipId;
    if (relationshipId !== undefined) {
      return graphViewport.current?.querySelector<HTMLButtonElement>(
        `[data-relationship-id="${CSS.escape(relationshipId)}"]`,
      ) ?? firstAction.current;
    }
    return trigger?.isConnected ? trigger : firstAction.current;
  }

  function closeEditor() {
    setEditor(null);

    // Wait for the modal to release the graph and for React Flow to commit any updated card.
    function restoreFocus(remainingFrames: number) {
      const target = getFinalFocus();
      if (target && !target.closest('[inert]')) target.focus({ preventScroll: true });
      if (document.activeElement !== target && remainingFrames > 0) {
        requestAnimationFrame(() => restoreFocus(remainingFrames - 1));
      }
    }

    requestAnimationFrame(() => requestAnimationFrame(() => restoreFocus(12)));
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
    <LanguageContext value={language}>
      <div className="app-shell">
        <header className="app-header">
          <h1 className="app-name">Linky</h1>
          <div className="app-header-actions">
            {(pwaUpdate.status === 'available' || pwaUpdate.status === 'applying') && (
              <Button variant="primary" disabled={pwaUpdate.status === 'applying'} onClick={() => void pwaUpdate.apply()}>
                {t(pwaUpdate.status === 'applying' ? 'pwaApplying' : 'pwaApplyUpdate')}
              </Button>
            )}
            <Settings
              theme={theme}
              language={language}
              pwaUpdate={pwaUpdate}
              onThemeChange={changeTheme}
              onLanguageChange={changeLanguage}
            />
          </div>
        </header>
        <main className="app-main">
          <div className="app-toolbar">
            <div className="add-actions" role="group" aria-label={t('addRelationship')}>
              {categories.map((category, index) => (
                <Button
                  key={category}
                  ref={index === 0 ? firstAction : undefined}
                  onClick={(event) => {
                    editorTrigger.current = event.currentTarget;
                    setEditor({ category });
                  }}
                >
                  <span className="category-dot" data-category={category} aria-hidden="true" />
                  {t(`add${RELATIONSHIP_LABELS[category]}`)}
                </Button>
              ))}
            </div>
            <RadioGroup
              aria-label={t('relationshipLayer')}
              className="layer-switch"
              value={layer}
              onValueChange={(value) => {
                if (value === 'family' || value === 'social') setLayer(value);
              }}
            >
              {LAYERS.map(({ value, label }) => (
                <Radio.Root className="layer-option" key={value} value={value}>
                  <span className="layer-switch-check" aria-hidden="true">✓</span>
                  <span>{t(label)}</span>
                </Radio.Root>
              ))}
            </RadioGroup>
          </div>
          <section className="graph-canvas" aria-label={t('relationshipGraph')}>
            <div className="graph-viewport" ref={graphViewport}>
              <RelationshipActionContext.Provider value={openRelationship}>
                <ReactFlow
                  aria-label={t('relationshipGraph')}
                  key={layer}
                  ariaLabelConfig={graphLabels}
                  colorMode={resolvedTheme}
                  edgeTypes={EDGE_TYPES}
                  edges={edges}
                  edgesFocusable={false}
                  elementsSelectable={false}
                  fitView
                  fitViewOptions={FIT_OPTIONS}
                  minZoom={0.05}
                  panOnScroll={MAC_DESKTOP}
                  zoomOnScroll={!MAC_DESKTOP}
                  zoomOnPinch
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
            </div>
          </section>
        </main>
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
      </div>
    </LanguageContext>
  );
}
