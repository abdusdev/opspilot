// @vitest-environment jsdom
import '@/test/dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SAMPLE_INCIDENTS } from '@/lib/sample/incidents';
import { IncidentList } from './incident-list';

const navigation = vi.hoisted(() => ({ query: '', push: vi.fn(), replace: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: navigation.push, replace: navigation.replace }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(navigation.query),
}));

const answer = (body: unknown, status = 200) =>
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(body, { status })));

const rows = async () => within(await screen.findByRole('table')).getAllByRole('row').slice(1);

describe('the incident list', () => {
  beforeEach(() => {
    navigation.query = '';
    navigation.push.mockReset();
    navigation.replace.mockReset();
  });

  it('shows ID, service, status, severity and time, newest first', async () => {
    answer([...SAMPLE_INCIDENTS].reverse());
    render(<IncidentList />);
    const shown = await rows();
    expect(shown).toHaveLength(SAMPLE_INCIDENTS.length);
    expect(shown[0].textContent).toContain('Incident 14');
    const redis = shown.find((row) => row.textContent?.includes('Incident 12'))!;
    for (const text of ['payments', 'Awaiting approval', 'High', '2026']) expect(redis.textContent).toContain(text);
  });

  it('opens an incident from its link or anywhere in its row', async () => {
    answer(SAMPLE_INCIDENTS);
    render(<IncidentList />);
    const [first] = await rows();
    expect(within(first).getByRole('link').getAttribute('href')).toBe('/incidents/14');
    await userEvent.click(within(first).getByText('orders'));
    expect(navigation.push).toHaveBeenCalledWith('/incidents/14');
  });

  it('narrows to the filters in the address, and changes them', async () => {
    navigation.query = 'service=payments';
    answer(SAMPLE_INCIDENTS);
    render(<IncidentList />);
    expect(await rows()).toHaveLength(3);
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'rejected');
    expect(navigation.replace).toHaveBeenCalledWith('/?status=rejected&service=payments', { scroll: false });
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(navigation.replace).toHaveBeenLastCalledWith('/', { scroll: false });
  });

  it('explains an empty result', async () => {
    navigation.query = 'status=rejected&service=orders';
    answer(SAMPLE_INCIDENTS);
    render(<IncidentList />);
    await screen.findByText('No incidents have status “Rejected” and service “orders”.');
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('says so when there are no incidents at all', async () => {
    answer([]);
    render(<IncidentList />);
    await screen.findByText('No incidents yet.');
  });

  it('shows why loading failed and tries again', async () => {
    answer({ message: 'The OpsPilot API is not reachable. Try again shortly.' }, 502);
    render(<IncidentList />);
    expect((await screen.findByRole('alert')).textContent).toContain('not reachable');
    answer(SAMPLE_INCIDENTS);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await rows()).toHaveLength(SAMPLE_INCIDENTS.length);
  });
});
