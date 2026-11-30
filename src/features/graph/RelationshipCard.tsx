import { createContext, useContext, useRef } from 'react';
import { Menu, Portal } from '@chakra-ui/react';
import { Handle, Position } from '@xyflow/react';
import type { NodeProps } from '@xyflow/react';

import type { RelationshipAction } from '../../types/editor';
import type { RelationshipNode } from '../../types/graph';
import type { Person } from '../../types/relationships';
import { RELATIONSHIP_LABELS } from '../relationships/options';

type OpenRelationship = (person: Person, action: RelationshipAction, trigger: HTMLButtonElement) => void;

export const RelationshipActionContext = createContext<OpenRelationship | null>(null);

export function RelationshipCard({ data: { person } }: NodeProps<RelationshipNode>) {
  const openRelationship = useContext(RelationshipActionContext);
  const trigger = useRef<HTMLButtonElement>(null);

  function open(action: RelationshipAction) {
    if (person && trigger.current) openRelationship?.(person, action, trigger.current);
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
        <Menu.Root
          aria-label="Relationship actions"
          lazyMount
          unmountOnExit
          onSelect={({ value }) => {
            if (value === 'edit' || value === 'delete') open(value);
          }}
        >
          <Menu.ContextTrigger asChild>
            <button
              ref={trigger}
              className="relationship-card nopan"
              data-category={person.category}
              type="button"
              onClick={(event) => {
                if (event.currentTarget.dataset.state !== 'open') open('edit');
              }}
            >
              <span className="relationship-name">{person.displayName}</span>
              <span className="relationship-category">{RELATIONSHIP_LABELS[person.category]}</span>
              {(person.kinshipType || person.kinshipLabel) && (
                <span className="relationship-kinship">{person.kinshipType ?? person.kinshipLabel}</span>
              )}
              {person.meetingYear && <span className="relationship-kinship">Met in {person.meetingYear}</span>}
            </button>
          </Menu.ContextTrigger>
          <Portal>
            <Menu.Positioner>
              <Menu.Content>
                <Menu.Item value="edit">Edit</Menu.Item>
                <Menu.Item value="delete" color="fg.error">Delete</Menu.Item>
              </Menu.Content>
            </Menu.Positioner>
          </Portal>
        </Menu.Root>
      ) : (
        <div className="relationship-card relationship-card-me">Me</div>
      )}
    </>
  );
}
