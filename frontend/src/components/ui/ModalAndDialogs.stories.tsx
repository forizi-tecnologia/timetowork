import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Button } from './Button';
import { ConfirmDialog } from './ConfirmDialog';
import { Modal } from './Modal';
import { TimeInput } from './TimeInput';

const meta: Meta<typeof Modal> = {
  title: 'UI/Modal & ConfirmDialog',
  component: Modal,
  tags: ['autodocs'],
};

export default meta;

type Story = StoryObj<typeof Modal>;

function FormModalDemo() {
  const [open, setOpen] = useState(false);
  const [time, setTime] = useState('08:30');

  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>
        Open time entry modal
      </Button>

      <Modal
        open={open}
        title="Edit Start time"
        onClose={() => setOpen(false)}
        onSave={() => setOpen(false)}
        maxWidthClass="max-w-xs"
      >
        <TimeInput
          label="Start time"
          required
          hideLabel
          centered
          timeFormat="24h"
          value={time}
          onChange={setTime}
        />
      </Modal>
    </>
  );
}

function ConfirmDialogDemo() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="danger" onClick={() => setOpen(true)}>
        Open cascade confirm dialog
      </Button>

      <ConfirmDialog
        open={open}
        title="Clear Return time"
        message="Clearing Return will also delete End. Do you want to continue?"
        confirmLabel="Clear timers"
        onConfirm={() => setOpen(false)}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}

export const FormModal: Story = {
  render: () => <FormModalDemo />,
};

export const ConfirmDialogInteractive: Story = {
  render: () => <ConfirmDialogDemo />,
};
