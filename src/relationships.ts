export const RELATIONSHIP_LABELS = {
  relative: 'Relative',
  friend: 'Friend',
  acquaintance: 'Acquaintance',
} as const;

export type RelationshipCategory = keyof typeof RELATIONSHIP_LABELS;

export type RelationshipDetails = { displayName: string } & (
  | { category: 'relative'; kinshipLabel?: string; kinshipType?: KinshipType; meetingYear?: never }
  | { category: 'friend' | 'acquaintance'; kinshipLabel?: never; kinshipType?: never; meetingYear?: number }
);

export type Person = RelationshipDetails & { id: string };

export const KINSHIP_TYPES = [
  'Father', 'Mother', 'Grandfather', 'Grandmother', 'Brother', 'Sister',
  'Son', 'Daughter', 'Grandson', 'Granddaughter', 'Uncle', 'Aunt', 'Cousin',
  'Nephew', 'Niece', 'Spouse', 'Partner', 'Stepfather', 'Stepmother',
  'Stepbrother', 'Stepsister', 'Other',
] as const;

export type KinshipType = typeof KINSHIP_TYPES[number];

export function isKinshipType(value: unknown): value is KinshipType {
  return KINSHIP_TYPES.some((type) => type === value);
}

export function occupiedParent(people: readonly Person[], type: unknown, exceptId?: string) {
  return (type === 'Father' || type === 'Mother') && people.some((person) =>
    person.id !== exceptId && person.category === 'relative' &&
    (person.kinshipType === type ||
      (!person.kinshipType && person.kinshipLabel?.trim().toLowerCase() === type.toLowerCase())),
  );
}

export function isMeetingYear(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) &&
    value >= 1000 && value <= new Date().getFullYear();
}

export type RelationshipLayer = 'family' | 'social';

export function layerForCategory(category: RelationshipCategory): RelationshipLayer {
  return category === 'relative' ? 'family' : 'social';
}
