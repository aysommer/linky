import { Handle, Position } from '@xyflow/react';
import type { NodeProps } from '@xyflow/react';

import type { RelationshipNode } from './relationship-graph';
import { RELATIONSHIP_LABELS } from './relationships';

export function RelationshipCard({ data: { person } }: NodeProps<RelationshipNode>) {
  return (
    <>
      <Handle
        className="relationship-handle"
        isConnectable={false}
        position={person ? Position.Top : Position.Bottom}
        type={person ? 'target' : 'source'}
      />
      {person ? (
        <button className="relationship-card nopan" data-category={person.category} type="button">
          <span className="relationship-name">{person.displayName}</span>
          <span className="relationship-category">{RELATIONSHIP_LABELS[person.category]}</span>
          {person.kinshipLabel && <span className="relationship-kinship">{person.kinshipLabel}</span>}
        </button>
      ) : (
        <div className="relationship-card relationship-card-me">Me</div>
      )}
    </>
  );
}
