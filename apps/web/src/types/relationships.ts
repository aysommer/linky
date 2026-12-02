import type { KINSHIP_TYPES, RELATIONSHIP_LABELS } from '../features/relationships/options';

export type RelationshipCategory = keyof typeof RELATIONSHIP_LABELS;

export type RelationshipDetails = { displayName: string } & (
  | { category: 'relative'; kinshipLabel?: string; kinshipType?: KinshipType; lineageViaId?: string; meetingYear?: never }
  | { category: 'friend' | 'acquaintance'; kinshipLabel?: never; kinshipType?: never; lineageViaId?: never; meetingYear?: number }
);

export type Person = RelationshipDetails & { id: string };

export type KinshipType = typeof KINSHIP_TYPES[number];

export type RelationshipLayer = 'family' | 'social';
