import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { commitDesktopValue, platformStorage } from './platform-storage.ts';
import { canLinkFamilyBranch, occupiedParent } from '../features/relationships/relationships.ts';
import type { Person, RelationshipDetails } from '../types/relationships';

const STORAGE_KEY = 'linky-relationships';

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

function createRelationshipId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();

  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

export const useRelationshipStore = create<RelationshipState>()(
  persist(
    (set) => ({
      people: [],
      replacePeople: (people) => set({ people: clearInvalidBranches(people) }),
      addPerson: (details) => set((state) => {
        if (occupiedParent(state.people, details.kinshipType)) return state;
        return { people: clearInvalidBranches([...state.people, { ...details, id: createRelationshipId() }]) };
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
      name: STORAGE_KEY,
      storage: createJSONStorage(() => platformStorage),
      partialize: ({ people }) => ({ people }),
    },
  ),
);

export async function restorePeople(people: readonly Person[]): Promise<void> {
  const normalized = clearInvalidBranches(people);
  await commitDesktopValue(STORAGE_KEY, JSON.stringify({ state: { people: normalized }, version: 0 }));
  useRelationshipStore.getState().replacePeople(normalized);
}
