export const RELATIONSHIP_LABELS = {
  relative: 'Relative',
  friend: 'Friend',
  acquaintance: 'Acquaintance',
} as const;

export type RelationshipCategory = keyof typeof RELATIONSHIP_LABELS;

export type RelationshipDetails = { displayName: string } & (
  | { category: 'relative'; kinshipLabel?: string; kinshipType?: KinshipType; lineageViaId?: string; meetingYear?: never }
  | { category: 'friend' | 'acquaintance'; kinshipLabel?: never; kinshipType?: never; lineageViaId?: never; meetingYear?: number }
);

export type Person = RelationshipDetails & { id: string };

export const KINSHIP_TYPES = [
  'Father', 'Mother', 'Grandfather', 'Grandmother', 'Great-grandfather', 'Great-grandmother',
  'Brother', 'Sister',
  'Son', 'Daughter', 'Grandson', 'Granddaughter', 'Great-grandson', 'Great-granddaughter',
  'Uncle', 'Aunt', 'Cousin',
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

const LINEAGE_GENERATIONS: Partial<Record<KinshipType, number>> = {
  'Great-grandfather': -3,
  'Great-grandmother': -3,
  Grandfather: -2,
  Grandmother: -2,
  Father: -1,
  Mother: -1,
  Son: 1,
  Daughter: 1,
  Grandson: 2,
  Granddaughter: 2,
  'Great-grandson': 3,
  'Great-granddaughter': 3,
};

export function familyGeneration(details: RelationshipDetails): number {
  if (details.category !== 'relative') return 0;
  if (details.kinshipType) return LINEAGE_GENERATIONS[details.kinshipType] ?? 0;
  const legacyLabel = details.kinshipLabel?.trim().toLowerCase();
  const match = Object.keys(LINEAGE_GENERATIONS).find((type) => type.toLowerCase() === legacyLabel);
  return isKinshipType(match) ? LINEAGE_GENERATIONS[match] ?? 0 : 0;
}

export function canLinkFamilyBranch(relative: RelationshipDetails, via: Person): boolean {
  const generation = familyGeneration(relative);
  return Math.abs(generation) > 1 &&
    familyGeneration(via) === generation - Math.sign(generation);
}
