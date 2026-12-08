import { describe, it, expect, vi } from 'vitest'
import { useState } from 'react'
import { render, screen, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DateRangePicker, type DateRange } from './DateRangePicker'

function Controlled({
  initial,
  onChangeSpy,
  showTime,
}: {
  initial: DateRange | undefined
  onChangeSpy?: (r: DateRange | undefined) => void
  showTime?: { format: 'HH:mm' | 'HH:mm:ss' }
}) {
  const [v, setV] = useState<DateRange | undefined>(initial)
  return (
    <DateRangePicker
      value={v}
      showTime={showTime}
      onChange={(r) => {
        setV(r)
        onChangeSpy?.(r)
      }}
    />
  )
}

describe('DateRangePicker', () => {
  it('renders without crashing', () => {
    render(<DateRangePicker />)
    expect(screen.getByRole('combobox')).toBeInTheDocument()
  })

  it('renders label', () => {
    render(<DateRangePicker label="Период" />)
    expect(screen.getByText('Период')).toBeInTheDocument()
  })

  it('applies range mask while typing', async () => {
    const user = userEvent.setup()
    render(<DateRangePicker />)
    const input = screen.getByRole('combobox')
    await user.type(input, '0101202431122024')
    expect(input).toHaveValue('01.01.2024 — 31.12.2024')
  })

  it('shows partial from-date while typing', async () => {
    const user = userEvent.setup()
    render(<DateRangePicker />)
    await user.type(screen.getByRole('combobox'), '01012024')
    expect(screen.getByRole('combobox')).toHaveValue('01.01.2024')
  })

  it('ignores non-digit input', async () => {
    const user = userEvent.setup()
    render(<DateRangePicker />)
    await user.type(screen.getByRole('combobox'), 'abc')
    expect(screen.getByRole('combobox')).toHaveValue('')
  })

  it('calls onChange with from and to on valid complete range input', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<DateRangePicker onChange={onChange} />)
    await user.type(screen.getByRole('combobox'), '0101202431122024')
    const lastCall = onChange.mock.calls.at(-1)?.[0]
    expect(lastCall?.from).toBeInstanceOf(Date)
    expect(lastCall?.to).toBeInstanceOf(Date)
    expect(lastCall?.from?.getDate()).toBe(1)
    expect(lastCall?.from?.getMonth()).toBe(0)
    expect(lastCall?.to?.getDate()).toBe(31)
    expect(lastCall?.to?.getMonth()).toBe(11)
  })

  it('opens calendar popover on focus', async () => {
    const user = userEvent.setup()
    render(<DateRangePicker />)
    await user.click(screen.getByRole('combobox'))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('closes calendar on outside click', async () => {
    const user = userEvent.setup()
    render(
      <div>
        <DateRangePicker />
        <button>outside</button>
      </div>,
    )
    await user.click(screen.getByRole('combobox'))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'outside' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('is disabled when disabled prop is true', () => {
    render(<DateRangePicker disabled />)
    expect(screen.getByRole('combobox')).toBeDisabled()
  })

  it('sets data-failed attribute when failed prop is true', () => {
    const { container } = render(<DateRangePicker failed />)
    expect(container.querySelector('[data-failed]')).toBeInTheDocument()
  })

  it('reflects controlled value in the input', () => {
    render(
      <DateRangePicker
        value={{
          from: new Date(2024, 0, 1, 12, 0, 0),
          to: new Date(2024, 11, 31, 12, 0, 0),
        }}
      />,
    )
    expect(screen.getByRole('combobox')).toHaveValue('01.01.2024 — 31.12.2024')
  })

  it('updates input when controlled value changes', () => {
    const { rerender } = render(
      <DateRangePicker value={{ from: new Date(2024, 0, 1, 12, 0, 0), to: new Date(2024, 5, 30, 12, 0, 0) }} />,
    )
    expect(screen.getByRole('combobox')).toHaveValue('01.01.2024 — 30.06.2024')
    rerender(
      <DateRangePicker value={{ from: new Date(2024, 2, 1, 12, 0, 0), to: new Date(2024, 8, 30, 12, 0, 0) }} />,
    )
    expect(screen.getByRole('combobox')).toHaveValue('01.03.2024 — 30.09.2024')
  })

  it('clears input when controlled value becomes undefined', () => {
    const { rerender } = render(
      <DateRangePicker value={{ from: new Date(2024, 0, 1, 12, 0, 0), to: new Date(2024, 11, 31, 12, 0, 0) }} />,
    )
    rerender(<DateRangePicker value={undefined} onChange={vi.fn()} />)
    expect(screen.getByRole('combobox')).toHaveValue('')
  })

  it('renders defaultValue', () => {
    render(
      <DateRangePicker
        defaultValue={{
          from: new Date(2024, 0, 1, 12, 0, 0),
          to: new Date(2024, 11, 31, 12, 0, 0),
        }}
      />,
    )
    expect(screen.getByRole('combobox')).toHaveValue('01.01.2024 — 31.12.2024')
  })

  it('shows spinner icon when loading', () => {
    const { container } = render(<DateRangePicker loading />)
    expect(container.querySelector('.daterly__icon')).toBeInTheDocument()
  })

  it('sets data-filled attribute when value is present', () => {
    const { container } = render(
      <DateRangePicker value={{ from: new Date(2024, 0, 1, 12, 0, 0), to: undefined }} />,
    )
    expect(container.querySelector('[data-filled]')).toBeInTheDocument()
  })

  it('renders icon at the start when iconPosition="start"', () => {
    const { container } = render(<DateRangePicker iconPosition="start" />)
    expect(container.querySelector('.daterly__icon--start')).toBeInTheDocument()
  })

  it('hides icon when icon is false', () => {
    const { container } = render(<DateRangePicker icon={false} />)
    expect(container.querySelector('.daterly__icon')).not.toBeInTheDocument()
  })

  it('pastes a full range string and parses both dates', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<DateRangePicker onChange={onChange} />)
    const input = screen.getByRole('combobox')
    act(() => input.focus())
    await user.paste('01/01/2024 — 31/12/2024')
    expect(input).toHaveValue('01.01.2024 — 31.12.2024')
    const last = onChange.mock.calls.at(-1)?.[0]
    expect(last?.from?.getDate()).toBe(1)
    expect(last?.to?.getDate()).toBe(31)
  })

  it('Backspace inside the range separator collapses it', async () => {
    const user = userEvent.setup()
    render(
      <DateRangePicker
        defaultValue={{
          from: new Date(2024, 0, 1, 12, 0, 0),
          to: new Date(2024, 11, 31, 12, 0, 0),
        }}
      />,
    )
    const input = screen.getByRole('combobox') as HTMLInputElement
    expect(input.value).toBe('01.01.2024 — 31.12.2024')
    act(() => input.focus())
    input.setSelectionRange(13, 13) // inside the " — " separator
    await user.keyboard('{Backspace}')
    expect(input.value.length).toBeLessThan('01.01.2024 — 31.12.2024'.length)
  })

  it('selects a range from the calendar with two clicks', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <DateRangePicker
        defaultValue={{
          from: new Date(2024, 2, 1, 12, 0, 0),
          to: undefined,
        }}
        onChange={onChange}
      />,
    )
    await user.click(screen.getByRole('combobox'))
    const dialog = screen.getByRole('dialog')
    const days = Array.from(dialog.querySelectorAll('button.rdp-day_button')) as HTMLButtonElement[]
    const day5 = days.find((b) => b.textContent?.trim() === '5')!
    const day10 = days.find((b) => b.textContent?.trim() === '10')!
    await user.click(day5)
    await user.click(day10)
    const last = onChange.mock.calls.at(-1)?.[0]
    expect(last?.from).toBeInstanceOf(Date)
    expect(last?.to).toBeInstanceOf(Date)
    expect(last.from.getDate()).toBe(5)
    expect(last.to.getDate()).toBe(10)
  })

  describe('showTime', () => {
    it('uses the entire local day by default when the same date is selected twice', async () => {
      const user = userEvent.setup()
      const onChange = vi.fn()
      render(
        <DateRangePicker
          fromDate={new Date(2026, 11, 1)}
          toDate={new Date(2026, 11, 31)}
          showTime={{ format: 'HH:mm:ss' }}
          onChange={onChange}
        />,
      )
      await user.click(screen.getByRole('combobox'))
      const day = screen.getByRole('button', { name: /\b2 декабря 2026/ })
      await user.click(day)
      expect(onChange).toHaveBeenLastCalledWith({
        from: new Date(2026, 11, 2),
        to: undefined,
      })
      await user.click(day)
      expect(onChange).toHaveBeenLastCalledWith({
        from: new Date(2026, 11, 2),
        to: new Date(2026, 11, 2, 23, 59, 59, 999),
      })
    })

    it('uses local day boundaries when saved times would reverse a calendar range', async () => {
      const user = userEvent.setup()
      const onChangeSpy = vi.fn()
      render(
        <Controlled
          initial={{ from: new Date(2026, 11, 1, 20), to: new Date(2026, 11, 2, 8) }}
          showTime={{ format: 'HH:mm:ss' }}
          onChangeSpy={onChangeSpy}
        />,
      )

      await user.click(screen.getByRole('combobox'))
      const day = screen.getByRole('button', { name: /\b1 декабря 2026/ })
      await user.click(day)
      act(() => day.focus())
      await user.keyboard('{Enter}')

      expect(onChangeSpy).toHaveBeenLastCalledWith({
        from: new Date(2026, 11, 1),
        to: new Date(2026, 11, 1, 23, 59, 59, 999),
      })
    })

    it('defaults to the current time when fullDay is false', async () => {
      vi.setSystemTime(new Date(2026, 11, 5, 10, 30, 50))
      try {
        const user = userEvent.setup()
        const onChange = vi.fn()
        render(<DateRangePicker showTime fullDay={false} onChange={onChange} />)

        await user.click(screen.getByRole('combobox'))
        const day = screen.getByRole('button', { name: /\b2 декабря 2026/ })
        await user.click(day)
        await user.click(day)

        expect(onChange).toHaveBeenLastCalledWith({
          from: new Date(2026, 11, 2, 10, 30, 50),
          to: new Date(2026, 11, 2, 10, 30, 50),
        })
      } finally {
        vi.useRealTimers()
      }
    })

    it('keeps a typed start time and defaults the unedited end when selecting backwards', async () => {
      const user = userEvent.setup()
      const onChangeSpy = vi.fn()
      render(
        <Controlled
          initial={{ from: new Date(2026, 11, 1), to: undefined }}
          showTime={{ format: 'HH:mm' }}
          onChangeSpy={onChangeSpy}
        />,
      )
      await user.click(screen.getByRole('combobox'))
      await user.click(screen.getByRole('button', { name: /\b5 декабря 2026/ }))
      await user.type(screen.getByLabelText('Время начала'), '1234')
      await user.click(screen.getByRole('button', { name: /\b2 декабря 2026/ }))
      expect(onChangeSpy).toHaveBeenLastCalledWith({
        from: new Date(2026, 11, 2, 12, 34),
        to: new Date(2026, 11, 5, 23, 59, 59, 999),
      })
      await user.click(screen.getByLabelText('Время конца'))
      await user.click(screen.getByRole('button', { name: 'OK' }))
      expect(onChangeSpy).toHaveBeenLastCalledWith({
        from: new Date(2026, 11, 2, 12, 34),
        to: new Date(2026, 11, 5, 23, 59, 59, 999),
      })
    })

    it('keeps a custom end entered before any dates are selected', async () => {
      const user = userEvent.setup()
      const onChange = vi.fn()
      render(
        <DateRangePicker
          defaultValue={{ from: new Date(2026, 11, 1) }}
          showTime
          onChange={onChange}
        />,
      )
      await user.click(screen.getByRole('combobox'))
      await user.type(screen.getByLabelText('Время конца'), '164503')
      const day = screen.getByRole('button', { name: /\b2 декабря 2026/ })
      await user.click(day)
      await user.click(day)
      expect(onChange).toHaveBeenLastCalledWith({
        from: new Date(2026, 11, 2),
        to: new Date(2026, 11, 2, 16, 45, 3),
      })
    })

    it('renders TimePanel for both ends when showTime is set', async () => {
      const user = userEvent.setup()
      render(
        <DateRangePicker
          defaultValue={{
            from: new Date(2024, 2, 1, 10, 0, 0),
            to: new Date(2024, 2, 10, 18, 0, 0),
          }}
          showTime={{ format: 'HH:mm' }}
        />,
      )
      await user.click(screen.getByRole('combobox'))
      expect(screen.getByText('Начало')).toBeInTheDocument()
      expect(screen.getByText('Конец')).toBeInTheDocument()
    })

    it('updates the from-time when a slot is clicked (drum)', async () => {
      const user = userEvent.setup()
      const onChange = vi.fn()
      const { container } = render(
        <DateRangePicker
          defaultValue={{
            from: new Date(2024, 2, 1, 10, 0, 0),
            to: new Date(2024, 2, 10, 18, 0, 0),
          }}
          showTime={{ format: 'HH:mm' }}
          timePickerType="drum"
          onChange={onChange}
        />,
      )
      await user.click(screen.getByRole('combobox'))
      const fromPanel = container.querySelectorAll('.time-panel')[0]
      const hour15 = Array.from(fromPanel.querySelectorAll('.time-panel__item')).find(
        (el) => el.textContent === '15',
      ) as HTMLButtonElement
      await user.click(hour15)
      const last = onChange.mock.calls.at(-1)?.[0]
      expect(last?.from?.getHours()).toBe(15)
    })

    it('updates the from-time when typed into the time input', async () => {
      const user = userEvent.setup()
      const onChange = vi.fn()
      render(
        <DateRangePicker
          defaultValue={{
            from: new Date(2024, 2, 1, 10, 0, 0),
            to: new Date(2024, 2, 10, 18, 0, 0),
          }}
          showTime={{ format: 'HH:mm' }}
          onChange={onChange}
        />,
      )
      await user.click(screen.getByRole('combobox'))
      const fromInput = screen.getByLabelText('Время начала') as HTMLInputElement
      await user.tripleClick(fromInput)
      await user.keyboard('1530')
      const last = onChange.mock.calls.at(-1)?.[0]
      expect(last?.from?.getHours()).toBe(15)
      expect(last?.from?.getMinutes()).toBe(30)
    })

    it('does not reset to original when erasing the to-date in controlled mode', async () => {
      const user = userEvent.setup()
      render(
        <Controlled
          initial={{
            from: new Date(2026, 4, 14),
            to: new Date(2026, 4, 15),
          }}
        />,
      )
      const input = screen.getByRole('combobox') as HTMLInputElement
      expect(input.value).toBe('14.05.2026 — 15.05.2026')
      act(() => input.focus())
      input.setSelectionRange(input.value.length, input.value.length)
      for (let i = 0; i < 8; i++) await user.keyboard('{Backspace}')
      expect(input.value).toBe('14.05.2026')
      await user.keyboard('{Backspace}')
      expect(input.value).toBe('14.05.202')
      await user.keyboard('{Backspace}')
      expect(input.value).toBe('14.05.20')
    })

    it('does not reset when erasing the to-date with showTime in controlled mode', async () => {
      const user = userEvent.setup()
      render(
        <Controlled
          initial={{
            from: new Date(2026, 4, 14, 0, 0),
            to: new Date(2026, 4, 15, 23, 59),
          }}
          showTime={{ format: 'HH:mm' }}
        />,
      )
      const input = screen.getByLabelText('Выберите период') as HTMLInputElement
      expect(input.value).toBe('14.05.2026 00:00 — 15.05.2026 23:59')
      act(() => input.focus())
      input.setSelectionRange(input.value.length, input.value.length)
      // Erase all `to` digits (12 datetime digits)
      for (let i = 0; i < 12; i++) await user.keyboard('{Backspace}')
      expect(input.value).toBe('14.05.2026 00:00')
      // Continue erasing into `from` time
      await user.keyboard('{Backspace}')
      expect(input.value).toBe('14.05.2026 00:0')
    })

    it('updates the to-time when typed into the time input', async () => {
      const user = userEvent.setup()
      const onChange = vi.fn()
      render(
        <DateRangePicker
          defaultValue={{
            from: new Date(2024, 2, 1, 10, 0, 0),
            to: new Date(2024, 2, 10, 18, 0, 0),
          }}
          showTime={{ format: 'HH:mm' }}
          onChange={onChange}
        />,
      )
      await user.click(screen.getByRole('combobox'))
      const toInput = screen.getByLabelText('Время конца') as HTMLInputElement
      await user.tripleClick(toInput)
      await user.keyboard('1645')
      const last = onChange.mock.calls.at(-1)?.[0]
      expect(last?.to?.getHours()).toBe(16)
      expect(last?.to?.getMinutes()).toBe(45)
    })

    it('closes the popover on OK', async () => {
      const user = userEvent.setup()
      render(
        <DateRangePicker
          defaultValue={{
            from: new Date(2024, 2, 1, 10, 0, 0),
            to: new Date(2024, 2, 10, 18, 0, 0),
          }}
          showTime={{ format: 'HH:mm' }}
        />,
      )
      await user.click(screen.getByRole('combobox'))
      await user.click(screen.getByRole('button', { name: 'OK' }))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  describe('clearable', () => {
    it('hides the clear button while the input is empty', () => {
      render(<DateRangePicker clearable />)
      expect(screen.queryByRole('button', { name: 'Очистить' })).not.toBeInTheDocument()
    })

    it('shows the clear button once a value is typed', async () => {
      const user = userEvent.setup()
      render(<DateRangePicker clearable />)
      await user.type(screen.getByRole('combobox'), '0103202410032024')
      expect(screen.getByRole('button', { name: 'Очистить' })).toBeInTheDocument()
    })

    it('is absent without the prop', async () => {
      const user = userEvent.setup()
      render(<DateRangePicker />)
      await user.type(screen.getByRole('combobox'), '0103202410032024')
      expect(screen.queryByRole('button', { name: 'Очистить' })).not.toBeInTheDocument()
    })

    it('clears both dates and emits undefined', async () => {
      const user = userEvent.setup()
      const onChange = vi.fn()
      render(
        <DateRangePicker
          clearable
          defaultValue={{ from: new Date(2024, 2, 1), to: new Date(2024, 2, 10) }}
          onChange={onChange}
        />,
      )
      await user.click(screen.getByRole('button', { name: 'Очистить' }))
      expect(screen.getByRole('combobox')).toHaveValue('')
      expect(onChange).toHaveBeenLastCalledWith(undefined)
    })

    it('stays hidden when disabled', () => {
      render(
        <DateRangePicker
          clearable
          disabled
          defaultValue={{ from: new Date(2024, 2, 1), to: new Date(2024, 2, 10) }}
        />,
      )
      expect(screen.queryByRole('button', { name: 'Очистить' })).not.toBeInTheDocument()
    })

    it('renders a custom clearIcon', () => {
      render(
        <DateRangePicker
          clearable
          clearIcon={<span data-testid="custom-clear">x</span>}
          defaultValue={{ from: new Date(2024, 2, 1), to: new Date(2024, 2, 10) }}
        />,
      )
      const button = screen.getByRole('button', { name: 'Очистить' })
      expect(button).toContainElement(screen.getByTestId('custom-clear'))
    })
  })

  describe('date constraints', () => {
    function dayButton(label: RegExp) {
      const dialog = screen.getByRole('dialog')
      const days = Array.from(
        dialog.querySelectorAll('button.rdp-day_button'),
      ) as HTMLButtonElement[]
      return days.find((b) => label.test(b.getAttribute('aria-label') ?? ''))!
    }

    it('disables days after toDate in the plain calendar', async () => {
      const user = userEvent.setup()
      render(
        <DateRangePicker
          defaultValue={{ from: new Date(2024, 2, 1), to: undefined }}
          toDate={new Date(2024, 2, 15)}
        />,
      )
      await user.click(screen.getByRole('combobox'))
      expect(dayButton(/10 марта 2024/)).not.toBeDisabled()
      expect(dayButton(/20 марта 2024/)).toBeDisabled()
    })

    it('disables days before fromDate in the plain calendar', async () => {
      const user = userEvent.setup()
      render(
        <DateRangePicker
          defaultValue={{ from: new Date(2024, 2, 20), to: undefined }}
          fromDate={new Date(2024, 2, 15)}
        />,
      )
      await user.click(screen.getByRole('combobox'))
      expect(dayButton(/10 марта 2024/)).toBeDisabled()
      expect(dayButton(/20 марта 2024/)).not.toBeDisabled()
    })

    it('disables days matched by disabledDates', async () => {
      const user = userEvent.setup()
      render(
        <DateRangePicker
          defaultValue={{ from: new Date(2024, 2, 1), to: undefined }}
          disabledDates={[new Date(2024, 2, 10)]}
        />,
      )
      await user.click(screen.getByRole('combobox'))
      expect(dayButton(/10 марта 2024/)).toBeDisabled()
      expect(dayButton(/11 марта 2024/)).not.toBeDisabled()
    })

    it('rejects a typed from-date outside fromDate', async () => {
      const user = userEvent.setup()
      const onChange = vi.fn()
      render(
        <DateRangePicker fromDate={new Date(2024, 6, 17)} onChange={onChange} />,
      )
      await user.type(screen.getByRole('combobox'), '01072024')
      expect(onChange).toHaveBeenLastCalledWith({ from: undefined, to: undefined })
      expect(screen.getByRole('combobox')).toHaveAttribute('aria-invalid', 'true')
    })

    it('rejects a typed to-date outside toDate', async () => {
      const user = userEvent.setup()
      const onChange = vi.fn()
      render(
        <DateRangePicker toDate={new Date(2024, 8, 17)} onChange={onChange} />,
      )
      await user.type(screen.getByRole('combobox'), '1707202430092024')
      const last = onChange.mock.calls.at(-1)?.[0]
      expect(last.from).toBeInstanceOf(Date)
      expect(last.to).toBeUndefined()
      expect(screen.getByRole('combobox')).toHaveAttribute('aria-invalid', 'true')
    })

    it('accepts a typed range fully inside the constraints', async () => {
      const user = userEvent.setup()
      const onChange = vi.fn()
      render(
        <DateRangePicker
          fromDate={new Date(2024, 6, 17)}
          toDate={new Date(2024, 8, 17)}
          onChange={onChange}
        />,
      )
      await user.type(screen.getByRole('combobox'), '2007202410082024')
      const last = onChange.mock.calls.at(-1)?.[0]
      expect(last.from.getDate()).toBe(20)
      expect(last.to.getDate()).toBe(10)
      expect(screen.getByRole('combobox')).not.toHaveAttribute('aria-invalid')
    })

    it('accepts a typed range spanning a disabled day', async () => {
      const user = userEvent.setup()
      const onChange = vi.fn()
      render(
        <DateRangePicker
          disabledDates={[new Date(2024, 6, 25)]}
          onChange={onChange}
        />,
      )
      await user.type(screen.getByRole('combobox'), '2007202431072024')
      const last = onChange.mock.calls.at(-1)?.[0]
      expect(last.from.getDate()).toBe(20)
      expect(last.to.getDate()).toBe(31)
      expect(screen.getByRole('combobox')).not.toHaveAttribute('aria-invalid')
    })
  })
})
