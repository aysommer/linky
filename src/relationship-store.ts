import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { occupiedParent } from './relationships.ts';
import type { Person, RelationshipDetails } from './relationships';

type RelationshipState = {
  people: readonly Person[];
  replacePeople: (people: readonly Person[]) => void;
  addPerson: (details: RelationshipDetails) => void;
  updatePerson: (id: string, details: RelationshipDetails) => void;
  removePerson: (id: string) => void;
};

export const useRelationshipStore = create<RelationshipState>()(
  persist(
    (set) => ({
      people: [],
      replacePeople: (people) => set({ people }),
      addPerson: (details) => set((state) => {
        if (occupiedParent(state.people, details.kinshipType)) return state;
        return { people: [...state.people, { ...details, id: crypto.randomUUID() }] };
      }),
      updatePerson: (id, details) => set((state) => {
        if (occupiedParent(state.people, details.kinshipType, id)) return state;
        return { people: state.people.map((person) => person.id === id ? { ...details, id } : person) };
      }),
      removePerson: (id) => set((state) => ({
        people: state.people.filter((person) => person.id !== id),
      })),
    }),
    {
      name: 'linky-relationships',
      partialize: ({ people }) => ({ people }),
    },
  ),
);
