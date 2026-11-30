import { create } from 'zustand';

import type { Person, RelationshipDetails } from './relationships';

type RelationshipState = {
  people: readonly Person[];
  addPerson: (details: RelationshipDetails) => void;
  updatePerson: (id: string, details: RelationshipDetails) => void;
  removePerson: (id: string) => void;
};

export const useRelationshipStore = create<RelationshipState>((set) => ({
  people: [],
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
}));
