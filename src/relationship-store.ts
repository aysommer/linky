import { create } from 'zustand';

import type { Person } from './relationships';

type RelationshipState = {
  people: readonly Person[];
};

export const useRelationshipStore = create<RelationshipState>(() => ({
  people: [],
}));
