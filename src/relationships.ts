type PersonDetails = {
  id: string;
  displayName: string;
};

export type Person = PersonDetails &
  (
    | { category: 'relative'; kinshipLabel?: string }
    | { category: 'friend' | 'acquaintance'; kinshipLabel?: never }
  );
