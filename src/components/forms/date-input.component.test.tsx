import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DateInput } from './date-input';

function Harness({ initial = '', onValue }: { initial?: string; onValue: (v: string) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <label htmlFor="d">Date</label>
      <DateInput
        id="d"
        value={value}
        onChange={(v) => {
          setValue(v);
          onValue(v);
        }}
      />
      <button type="button" onClick={() => setValue('2026-01-31')}>
        set
      </button>
    </>
  );
}

describe('DateInput (CL-01)', () => {
  it('takes DD/MM/YYYY, inserts the slashes, and emits ISO for a real date', async () => {
    const onValue = vi.fn();
    const user = userEvent.setup();
    render(<Harness onValue={onValue} />);
    const input = screen.getByLabelText('Date');
    expect(input).toHaveAttribute('placeholder', 'DD/MM/YYYY');
    await user.type(input, '07122026');
    expect(input).toHaveValue('07/12/2026');
    expect(onValue).toHaveBeenLastCalledWith('2026-12-07');
  });

  it('accepts typed slashes without doubling them', async () => {
    const onValue = vi.fn();
    const user = userEvent.setup();
    render(<Harness onValue={onValue} />);
    await user.type(screen.getByLabelText('Date'), '7/2/2026');
    expect(screen.getByLabelText('Date')).toHaveValue('7/2/2026');
    expect(onValue).toHaveBeenLastCalledWith('2026-02-07');
  });

  it('passes an impossible or partial date through as text so validation rejects it', async () => {
    const onValue = vi.fn();
    const user = userEvent.setup();
    render(<Harness onValue={onValue} />);
    await user.type(screen.getByLabelText('Date'), '31022026');
    expect(onValue).toHaveBeenLastCalledWith('31/02/2026');
    await user.clear(screen.getByLabelText('Date'));
    expect(onValue).toHaveBeenLastCalledWith('');
  });

  it('shows a value set from outside (e.g. from the national ID) as DD/MM/YYYY', async () => {
    const user = userEvent.setup();
    render(<Harness initial="1995-04-12" onValue={vi.fn()} />);
    expect(screen.getByLabelText('Date')).toHaveValue('12/04/1995');
    await user.click(screen.getByRole('button', { name: 'set' }));
    expect(screen.getByLabelText('Date')).toHaveValue('31/01/2026');
  });
});
