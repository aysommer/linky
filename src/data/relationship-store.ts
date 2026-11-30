import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { canLinkFamilyBranch, occupiedParent } from '../features/relationships/relationships.ts';
import type { Person, RelationshipDetails } from '../types/relationships';

type RelationshipState = {
  people: readonly Person[];
  replacePeople: (people: readonly Person[]) => void;
  addPerson: (details: RelationshipDetails) => void;
  updatePerson: (id: string, details: RelationshipDetails) => void;
  removePerson: (id: string) => void;
};

function clearInvalidBranches(people: readonly Person[]): readonly Person[] {
  const byId = new Map(people.map((person) => [person.id, person]));
  return people.map((person) => {
    if (person.category !== 'relative' || person.lineageViaId === undefined) return person;
    const via = byId.get(person.lineageViaId);
    if (via && canLinkFamilyBranch(person, via)) return person;
    const { lineageViaId, ...unassigned } = person;
    return unassigned;
  });
}

export const useRelationshipStore = create<RelationshipState>()(
  persist(
    (set) => ({
      people: [],
      replacePeople: (people) => set({ people: clearInvalidBranches(people) }),
      addPerson: (details) => set((state) => {
        if (occupiedParent(state.people, details.kinshipType)) return state;
        return { people: clearInvalidBranches([...state.people, { ...details, id: crypto.randomUUID() }]) };
      }),
      updatePerson: (id, details) => set((state) => {
        if (occupiedParent(state.people, details.kinshipType, id)) return state;
        return { people: clearInvalidBranches(state.people.map((person) => person.id === id ? { ...details, id } : person)) };
      }),
      removePerson: (id) => set((state) => ({
        people: clearInvalidBranches(state.people.filter((person) => person.id !== id)),
      })),
    }),
    {
      name: 'linky-relationships',
      partialize: ({ people }) => ({ people }),
    },
  ),
);
