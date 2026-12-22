import { ConfirmDialog } from '@strapi/strapi/admin';
import { Dialog, IconButton } from '@strapi/design-system';
import { Trash } from '@strapi/icons';

export const ConfirmDelete = ({ label, message, onConfirm }: { label: string; message: string; onConfirm: () => unknown }) => (
  <Dialog.Root>
    <Dialog.Trigger>
      <IconButton label={label} variant="ghost">
        <Trash />
      </IconButton>
    </Dialog.Trigger>
    <ConfirmDialog variant="danger-light" icon={<Trash />} onConfirm={async () => void (await onConfirm())}>{message}</ConfirmDialog>
  </Dialog.Root>
);
