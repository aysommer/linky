import { createContext, useContext, useRef } from 'react';
import { ContextMenu } from '@base-ui/react/context-menu';
import { Handle, Position } from '@xyflow/react';
import type { NodeProps } from '@xyflow/react';

import { useTranslation } from '../../i18n/context';
import type { RelationshipAction } from '../../types/editor';
import type { RelationshipNode } from '../../types/graph';
import type { Person } from '../../types/relationships';

type OpenRelationship = (person: Person, action: RelationshipAction, trigger: HTMLButtonElement) => void;

export const RelationshipActionContext = createContext<OpenRelationship | null>(null);

export function RelationshipCard({ data: { person } }: NodeProps<RelationshipNode>) {
  const t = useTranslation();
  const openRelationship = useContext(RelationshipActionContext);
  const trigger = useRef<HTMLButtonElement>(null);
  const openingDialog = useRef(false);

  function open(action: RelationshipAction) {
    if (person && trigger.current) openRelationship?.(person, action, trigger.current);
  }

  function openFromMenu(action: RelationshipAction) {
    openingDialog.current = true;
    open(action);
  }

  return (
    <>
      <Handle
        id="center"
        className="relationship-handle-center"
        isConnectable={false}
        position={person ? Position.Top : Position.Bottom}
        type={person ? 'target' : 'source'}
      />
      <Handle id="up" className="relationship-handle-hidden" isConnectable={false} position={Position.Top} type="target" />
      <Handle id="down" className="relationship-handle-hidden" isConnectable={false} position={Position.Bottom} type="source" />
      {person ? (
        <ContextMenu.Root onOpenChange={(isOpen) => {
          if (isOpen) openingDialog.current = false;
        }}>
          <ContextMenu.Trigger
            render={<button ref={trigger} type="button" />}
            className="relationship-card nopan"
            data-category={person.category}
            data-relationship-id={person.id}
            aria-keyshortcuts="Shift+F10"
            onKeyDown={(event) => {
              if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
              event.preventDefault();
              const button = event.currentTarget;
              const bounds = button.getBoundingClientRect();
              button.dispatchEvent(new MouseEvent('contextmenu', {
                bubbles: true,
                cancelable: true,
                clientX: bounds.left + bounds.width / 2,
                clientY: bounds.bottom,
              }));
            }}
            onClick={(event) => {
              if (!event.currentTarget.hasAttribute('data-popup-open')) open('edit');
            }}
          >
            <span className="relationship-name">{person.displayName}</span>
            <span className="relationship-category">{t(person.category)}</span>
            {(person.kinshipType || person.kinshipLabel) && (
              <span className="relationship-kinship">{person.kinshipType ? t(person.kinshipType) : person.kinshipLabel}</span>
            )}
            {person.meetingYear && <span className="relationship-kinship">{t('metIn', { year: person.meetingYear })}</span>}
          </ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner className="relationship-menu-positioner">
              <ContextMenu.Popup
                className="relationship-menu"
                aria-label={t('relationshipActions')}
                finalFocus={() => openingDialog.current ? false : trigger.current}
              >
                <ContextMenu.Item className="relationship-menu-item" onClick={() => openFromMenu('edit')}>{t('edit')}</ContextMenu.Item>
                <ContextMenu.Item className="relationship-menu-item relationship-menu-delete" onClick={() => openFromMenu('delete')}>
                  {t('delete')}
                </ContextMenu.Item>
              </ContextMenu.Popup>
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>
      ) : (
        <div className="relationship-card relationship-card-me">{t('me')}</div>
      )}
    </>
  );
}
