import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Button, Dialog, Field, Input, NativeSelect, Portal, Stack } from '@chakra-ui/react';

import { RELATIONSHIP_LABELS } from './relationships';
import type { Person, RelationshipCategory, RelationshipDetails } from './relationships';

export type Editor = { category: RelationshipCategory } | { person: Person };

type RelationshipDialogProps = {
  editor: Editor;
  onClose: () => void;
  onSave: (details: RelationshipDetails) => void;
  onRemove: (id: string) => void;
  finalFocus: () => HTMLElement | null;
};

export function RelationshipDialog({
  editor,
  onClose,
  onSave,
  onRemove,
  finalFocus,
}: RelationshipDialogProps) {
  const person = 'person' in editor ? editor.person : null;
  const [category, setCategory] = useState('person' in editor ? editor.person.category : editor.category);
  const [name, setName] = useState(person?.displayName ?? '');
  const [kinship, setKinship] = useState(person?.kinshipLabel ?? '');
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null);
  const cancelRemoval = useRef<HTMLButtonElement>(null);
  const removeTrigger = useRef<HTMLButtonElement>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const displayName = name.trim();
    const kinshipLabel = kinship.trim();

    if (!displayName) {
      return;
    }

    if (category === 'relative' && kinshipLabel) {
      onSave({ displayName, category, kinshipLabel });
      return;
    }
    onSave({ displayName, category });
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
                    {category === 'relative' && (
                      <Field.Root>
                        <Field.Label>Kinship (optional)</Field.Label>
                        <Input value={kinship} onChange={(event) => setKinship(event.target.value)} placeholder="e.g. Cousin" />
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
                <Button form="relationship-form" type="submit" disabled={!name.trim()}>Save</Button>
              </Dialog.Footer>
              {person && (
                <Dialog.Root
                  open={confirmRemoval}
                  role="alertdialog"
                  placement="center"
                  size="sm"
                  initialFocusEl={() => cancelRemoval.current}
                  finalFocusEl={() => removeTrigger.current}
                  onOpenChange={({ open }) => setConfirmRemoval(open)}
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
                          <Button ref={cancelRemoval} variant="outline" onClick={() => setConfirmRemoval(false)}>Cancel</Button>
                          <Button colorPalette="red" onClick={() => onRemove(person.id)}>Delete</Button>
                        </Dialog.Footer>
                      </Dialog.Content>
                    </Dialog.Positioner>
                  </Portal>
                </Dialog.Root>
              )}
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </>
  );
}
