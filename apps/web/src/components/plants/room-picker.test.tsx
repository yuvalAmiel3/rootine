import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { bedroom, kitchen, livingRoom, makeRoom } from '@/test/fixtures';
import { RoomPicker } from './room-picker';

function Harness({ rooms = [livingRoom, bedroom, kitchen], initial = '' }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <button type="button">Before</button>
      <RoomPicker
        rooms={rooms}
        value={value}
        onChange={setValue}
        after={<button type="button">+ New room</button>}
      />
      <button type="button">After</button>
      <output aria-label="chosen">{value}</output>
    </>
  );
}

const group = () => screen.getByRole('radiogroup', { name: 'Room' });
const chosen = () => screen.getByLabelText('chosen').textContent;

describe('RoomPicker', () => {
  it('is a single-choice radio group named "Room": "No room" first and checked, then one per room', () => {
    render(<Harness />);

    const radios = within(group()).getAllByRole('radio');
    expect(radios.map((r) => r.closest('label')!.textContent)).toEqual([
      'No room',
      'Living room',
      'Bedroom',
      'Kitchen',
    ]);
    expect(radios.filter((r) => (r as HTMLInputElement).checked)).toHaveLength(1);
    expect(screen.getByRole('radio', { name: 'No room' })).toBeChecked();
    // All share one name, so the browser treats them as one group.
    expect(new Set(radios.map((r) => r.getAttribute('name'))).size).toBe(1);
  });

  it('choosing a chip chooses that room only', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('radio', { name: 'Bedroom' }));
    expect(screen.getByRole('radio', { name: 'Bedroom' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'No room' })).not.toBeChecked();
    expect(chosen()).toBe(bedroom.id);

    await user.click(screen.getByRole('radio', { name: 'No room' }));
    expect(chosen()).toBe('');
  });

  it('the arrow keys move the choice through the group, and wrap around', async () => {
    const user = userEvent.setup();
    render(<Harness initial={livingRoom.id} />);

    screen.getByRole('radio', { name: 'Living room' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Bedroom' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Bedroom' })).toHaveFocus();

    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('radio', { name: 'Kitchen' })).toBeChecked();

    await user.keyboard('{ArrowRight}'); // past the last: back to the first
    expect(screen.getByRole('radio', { name: 'No room' })).toBeChecked();

    await user.keyboard('{ArrowLeft}'); // before the first: to the last
    expect(screen.getByRole('radio', { name: 'Kitchen' })).toBeChecked();
    await user.keyboard('{ArrowUp}');
    expect(screen.getByRole('radio', { name: 'Bedroom' })).toBeChecked();
  });

  it('is one stop on the Tab key: Tab goes into the chosen chip, then past the whole group', async () => {
    const user = userEvent.setup();
    render(<Harness initial={bedroom.id} />);

    screen.getByRole('button', { name: 'Before' }).focus();
    await user.tab();
    expect(screen.getByRole('radio', { name: 'Bedroom' })).toHaveFocus();

    await user.tab();
    // Not the next chip: the "+ New room" button that follows the group.
    expect(screen.getByRole('button', { name: '+ New room' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
  });

  it('keeps "+ New room" out of the group, because it is a button and not a choice', () => {
    render(<Harness />);

    expect(within(group()).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+ New room' })).toBeVisible();
  });

  it('keeps right-to-left room names in their own <bdi>', () => {
    render(<Harness rooms={[makeRoom({ id: '33333333-3333-4333-8333-333333333333', name: 'סלון' })]} />);

    expect(screen.getByText('סלון').tagName).toBe('BDI');
    expect(screen.getByRole('radio', { name: 'סלון' })).toBeInTheDocument();
  });
});
