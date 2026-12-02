import { useRef, useState } from 'react';
import type { FormEvent } from 'react';

import { Button } from '../../controls/button';
import { AlertDialog, Dialog } from '../../controls/dialog';
import { Field, Input } from '../../controls/form';
import { useTranslation } from '../../i18n/context';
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
  const t = useTranslation();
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
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="dialog-backdrop" />
        <Dialog.Viewport className="dialog-viewport">
          <Dialog.Popup className="dialog-popup" initialFocus={nameInput} finalFocus={finalFocus}>
            <header className="dialog-header">
              <Dialog.Title className="dialog-title">
                {person ? t('editRelationship') : t(`add${RELATIONSHIP_LABELS[category]}`)}
              </Dialog.Title>
            </header>
            <div className="dialog-body">
              <form className="form-grid" id="relationship-form" onSubmit={handleSubmit}>
                <Field.Root className="form-field">
                  <Field.Label className="form-label">{t('displayName')}</Field.Label>
                  <Input className="form-input" required ref={nameInput} value={name}
                    onChange={(event) => setName(event.target.value)} />
                </Field.Root>
                {person && (
                  <div className="form-field">
                    <label className="form-label" htmlFor="relationship-category">{t('category')}</label>
                    <select className="form-input form-select" id="relationship-category" value={category}
                      onChange={(event) => setCategory(event.target.value as RelationshipCategory)}>
                      {(Object.keys(RELATIONSHIP_LABELS) as RelationshipCategory[]).map((value) => (
                        <option key={value} value={value}>{t(value)}</option>
                      ))}
                    </select>
                  </div>
                )}
                {category === 'relative' ? (
                  <div className="form-field">
                    <label className="form-label" htmlFor="kinship-type">{t('relationshipType')}</label>
                    <select className="form-input form-select" id="kinship-type" required value={kinship}
                      aria-invalid={parentTaken || undefined} onChange={(event) => setKinship(event.target.value)}>
                      <option value="" disabled>{t('chooseRelationshipType')}</option>
                      {person?.kinshipLabel && <option value="legacy">{t('savedLabel', { label: person.kinshipLabel })}</option>}
                      {KINSHIP_TYPES.map((type) => (
                        <option key={type} value={type} disabled={occupiedParent(people, type, person?.id)}>
                          {t(type)}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <Field.Root className="form-field" invalid={yearInvalid}>
                    <Field.Label className="form-label">{t('meetingYear')}</Field.Label>
                    <Input className="form-input" inputMode="numeric" maxLength={4} value={year}
                      onChange={(event) => setYear(event.target.value)} />
                    {yearInvalid && (
                      <Field.Error match className="form-error">{t('invalidYear')}</Field.Error>
                    )}
                  </Field.Root>
                )}
                {category === 'relative' && Math.abs(familyGeneration(lineageDetails)) > 1 && (
                  <div className="form-field">
                    <label className="form-label" htmlFor="lineage-branch">{t('familyBranch')}</label>
                    <select className="form-input form-select" id="lineage-branch" value={selectedBranch?.id ?? ''}
                      onChange={(event) => setLineageViaId(event.target.value)}>
                      <option value="">{t('unassigned')}</option>
                      {branchOptions.map((candidate) => (
                        <option key={candidate.id} value={candidate.id}>
                          {candidate.displayName} — {candidate.kinshipType ? t(candidate.kinshipType) : candidate.kinshipLabel}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </form>
            </div>
            <footer className="dialog-footer">
              {person && (
                <Button ref={removeTrigger} className="dialog-delete-action" variant="ghost" onClick={() => setConfirmRemoval(true)}>
                  {t('delete')}
                </Button>
              )}
              <Dialog.Close render={<Button />}>{t('cancel')}</Dialog.Close>
              <Button variant="primary" form="relationship-form" type="submit"
                disabled={!name.trim() || yearInvalid || (category === 'relative' && (!kinship || parentTaken))}>
                {t('save')}
              </Button>
            </footer>
            {person && (
              <DeleteRelationshipDialog
                person={person}
                open={confirmRemoval}
                onClose={() => setConfirmRemoval(false)}
                onRemove={onRemove}
                finalFocus={() => removeTrigger.current}
              />
            )}
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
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
  const t = useTranslation();
  const cancel = useRef<HTMLButtonElement>(null);

  return (
    <AlertDialog.Root open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose(); }}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="dialog-backdrop" />
        <AlertDialog.Viewport className="dialog-viewport">
          <AlertDialog.Popup className="dialog-popup" initialFocus={cancel} finalFocus={finalFocus}>
            <header className="dialog-header">
              <AlertDialog.Title className="dialog-title">{t('deleteRelationship')}</AlertDialog.Title>
            </header>
            <div className="dialog-body">
              <AlertDialog.Description className="dialog-description">
                {t('deleteDescription', { name: person.displayName })}
              </AlertDialog.Description>
            </div>
            <footer className="dialog-footer">
              <AlertDialog.Close render={<Button ref={cancel} />}>{t('cancel')}</AlertDialog.Close>
              <Button variant="danger" onClick={() => onRemove(person.id)}>{t('delete')}</Button>
            </footer>
          </AlertDialog.Popup>
        </AlertDialog.Viewport>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
