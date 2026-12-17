import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Select } from '../components/common/Select';

const OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'disabled', label: 'Disabled Option', disabled: true },
];

describe('Select Component', () => {
  it('renders selected option label and opens custom listbox menu on click', () => {
    render(<Select value="assigned" options={OPTIONS} onChange={() => {}} />);

    const trigger = screen.getByRole('combobox');
    expect(trigger).toHaveTextContent('Assigned');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    fireEvent.click(trigger);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(screen.getAllByRole('option')).toHaveLength(4);
  });

  it('displays placeholder when no option matches value', () => {
    render(
      <Select
        value=""
        placeholder="-- Choose an agent --"
        options={[
          { value: 'a1', label: 'Arun' },
          { value: 'a2', label: 'Bala' },
        ]}
        onChange={() => {}}
      />
    );

    expect(screen.getByRole('combobox')).toHaveTextContent('-- Choose an agent --');
  });

  it('calls onChange with selected value and closes menu', () => {
    const handleChange = vi.fn();
    render(<Select value="all" options={OPTIONS} onChange={handleChange} />);

    fireEvent.click(screen.getByRole('combobox'));
    fireEvent.click(screen.getByRole('option', { name: 'Delivered' }));

    expect(handleChange).toHaveBeenCalledTimes(1);
    expect(handleChange.mock.calls[0][0].target.value).toBe('delivered');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('does not select disabled options', () => {
    const handleChange = vi.fn();
    render(<Select value="all" options={OPTIONS} onChange={handleChange} />);

    fireEvent.click(screen.getByRole('combobox'));
    const disabledOpt = screen.getByRole('option', { name: 'Disabled Option' });
    expect(disabledOpt).toBeDisabled();

    fireEvent.click(disabledOpt);
    expect(handleChange).not.toHaveBeenCalled();
  });

  it('supports keyboard navigation and Escape to close', () => {
    const handleChange = vi.fn();
    render(<Select value="all" options={OPTIONS} onChange={handleChange} />);

    const trigger = screen.getByRole('combobox');
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    fireEvent.keyDown(trigger, { key: 'Enter' });

    expect(handleChange).toHaveBeenCalledTimes(1);
    expect(handleChange.mock.calls[0][0].target.value).toBe('assigned');

    // Re-open and close with Escape
    fireEvent.click(trigger);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('supports uncontrolled mode and <option> children fallback', () => {
    render(
      <Select defaultValue="b">
        <option value="a">Alpha</option>
        <option value="b">Beta</option>
      </Select>
    );

    const trigger = screen.getByRole('combobox');
    expect(trigger).toHaveTextContent('Beta');

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('option', { name: 'Alpha' }));
    expect(trigger).toHaveTextContent('Alpha');
  });

  it('closes on outside click and respects disabled state', () => {
    render(
      <div>
        <button type="button">Outside</button>
        <Select value="all" options={OPTIONS} onChange={() => {}} />
        <Select disabled value="all" options={OPTIONS} aria-label="Disabled select" />
      </div>
    );

    const [activeTrigger, disabledTrigger] = screen.getAllByRole('combobox');
    expect(disabledTrigger).toBeDisabled();
    fireEvent.click(disabledTrigger);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    fireEvent.click(activeTrigger);
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    fireEvent.mouseDown(screen.getByText('Outside'));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});
