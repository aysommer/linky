import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Portal, Stack } from '@chakra-ui/react';

import { Button } from '../../controls/button';
import { Dialog } from '../../controls/dialog';
import { Field, Input, NativeSelect } from '../../controls/form';
import type { Editor } from '../../types/editor';
import type { Person, RelationshipCategory, RelationshipDetails } from '../../types/relationships';
import { KINSHIP_TYPES, RELATIONSHIP_LABELS } from './options';
import { canLinkFamilyBranch, familyGeneration, isKinshipType, isMeetingYear, occupiedParent } from './relationships';

type RelationshipDialogProps = {
  editor: Editor;
  people: readonly Person[];
  onClose: () => void;
  onSave: (details: RelationshipDetails) => void;
  onRemove: (id: string) => void;
  finalFocus: () => HTMLElement | null;
};

export function RelationshipDialog({
  editor,
  people,
  onClose,
  onSave,
  onRemove,
  finalFocus,
}: RelationshipDialogProps) {
  const person = 'person' in editor ? editor.person : null;
  const [category, setCategory] = useState('person' in editor ? editor.person.category : editor.category);
  const [name, setName] = useState(person?.displayName ?? '');
  const [kinship, setKinship] = useState(person?.kinshipType ?? (person?.kinshipLabel ? 'legacy' : ''));
  const [lineageViaId, setLineageViaId] = useState(person?.lineageViaId ?? '');
  const lineageDetails = {
    displayName: '',
    category: 'relative' as const,
    ...(isKinshipType(kinship) ? { kinshipType: kinship } :
      kinship === 'legacy' && person?.kinshipLabel ? { kinshipLabel: person.kinshipLabel } : {}),
  };
  const branchOptions = people.filter((candidate) =>
    candidate.id !== person?.id && canLinkFamilyBranch(lineageDetails, candidate),
  );
  const selectedBranch = branchOptions.find(({ id }) => id === lineageViaId);
  const [year, setYear] = useState(person?.meetingYear?.toString() ?? '');
  const yearInvalid = category !== 'relative' && year !== '' &&
    (!/^\d{4}$/.test(year) || !isMeetingYear(Number(year)));
  const parentTaken = occupiedParent(people, kinship, person?.id);
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null);
  const removeTrigger = useRef<HTMLButtonElement>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const displayName = name.trim();
    if (!displayName || yearInvalid) return;

    if (category === 'relative') {
      if (parentTaken || !kinship) return;
      onSave({
        ...lineageDetails,
        displayName,
        ...(selectedBranch ? { lineageViaId: selectedBranch.id } : {}),
      });
      return;
    }
    onSave({ displayName, category, ...(year ? { meetingYear: Number(year) } : {}) });
  }

  return (
    <>
      <Dialog.Root
        open
        placement="center"
        size="sm"
        scrollBehavior="inside"
        initialFocusEl={() => nameInput.current}
        finalFocusEl={finalFocus}
        onOpenChange={({ open }) => { if (!open) onClose(); }}
      >
        <Portal>
          <Dialog.Backdrop />
          <Dialog.Positioner>
            <Dialog.Content>
              <Dialog.Header>
                <Dialog.Title>
                  {person ? 'Edit relationship' : `Add ${RELATIONSHIP_LABELS[category].toLowerCase()}`}
                </Dialog.Title>
              </Dialog.Header>
              <Dialog.Body>
                <form id="relationship-form" onSubmit={handleSubmit}>
                  <Stack gap="4">
                    <Field.Root required>
                      <Field.Label>Display name</Field.Label>
                      <Input ref={nameInput} value={name} onChange={(event) => setName(event.target.value)} />
                    </Field.Root>
                    {person && (
                      <Field.Root>
                        <Field.Label>Category</Field.Label>
                        <NativeSelect.Root>
                          <NativeSelect.Field
                            value={category}
                            onChange={(event) => setCategory(event.target.value as RelationshipCategory)}
                          >
                            {Object.entries(RELATIONSHIP_LABELS).map(([value, label]) => (
                              <option key={value} value={value}>{label}</option>
                            ))}
                          </NativeSelect.Field>
                          <NativeSelect.Indicator />
                        </NativeSelect.Root>
                      </Field.Root>
                    )}
                    {category === 'relative' ? (
                      <Field.Root required invalid={parentTaken}>
                        <Field.Label htmlFor="kinship-type">Relationship type</Field.Label>
                        <NativeSelect.Root>
                          <NativeSelect.Field id="kinship-type" value={kinship} onChange={(event) => setKinship(event.target.value)}>
                            <option value="" disabled>Select a relationship type</option>
                            {person?.kinshipLabel && <option value="legacy">{person.kinshipLabel} (saved label)</option>}
                            {KINSHIP_TYPES.map((type) => (
                              <option key={type} value={type} disabled={occupiedParent(people, type, person?.id)}>
                                {type}
                              </option>
                            ))}
                          </NativeSelect.Field>
                          <NativeSelect.Indicator />
                        </NativeSelect.Root>
                      </Field.Root>
                    ) : (
                      <Field.Root invalid={yearInvalid}>
                        <Field.Label htmlFor="meeting-year">Year you met (optional)</Field.Label>
                        <Input id="meeting-year" inputMode="numeric" maxLength={4} value={year}
                          onChange={(event) => setYear(event.target.value)} />
                        <Field.ErrorText>Enter a four-digit year up to the current year.</Field.ErrorText>
                      </Field.Root>
                    )}
                    {category === 'relative' && Math.abs(familyGeneration(lineageDetails)) > 1 && (
                      <Field.Root>
                        <Field.Label htmlFor="lineage-branch">Family branch (optional)</Field.Label>
                        <NativeSelect.Root>
                          <NativeSelect.Field id="lineage-branch" value={selectedBranch?.id ?? ''}
                            onChange={(event) => setLineageViaId(event.target.value)}>
                            <option value="">Unassigned</option>
                            {branchOptions.map((candidate) => (
                              <option key={candidate.id} value={candidate.id}>
                                {candidate.displayName} — {candidate.kinshipType ?? candidate.kinshipLabel}
                              </option>
                            ))}
                          </NativeSelect.Field>
                          <NativeSelect.Indicator />
                        </NativeSelect.Root>
                      </Field.Root>
                    )}
                  </Stack>
                </form>
              </Dialog.Body>
              <Dialog.Footer flexWrap="wrap">
                {person && (
                  <Button ref={removeTrigger} variant="ghost" colorPalette="red" me="auto" onClick={() => setConfirmRemoval(true)}>
                    Delete
                  </Button>
                )}
                <Button variant="outline" onClick={onClose}>Cancel</Button>
                <Button form="relationship-form" type="submit" disabled={!name.trim() || yearInvalid || (category === 'relative' && (!kinship || parentTaken))}>Save</Button>
              </Dialog.Footer>
              {person && (
                <DeleteRelationshipDialog
                  person={person}
                  open={confirmRemoval}
                  onClose={() => setConfirmRemoval(false)}
                  onRemove={onRemove}
                  finalFocus={() => removeTrigger.current}
                />
              )}
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </>
  );
}

type DeleteRelationshipDialogProps = {
  person: Person;
  open: boolean;
  onClose: () => void;
  onRemove: (id: string) => void;
  finalFocus: () => HTMLElement | null;
};

export function DeleteRelationshipDialog({
  person, open, onClose, onRemove, finalFocus,
}: DeleteRelationshipDialogProps) {
  const cancel = useRef<HTMLButtonElement>(null);

  return (
    <Dialog.Root
      open={open}
      role="alertdialog"
      placement="center"
      size="sm"
      lazyMount
      initialFocusEl={() => cancel.current}
      finalFocusEl={finalFocus}
      onOpenChange={({ open: nextOpen }) => { if (!nextOpen) onClose(); }}
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content>
            <Dialog.Header><Dialog.Title>Delete relationship?</Dialog.Title></Dialog.Header>
            <Dialog.Body>
              <Dialog.Description>Remove {person.displayName} and their connection from the graph?</Dialog.Description>
            </Dialog.Body>
            <Dialog.Footer>
              <Button ref={cancel} variant="outline" onClick={onClose}>Cancel</Button>
              <Button colorPalette="red" onClick={() => onRemove(person.id)}>Delete</Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
