import { create } from 'zustand';
import { persist } from 'zustand/middleware';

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
      addPerson: (details) => {
        const person = { ...details, id: crypto.randomUUID() };
        set((state) => ({ people: [...state.people, person] }));
      },
      updatePerson: (id, details) => set((state) => ({
        people: state.people.map((person) => person.id === id ? { ...details, id } : person),
      })),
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
