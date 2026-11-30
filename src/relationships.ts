export const RELATIONSHIP_LABELS = {
  relative: 'Relative',
  friend: 'Friend',
  acquaintance: 'Acquaintance',
} as const;

export type RelationshipCategory = keyof typeof RELATIONSHIP_LABELS;

export type RelationshipDetails = { displayName: string } & (
  | { category: 'relative'; kinshipLabel?: string }
  | { category: 'friend' | 'acquaintance'; kinshipLabel?: never }
);

export type Person = RelationshipDetails & { id: string };
