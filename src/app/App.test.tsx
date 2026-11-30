import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { App } from './App.tsx';

const slow = { timeout: 10_000 };

async function boot() {
  const user = userEvent.setup();
  render(<App />);
  const box = await screen.findByRole('combobox', { name: /describe how you feel/i }, slow);
  return { user, box };
}

async function ask(user: ReturnType<typeof userEvent.setup>, box: HTMLElement, text: string) {
  await user.clear(box);
  await user.type(box, `${text}{Enter}`);
}

const resultOrbs = async () => within(await screen.findByRole('list', { name: 'Foods, best match first' }, slow)).getAllByRole('button');

describe('NutriVerse app', () => {
  it('boots into dictionary mode when no on-device AI is available', async () => {
    await boot();
    expect(await screen.findByRole('button', { name: 'AI lab: Dictionary mode · offline-ready' }, slow)).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Explore foods' })).toBeInTheDocument();
  });

  it('answers a nutrient question with ranked food orbs and a shareable URL', async () => {
    const { user, box } = await boot();
    await ask(user, box, 'foods rich in iron');
    const orbs = await resultOrbs();
    expect(orbs[0]).toHaveAccessibleName(/^Spinach, match 1/);
    expect(new URL(window.location.href).searchParams.get('q')).toBe('foods rich in iron');
  });

  it('opens a food drawer from an orb and closes it with Escape', async () => {
    const { user, box } = await boot();
    await ask(user, box, 'foods rich in iron');
    await user.click((await resultOrbs())[0]!);
    const drawer = await screen.findByRole('dialog', { name: 'Spinach' });
    expect(within(drawer).getAllByText(/iron/i).length).toBeGreaterThan(0);
    fireEvent.error(within(drawer).getByRole('img', { name: 'Spinach' }));
    expect(within(drawer).getByRole('img', { name: 'Spinach photo unavailable' })).toBeInTheDocument();
    expect(within(drawer).getByText('Photo unavailable')).toBeVisible();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('runs a goal from a quick chip and respects the vegetarian filter', async () => {
    const { user } = await boot();
    await user.click(within(screen.getByRole('group', { name: 'Popular goals' })).getByRole('button', { name: 'Recovery' }));
    const before = (await resultOrbs()).map((b) => b.getAttribute('aria-label') ?? '');
    const nonVeg = /^(Eggs?|Chicken|Rohu|Mackerel|Mutton|Prawns|Hilsa|Indian Mackerel|Sardines?|Pomfret|Surmai|Crab|Clams)\b/;
    expect(before.some((n) => nonVeg.test(n))).toBe(true);
    await user.click(screen.getByRole('radio', { name: /Vegetarian/ }));
    await waitFor(async () => {
      const names = (await resultOrbs()).map((b) => b.getAttribute('aria-label') ?? '');
      expect(names.length).toBeGreaterThan(0);
      expect(names.some((n) => nonVeg.test(n))).toBe(false);
    });
  });

  it('plans a general weekly checklist from the Planner when the user has no specific issue', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    const { user } = await boot();
    await user.click(screen.getByRole('button', { name: 'Planner' }));
    const dialog = await screen.findByRole('dialog', { name: 'Food checklist planner' });
    expect(within(dialog).getByText('Optional · up to 3, or no specific issue')).toBeInTheDocument();
    await user.click(within(dialog).getByText('Health issues & wellness goals'));
    await user.type(within(dialog).getByRole('searchbox', { name: 'Search health issues and wellness goals' }), 'no issues{Enter}');

    expect(within(dialog).getByRole('heading', { name: 'Balanced everyday food checklist' })).toBeInTheDocument();
    const ticks = within(dialog).getAllByRole('checkbox', { name: /, Monday \d+ \w+ \d{4}$/ });
    expect(ticks.length).toBeGreaterThanOrEqual(8);
    const planned = [...dialog.querySelectorAll<HTMLInputElement>('.plan-table input')].filter((c) => c.closest('.planned-slot'));
    expect(planned).toHaveLength(21);
    expect(planned[0]).toHaveAccessibleDescription('Suggested occasion');
    expect(dialog.querySelector('.plan-table td:not(.planned-slot) input')).not.toHaveAttribute('aria-describedby');
    await user.click(ticks[0]!);
    expect(dialog.querySelector('.plan-progress strong')).toHaveTextContent(/^1$/);

    await user.click(within(dialog).getByRole('button', { name: 'Print checklist' }));
    expect(print).toHaveBeenCalledTimes(1);
    const sheet = document.body.querySelector('.print-sheet--week');
    expect(sheet?.querySelectorAll('tbody tr').length).toBe(ticks.length);
    expect(sheet?.querySelectorAll('.print-box.is-on').length).toBe(1);
    expect(sheet?.textContent).not.toMatch(/\bORS\b/);

    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: 'Planner' }));
    const reopened = await screen.findByRole('dialog', { name: 'Food checklist planner' });
    expect(within(reopened).getAllByRole('checkbox', { name: /, Monday \d+ \w+ \d{4}$/ })[0]).toBeChecked();
    print.mockRestore();
  });

  it('dates a monthly checklist and starts each new month without ticks', async () => {
    const { user } = await boot();
    await user.click(screen.getByRole('button', { name: 'Planner' }));
    const dialog = await screen.findByRole('dialog', { name: 'Food checklist planner' });
    await user.click(within(dialog).getByRole('radio', { name: 'Monthly' }));

    const now = new Date();
    const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const monthName = now.toLocaleString('en-GB', { month: 'long' });
    const calendar = within(dialog).getByRole('region', { name: `${monthName} ${now.getFullYear()} calendar` });
    expect(within(calendar).getAllByRole('listitem')).toHaveLength(days);
    const first = within(calendar).getAllByRole('checkbox')[0]!;
    const dateLabel = first.getAttribute('aria-label')!;
    await user.click(first);
    await user.click(within(dialog).getByRole('button', { name: 'Coverage by food' }));
    const coverage = within(dialog).getByRole('region', { name: 'Monthly coverage' });
    expect(within(coverage).getByRole('checkbox', { name: dateLabel })).toBeChecked();
    const curdTarget = within(coverage).getByRole('combobox', { name: 'Curd target' });
    await user.selectOptions(curdTarget, '10');
    expect(within(coverage).getAllByRole('checkbox', { name: /^Curd,/ })).toHaveLength(10);
    const groceries = within(dialog).getByRole('region', { name: 'Shopping list' });
    expect(groceries).toHaveTextContent('10 × 1 katori (150 g) ≈ 1,500 g as served');
    expect(document.querySelector('.print-sheet .frequency-list input')).toBeNull();
    expect(document.querySelector('.print-sheet .shopping-list')).toHaveTextContent('1,500 g as served');
    await user.click(within(dialog).getByRole('button', { name: 'Day-by-day calendar' }));
    expect(within(dialog).getAllByRole('checkbox', { name: /^Curd,/ })).toHaveLength(10);
    expect(within(dialog).getByRole('checkbox', { name: dateLabel })).toBeChecked();

    await user.click(within(dialog).getByRole('button', { name: 'Next month' }));
    const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const nextCalendar = within(dialog).getByRole('region', { name: `${next.toLocaleString('en-GB', { month: 'long' })} ${next.getFullYear()} calendar` });
    expect(within(nextCalendar).getAllByRole('listitem')).toHaveLength(new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate());
    expect(within(nextCalendar).getAllByRole('checkbox').some((c) => (c as HTMLInputElement).checked)).toBe(false);

    await user.click(within(dialog).getByRole('button', { name: 'Back to this month' }));
    expect(within(dialog).getAllByRole('checkbox', { checked: true }).length).toBeGreaterThanOrEqual(1);
  });

  it('explores exact Planner goals and nutrients in the universe', async () => {
    const { user } = await boot();
    await user.click(screen.getByRole('button', { name: 'Planner' }));
    const dialog = await screen.findByRole('dialog', { name: 'Food checklist planner' });
    await user.click(within(dialog).getByText('Health issues & wellness goals'));
    await user.click(within(dialog).getByRole('checkbox', { name: /Better sleep/ }));
    await user.click(within(dialog).getByText("Nutrients I'm looking for"));
    await user.click(within(dialog).getByRole('checkbox', { name: /^Iron/ }));
    expect(within(dialog).getByRole('heading', { name: 'Food checklist for Better sleep' })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Explore in universe' }));

    expect(await screen.findByRole('heading', { name: /Foods that may support better sleep/ }, slow)).toBeInTheDocument();
    const understood = screen.getByLabelText('How your words were understood');
    expect(within(understood).getByText('Better sleep')).toBeInTheDocument();
    expect(within(understood).getByText('Iron')).toBeInTheDocument();
  });

  it('warns when the Planner cannot save or clear on this device but keeps the checklist usable', async () => {
    const { user } = await boot();
    await user.click(screen.getByRole('button', { name: 'Planner' }));
    const dialog = await screen.findByRole('dialog', { name: 'Food checklist planner' });
    const blocked = () => {
      throw new DOMException('Storage is full', 'QuotaExceededError');
    };
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    const removeItem = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked);

    const tick = within(dialog).getAllByRole('checkbox', { name: /, Monday \d+ \w+ \d{4}$/ })[0]!;
    await user.click(tick);
    expect(tick).toBeChecked();
    expect(within(dialog).getByRole('alert')).toHaveTextContent(/Couldn.t save planner changes/);

    await user.click(within(dialog).getByRole('button', { name: 'Clear saved planner data' }));
    await user.click(within(dialog).getByRole('button', { name: 'Yes, clear' }));
    expect(within(dialog).getByText(/Couldn.t clear saved planner data/)).toBeInTheDocument();
    expect(within(dialog).queryByText('Saved planner data cleared.')).not.toBeInTheDocument();
    expect(tick).toBeChecked();

    setItem.mockRestore();
    removeItem.mockRestore();
    await user.click(within(dialog).getByRole('radio', { name: 'Vegetarian' }));
    expect(within(dialog).queryByText(/Couldn.t save planner changes/)).not.toBeInTheDocument();
  });

  it('opens a balanced checklist when a search says there is no specific issue', async () => {
    const { user, box } = await boot();
    await ask(user, box, 'general');
    const dialog = await screen.findByRole('dialog', { name: 'Food checklist planner' }, slow);
    expect(within(dialog).getByRole('heading', { name: 'Balanced everyday food checklist' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Remove No specific issue' })).toBeInTheDocument();
  });

  it('shows emergency help instead of foods for red-flag symptoms', async () => {
    const { user, box } = await boot();
    await ask(user, box, 'chest pain and sweating');
    const alert = await screen.findByRole('alert', {}, slow);
    expect(within(alert).getByRole('heading', { name: 'Chest pain needs urgent attention' })).toBeInTheDocument();
    expect(within(alert).getByRole('link', { name: /Call 112/ })).toHaveAttribute('href', 'tel:112');
    expect(within(alert).getByRole('link', { name: /Call 108/ })).toHaveAttribute('href', 'tel:108');
    expect(screen.queryByRole('list', { name: 'Foods, best match first' })).not.toBeInTheDocument();
  });

  it('explains when it cannot understand and offers ways forward', async () => {
    const { user, box } = await boot();
    await ask(user, box, 'asdfgh qwerty');
    expect(await screen.findByRole('heading', { name: /couldn’t place/ }, slow)).toBeInTheDocument();
    expect(screen.queryByText(/switch off at bedtime/)).not.toBeInTheDocument();
  });

  it('shows prescription status and source cautions instead of implying every medicine is OTC', async () => {
    const { user } = await boot();
    await user.click(screen.getByRole('button', { name: 'Medicine guide' }));
    const guide = await screen.findByRole('dialog', { name: 'Everyday medicine guide' });
    await user.type(within(guide).getByRole('searchbox', { name: 'Search medicines' }), 'New Coldact');
    const card = within(guide).getByRole('button', { name: /New Coldact.*Prescription required/ });
    await user.click(card);
    expect(within(guide).getByText(/Use only with a valid prescription; availability at a counter/)).toBeInTheDocument();
    expect(within(guide).getByText(/This specific formulation does not contain paracetamol/)).toBeInTheDocument();
    expect(within(guide).getByRole('link', { name: /New Coldact Capsule/ })).toHaveAttribute('href', 'https://www.1mg.com/drugs/new-coldact-capsule-549249');
  });
});
