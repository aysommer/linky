export const RELATIONSHIP_LABELS = {
  relative: 'Relative',
  friend: 'Friend',
  acquaintance: 'Acquaintance',
} as const;

export const KINSHIP_TYPES = [
  'Father', 'Mother', 'Grandfather', 'Grandmother', 'Great-grandfather', 'Great-grandmother',
  'Brother', 'Sister',
  'Son', 'Daughter', 'Grandson', 'Granddaughter', 'Great-grandson', 'Great-granddaughter',
  'Uncle', 'Aunt', 'Cousin',
  'Nephew', 'Niece', 'Spouse', 'Partner', 'Stepfather', 'Stepmother',
  'Stepbrother', 'Stepsister', 'Other',
] as const;
