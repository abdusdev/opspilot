// @vitest-environment jsdom
import '@/test/dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SAMPLE_INCIDENTS } from '@/lib/sample/incidents';
import { FixSection } from './fix-section';

const incident = (id: number) => SAMPLE_INCIDENTS.find((one) => one.incident_id === id)!;

function show(id = 12, status = 202, body: object = { incident_id: id }) {
  const fetched = vi.fn<(path: string, init: RequestInit) => Promise<Response>>(async () =>
    Response.json(body, { status }),
  );
  vi.stubGlobal('fetch', fetched);
  const onDecided = vi.fn();
  render(<FixSection incident={incident(id)} state="now" onDecided={onDecided} />);
  return { fetched, onDecided };
}

const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

describe('approving a fix', () => {
  it('is offered only while the incident awaits approval', () => {
    for (const { incident_id, status } of SAMPLE_INCIDENTS) {
      const { unmount } = render(<FixSection incident={incident(incident_id)} state="done" onDecided={vi.fn()} />);
      expect(screen.queryByRole('button', { name: 'Approve' }) !== null).toBe(status === 'awaiting_approval');
      unmount();
    }
  });

  it('names the action and target first, and sends nothing if cancelled', async () => {
    const { fetched } = show();
    await press('Approve');
    const dialog = screen.getByRole('dialog', { name: 'Restart redis?' });
    expect(dialog.textContent).toContain('restart_container');
    expect(dialog.textContent).toContain('redis');
    await press('Cancel');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(fetched).not.toHaveBeenCalled();
  });

  it('is sent once, even when confirmed twice at once', async () => {
    const { fetched, onDecided } = show();
    await press('Approve');
    const form = within(screen.getByRole('dialog')).getByRole('button', { name: 'Approve fix' }).closest('form')!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    await screen.findByText('Approved. Applying the fix.');
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(fetched.mock.calls[0][0]).toBe('/api/incidents/12/approve');
    expect(fetched.mock.calls[0][1].method).toBe('POST');
    expect(onDecided).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
  });

  it('shows why it failed, and refreshes if someone else decided first', async () => {
    const { onDecided } = show(12, 409, { message: 'This incident is not waiting for approval.' });
    await press('Approve');
    await press('Approve fix');
    expect((await screen.findByRole('alert')).textContent).toContain('not waiting for approval');
    expect(onDecided).toHaveBeenCalled();
  });
});

describe('rejecting a fix', () => {
  it('requires a reason', async () => {
    const { fetched } = show();
    await press('Reject');
    await press('Reject fix');
    await userEvent.type(screen.getByLabelText('Why are you rejecting it?'), '   ');
    await press('Reject fix');
    expect((await screen.findByRole('alert')).textContent).toBe('Say why you are rejecting this fix.');
    expect(fetched).not.toHaveBeenCalled();
  });

  it('sends the reason and says nothing will run', async () => {
    const { fetched, onDecided } = show();
    await press('Reject');
    await userEvent.type(screen.getByLabelText('Why are you rejecting it?'), ' We are mid-demo ');
    await press('Reject fix');
    await screen.findByText('Rejected. Nothing will be run.');
    expect(fetched.mock.calls[0][0]).toBe('/api/incidents/12/reject');
    expect(fetched.mock.calls[0][1].body).toBe('{"reason":"We are mid-demo"}');
    expect(onDecided).toHaveBeenCalled();
  });

  it('shows the rejection and its reason afterwards', () => {
    show(8);
    expect(screen.getByText(/^Rejected by teammate@example\.com on /)).toBeTruthy();
    expect(screen.getByText('We are testing v2 on purpose; leave it running.')).toBeTruthy();
  });
});
