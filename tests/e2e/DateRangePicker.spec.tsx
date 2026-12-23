import { test, expect } from '@playwright/experimental-ct-react'
import { DateRangePicker } from '../../src/components/DateRangePicker'
import { ControlledDateRangePicker } from './fixtures/ControlledDateRangePicker'
import { RangeSelectionWrapper } from './fixtures/RangeSelectionWrapper'

test.describe('DateRangePicker', () => {
  test('renders input', async ({ mount }) => {
    const component = await mount(<DateRangePicker label="Период" />)
    await expect(component.getByRole('combobox')).toBeVisible()
    await expect(component.getByText('Период')).toBeVisible()
  })

  test('masks input as user types a full range', async ({ mount }) => {
    const component = await mount(<DateRangePicker />)
    const input = component.getByRole('combobox')
    await input.click()
    await input.pressSequentially('0101202431122024')
    await expect(input).toHaveValue('01.01.2024 — 31.12.2024')
  })

  test('shows separator after 8 digits', async ({ mount }) => {
    const component = await mount(<DateRangePicker />)
    const input = component.getByRole('combobox')
    await input.click()
    await input.pressSequentially('01012024')
    await expect(input).toHaveValue('01.01.2024')
    await input.pressSequentially('31')
    await expect(input).toHaveValue('01.01.2024 — 31')
  })

  test('ignores non-digit input', async ({ mount }) => {
    const component = await mount(<DateRangePicker />)
    const input = component.getByRole('combobox')
    await input.click()
    await input.pressSequentially('abc!@#')
    await expect(input).toHaveValue('')
  })

  test('opens calendar on focus', async ({ mount }) => {
    const component = await mount(<DateRangePicker />)
    await component.getByRole('combobox').click()
    await expect(component.getByRole('dialog')).toBeVisible()
  })

  for (const usePortal of [false, true]) {
    test.describe(`keyboard dismissal (usePortal=${usePortal})`, () => {
      test.use({ viewport: { width: 390, height: 844 } })

      test('Escape preserves a typed range and returns focus from the calendar', async ({ mount, page }) => {
        await mount(
          <div>
            <DateRangePicker usePortal={usePortal} />
            <input aria-label="Время" />
          </div>,
        )
        const input = page.getByRole('combobox')
        const dialog = page.getByRole('dialog')
        await input.click()
        await input.pressSequentially('2212202601122026')
        await input.press('Enter')
        await expect(dialog).toBeVisible()
        await input.press('Escape')
        await expect(dialog).toBeHidden()
        await expect(input).toHaveValue('22.12.2026 — 01.12.2026')
        await expect(input).toBeFocused()

        await input.click()
        await expect(dialog).toBeVisible()
        await input.press('Escape')
        await input.press('ArrowDown')
        await expect(dialog.locator('[role=gridcell] button:focus')).toHaveCount(1)
        await expect(dialog).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(input).toBeFocused()
        await expect(input).toHaveAttribute('aria-expanded', 'false')
      })

      test('Tab closes only after focus leaves the picker', async ({ mount, page }) => {
        await mount(
          <div>
            <DateRangePicker usePortal={usePortal} />
            <input aria-label="Время" />
          </div>,
        )
        const input = page.getByRole('combobox')
        const next = page.getByLabel('Время', { exact: true })
        const dialog = page.getByRole('dialog')
        await input.click()
        await input.pressSequentially('2212202601122026')
        await input.press('Enter')
        await expect(dialog).toBeVisible()
        for (let i = 0; i < 10; i++) {
          await page.keyboard.press('Tab')
          if (await next.evaluate(el => el === document.activeElement)) break
          await expect(dialog).toBeVisible()
        }
        await expect(next).toBeFocused()
        await expect(dialog).toBeHidden()
        await expect(input).toHaveValue('22.12.2026 — 01.12.2026')
      })
    })
  }

  test('closes calendar on outside click', async ({ mount, page }) => {
    const component = await mount(
      <div>
        <DateRangePicker />
        <div id="outside" style={{ marginTop: 400, height: 50 }}>outside</div>
      </div>,
    )
    await component.getByRole('combobox').click()
    await expect(component.getByRole('dialog')).toBeVisible()
    await page.mouse.click(10, 500)
    await expect(component.getByRole('dialog')).not.toBeVisible()
  })

  test('selects range via two calendar clicks', async ({ mount }) => {
    const component = await mount(<RangeSelectionWrapper />)
    await component.getByRole('combobox').click()
    const dialog = component.getByRole('dialog')
    await expect(dialog).toBeVisible()

    const dayButtons = dialog.getByRole('button').filter({ hasText: /^\d+$/ })
    await dayButtons.nth(0).click()
    await dayButtons.nth(4).click()

    await expect(component.getByTestId('result')).not.toHaveText('none')
  })

  test('selects a whole day with Enter by default when showTime is enabled', async ({ mount }) => {
    const component = await mount(
      <DateRangePicker
        fromDate={new Date(2026, 11, 1)}
        toDate={new Date(2026, 11, 31)}
        showTime
      />,
    )
    const input = component.getByRole('combobox')
    await input.click()
    const day = component.getByRole('button', { name: /\b2 декабря 2026/ })
    await day.press('Enter')
    await day.press('Enter')
    await expect(input).toHaveValue('02.12.2026 00:00:00 — 02.12.2026 23:59:59')
  })

  test('is disabled — input is not interactive', async ({ mount }) => {
    const component = await mount(<DateRangePicker disabled />)
    await expect(component.getByRole('combobox')).toBeDisabled()
  })

  test('reflects controlled value on first render', async ({ mount }) => {
    const component = await mount(
      <DateRangePicker
        value={{
          from: new Date(2024, 0, 1, 12, 0, 0),
          to: new Date(2024, 11, 31, 12, 0, 0),
        }}
      />,
    )
    await expect(component.getByRole('combobox')).toHaveValue('01.01.2024 — 31.12.2024')
  })

  test('updates input when controlled value changes', async ({ mount }) => {
    const component = await mount(<ControlledDateRangePicker />)
    await expect(component.getByRole('combobox')).toHaveValue('01.01.2024 — 30.06.2024')
    await component.getByRole('button', { name: 'Change' }).click()
    await expect(component.getByRole('combobox')).toHaveValue('01.03.2024 — 30.09.2024')
  })

  test('paste fills the range input', async ({ mount }) => {
    const component = await mount(<DateRangePicker />)
    const input = component.getByRole('combobox')
    await input.click()
    await input.focus()
    await input.evaluate((el: HTMLInputElement) => {
      const dt = new DataTransfer()
      dt.setData('text', '01.01.2024 — 31.12.2024')
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }))
    })
    await expect(input).toHaveValue('01.01.2024 — 31.12.2024')
  })

  test('shows data-failed attribute when failed prop is set', async ({ mount, page }) => {
    await mount(<DateRangePicker failed />)
    await expect(page.locator('[data-failed]')).toBeVisible()
  })

  test('does not let a day past toDate be clicked', async ({ mount }) => {
    const component = await mount(
      <DateRangePicker
        defaultValue={{ from: new Date(2026, 8, 10), to: undefined }}
        toDate={new Date(2026, 8, 17)}
      />,
    )
    await component.getByRole('combobox').click()
    const blocked = component
      .getByRole('dialog')
      .getByRole('button', { name: /30 сентября 2026/ })
    await expect(blocked).toBeDisabled()
    await blocked.click({ force: true })
    await expect(component.getByRole('combobox')).toHaveValue('10.09.2026')
  })

  test('flags a typed date past toDate as invalid', async ({ mount }) => {
    const component = await mount(<DateRangePicker toDate={new Date(2026, 8, 17)} />)
    const input = component.getByRole('combobox')
    await input.click()
    await input.pressSequentially('0107202630092026')
    await expect(input).toHaveAttribute('aria-invalid', 'true')
  })
})
