import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { format, startOfDay } from 'date-fns';
import { ru, type Locale } from 'date-fns/locale';
import type { DateRange } from 'react-day-picker';
import type {
  DatePickerShowTime,
  DatePickerTimePickerType,
} from '../DatePicker/DatePicker';
import { useClickOutside } from '../../hooks/useClickOutside';
import { useFloatingPosition } from '../../hooks/useFloatingPosition';
import { Calendar } from '../Calendar';
import { TimePanel } from '../TimePanel';
import { TimeInput } from '../TimeInput';
import { CalendarIcon } from '../icons/CalendarIcon';
import { ClearIcon } from '../icons/ClearIcon';
import { Spinner } from '../icons/Spinner';
import {
  applyDateMask,
  applyRangeMask,
  formatRange,
  getRangeCursorPos,
  matchesTime,
  parseDate,
  resolveShowSeconds,
  toDateOnly,
  withRangeTime,
} from '../../utils/range-mask';
import { DEFAULT_DATE_FORMAT, resolveTimeFormat } from '../../utils/date-mask';
import { buildFormatSchema } from '../../utils/format-schema';
import { coerceRange } from '../../utils/coerce-date';
import {
  buildDisabledMatchers,
  isDayDisabled,
  type DisabledDates,
} from '../../utils/date-constraints';

export type { DateRange };
export type { DatePickerShowTime, DatePickerTimePickerType };

export type DateRangePickerSize = 's' | 'm' | 'l';
export type DateRangePickerCalendarLayout = 'vertical' | 'horizontal';

export interface DateRangePickerProps {
  value?: DateRange;
  defaultValue?: DateRange;
  onChange?: (range: DateRange | undefined) => void;
  label?: string;
  fromDate?: Date;
  toDate?: Date;
  disabledDates?: DisabledDates;
  disabled?: boolean;
  failed?: boolean;
  loading?: boolean;
  size?: DateRangePickerSize;
  calendarLayout?: DateRangePickerCalendarLayout;
  showTime?: DatePickerShowTime;
  /** Default calendar selections to local day boundaries when showTime is enabled. */
  fullDay?: boolean;
  timePickerType?: DatePickerTimePickerType;
  icon?: ReactNode | false;
  iconPosition?: 'start' | 'end';
  clearable?: boolean;
  clearIcon?: ReactNode;
  className?: string;
  locale?: Locale;
  dateFormat?: string;
  usePortal?: boolean;
}

export function DateRangePicker({
  value: valueProp,
  defaultValue: defaultValueProp,
  onChange,
  label,
  fromDate: fromConstraint,
  toDate: toConstraint,
  disabledDates,
  disabled = false,
  failed = false,
  loading = false,
  size = 'm',
  calendarLayout = 'horizontal',
  showTime,
  fullDay = false,
  timePickerType = 'input',
  icon,
  iconPosition = 'end',
  clearable = false,
  clearIcon,
  className,
  locale = ru,
  dateFormat: dateFormatProp = DEFAULT_DATE_FORMAT,
  usePortal = false,
}: DateRangePickerProps) {
  const timeFormat = resolveTimeFormat(showTime);
  const schema = useMemo(
    () => buildFormatSchema(dateFormatProp, timeFormat, locale),
    [dateFormatProp, timeFormat, locale],
  );
  const maxDigits = schema.digitCount;
  const totalDigits = maxDigits * 2;
  const resolvedIcon = loading ? (
    <Spinner />
  ) : icon === false ? null : (
    icon ?? <CalendarIcon />
  );

  const value = useMemo(() => coerceRange(valueProp), [valueProp]);
  const defaultValue = useMemo(
    () => coerceRange(defaultValueProp),
    [defaultValueProp],
  );

  const isControlled = valueProp !== undefined;
  const showSeconds = resolveShowSeconds(showTime);
  const useDayBoundaries = Boolean(showTime && fullDay);

  const fromDay = fromConstraint ? startOfDay(fromConstraint) : undefined;
  const toDay = toConstraint ? startOfDay(toConstraint) : undefined;
  const disabledDays = useMemo(
    () => buildDisabledMatchers(fromDay, toDay, disabledDates),
    [fromDay?.getTime(), toDay?.getTime(), disabledDates], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const [internalFrom, setInternalFrom] = useState<Date | undefined>(
    defaultValue?.from,
  );
  const [internalTo, setInternalTo] = useState<Date | undefined>(
    defaultValue?.to,
  );
  const [inputValue, setInputValue] = useState(() => {
    const initial = value ?? defaultValue;
    return formatRange(initial?.from, initial?.to, schema);
  });
  const [inputInvalid, setInputInvalid] = useState(false);
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);

  const [anchorDate, setAnchorDate] = useState<Date | undefined>(undefined);
  const [hoveredDate, setHoveredDate] = useState<Date | undefined>(undefined);

  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const popoverId = useRef(
    `daterly-popover-${Math.random().toString(36).slice(2, 9)}`,
  ).current;
  const floatingPos = useFloatingPosition(containerRef, usePortal && open);
  // Track last emitted range to ignore parent echoing it back
  const lastEmittedFromRef = useRef<Date | undefined>(
    isControlled ? value?.from : defaultValue?.from,
  );
  const lastEmittedToRef = useRef<Date | undefined>(
    isControlled ? value?.to : defaultValue?.to,
  );
  const wasControlledRef = useRef(isControlled);

  const confirmedFrom = isControlled ? value?.from : internalFrom;
  const confirmedTo = isControlled ? value?.to : internalTo;
  const filled = inputValue.length > 0;

  const [draftFromTime, setDraftFromTime] = useState<Date>();
  const [draftToTime, setDraftToTime] = useState<Date>();
  // Recompute automatic boundaries when moving to another day, including DST changes.
  const automaticTimeRef = useRef<DateRange>({ from: undefined, to: undefined });

  useEffect(() => {
    if (!open) return;
    const now = useDayBoundaries ? undefined : new Date();
    if (!confirmedFrom) setDraftFromTime(now);
    if (!confirmedTo) setDraftToTime(now);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, useDayBoundaries]);

  const [month, setMonth] = useState<Date>(() => {
    const init = confirmedFrom ?? confirmedTo;
    return init ?? new Date();
  });
  const monthAnchor = confirmedFrom ?? confirmedTo;
  useEffect(() => {
    if (monthAnchor) setMonth(monthAnchor);
  }, [monthAnchor?.getFullYear(), monthAnchor?.getMonth()]); // eslint-disable-line react-hooks/exhaustive-deps

  const fromTime = confirmedFrom ?? draftFromTime ?? withRangeTime(month, 'from');
  const toTime = confirmedTo ?? draftToTime ?? withRangeTime(month, 'to');

  const close = useCallback(() => {
    setOpen(false);
    setAnchorDate(undefined);
    setHoveredDate(undefined);
  }, []);
  useClickOutside(containerRef, close, usePortal ? [popoverRef] : []);

  // Sync inputValue when value changes externally (e.g. form reset)
  useEffect(() => {
    if (valueProp !== undefined) wasControlledRef.current = true;
    const newFrom = value?.from;
    const newTo = value?.to;
    const fromChanged = newFrom?.getTime() !== lastEmittedFromRef.current?.getTime();
    const toChanged = newTo?.getTime() !== lastEmittedToRef.current?.getTime();
    if (!fromChanged && !toChanged) return;
    if (!wasControlledRef.current && valueProp === undefined) return;

    if (fromChanged) {
      automaticTimeRef.current.from = undefined;
      if (useDayBoundaries) setDraftFromTime(undefined);
    }
    if (toChanged) {
      automaticTimeRef.current.to = undefined;
      if (useDayBoundaries) setDraftToTime(undefined);
    }
    setInputValue(formatRange(newFrom, newTo, schema));
    setInputInvalid(false);
    if (!isControlled) {
      setInternalFrom(newFrom);
      setInternalTo(newTo);
    }
    setAnchorDate(undefined);
    setHoveredDate(undefined);
    lastEmittedFromRef.current = newFrom;
    lastEmittedToRef.current = newTo;
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const calendarSelected: DateRange | undefined = anchorDate
    ? hoveredDate
      ? anchorDate <= hoveredDate
        ? { from: anchorDate, to: hoveredDate }
        : { from: hoveredDate, to: anchorDate }
      : { from: anchorDate, to: undefined }
    : { from: confirmedFrom, to: confirmedTo };

  function getManualTime(edge: 'from' | 'to', selected?: Date) {
    return selected?.getTime() === automaticTimeRef.current[edge]?.getTime()
      ? undefined
      : selected;
  }

  function handleDayClick(day: Date) {
    if (isDayDisabled(day, disabledDays)) return;
    if (!anchorDate) {
      const manualFrom = useDayBoundaries
        ? getManualTime('from', confirmedFrom) ?? draftFromTime
        : undefined;
      const from = showTime
        ? useDayBoundaries
          ? withRangeTime(day, 'from', manualFrom)
          : withRangeTime(day, 'from', fromTime, 0)
        : toDateOnly(day);
      if (useDayBoundaries) {
        setDraftFromTime(manualFrom);
        setDraftToTime(getManualTime('to', confirmedTo) ?? draftToTime);
        automaticTimeRef.current.from = manualFrom ? undefined : from;
      }
      setAnchorDate(useDayBoundaries ? day : from);
      if (!isControlled) {
        setInternalFrom(from);
        setInternalTo(undefined);
      }
      setInputValue(formatRange(from, undefined, schema));
      setInputInvalid(false);
      lastEmittedFromRef.current = from;
      lastEmittedToRef.current = undefined;
      onChange?.({ from, to: undefined });
    } else {
      let from: Date;
      let to: Date;
      if (useDayBoundaries) {
        const [fromDay, toDay] = day < anchorDate ? [day, anchorDate] : [anchorDate, day];
        const manualTo = getManualTime('to', confirmedTo) ?? draftToTime;
        from = withRangeTime(fromDay, 'from', draftFromTime);
        to = withRangeTime(toDay, 'to', manualTo);
        automaticTimeRef.current = {
          from: draftFromTime ? undefined : from,
          to: manualTo ? undefined : to,
        };
        setDraftFromTime(undefined);
        setDraftToTime(undefined);
      } else {
        const end = showTime
          ? withRangeTime(day, 'to', toTime, 0)
          : toDateOnly(day);
        [from, to] = day < anchorDate ? [end, anchorDate] : [anchorDate, end];
      }
      if (!isControlled) {
        setInternalFrom(from);
        setInternalTo(to);
      }
      setInputValue(formatRange(from, to, schema));
      setInputInvalid(false);
      lastEmittedFromRef.current = from;
      lastEmittedToRef.current = to;
      onChange?.({ from, to });
      if (!showTime) close();
      else setAnchorDate(undefined);
    }
  }

  function handleDayMouseEnter(day: Date) {
    if (anchorDate) setHoveredDate(day);
  }

  function handleFromTimeChange(h: number, m: number, s: number) {
    const base = fromTime;
    if (useDayBoundaries && matchesTime(base, h, m, s, showSeconds)) return;
    const newDate = new Date(
      base.getFullYear(),
      base.getMonth(),
      base.getDate(),
      h,
      m,
      s,
    );
    if (!confirmedFrom || (useDayBoundaries && anchorDate)) setDraftFromTime(newDate);
    if (confirmedFrom) {
      automaticTimeRef.current.from = undefined;
      if (!isControlled) setInternalFrom(newDate);
      setInputValue(formatRange(newDate, confirmedTo, schema));
      lastEmittedFromRef.current = newDate;
      onChange?.({ from: newDate, to: confirmedTo });
    }
  }

  function handleToTimeChange(h: number, m: number, s: number) {
    const base = toTime;
    if (useDayBoundaries && matchesTime(base, h, m, s, showSeconds)) return;
    const newDate = new Date(
      base.getFullYear(),
      base.getMonth(),
      base.getDate(),
      h,
      m,
      s,
    );
    if (confirmedTo) {
      automaticTimeRef.current.to = undefined;
      if (!isControlled) setInternalTo(newDate);
      setInputValue(formatRange(confirmedFrom, newDate, schema));
      lastEmittedToRef.current = newDate;
      onChange?.({ from: confirmedFrom, to: newDate });
    } else {
      setDraftToTime(newDate);
    }
  }

  function commitDigits(rawDigits: string) {
    const digits = rawDigits.slice(0, totalDigits);
    const masked = applyRangeMask(digits, schema);

    setInputValue(masked);
    setAnchorDate(undefined);
    setHoveredDate(undefined);

    const fromDigits = digits.slice(0, maxDigits);
    const toDigits = digits.slice(maxDigits);
    const fromComplete = fromDigits.length === maxDigits;
    const toComplete = toDigits.length === maxDigits;
    const rawFrom = fromComplete ? parseEndpoint(fromDigits, confirmedFrom) : undefined;
    const rawTo = toComplete ? parseEndpoint(toDigits, confirmedTo) : undefined;
    const parsedFrom =
      rawFrom && isDayDisabled(rawFrom, disabledDays) ? undefined : rawFrom;
    const parsedTo =
      rawTo && isDayDisabled(rawTo, disabledDays) ? undefined : rawTo;
    if (useDayBoundaries) {
      if (parsedFrom !== confirmedFrom) automaticTimeRef.current.from = undefined;
      if (parsedTo !== confirmedTo) automaticTimeRef.current.to = undefined;
      setDraftFromTime(undefined);
      setDraftToTime(undefined);
    }
    setInputInvalid((fromComplete && !parsedFrom) || (toComplete && !parsedTo));

    if (!isControlled) {
      setInternalFrom(parsedFrom);
      setInternalTo(parsedTo);
    }
    lastEmittedFromRef.current = parsedFrom;
    lastEmittedToRef.current = parsedTo;
    onChange?.({ from: parsedFrom, to: parsedTo });

    return masked;
  }

  function parseEndpoint(digits: string, confirmed?: Date) {
    const masked = applyDateMask(digits, schema);
    if (useDayBoundaries && confirmed && format(confirmed, schema.format) === masked) {
      return confirmed;
    }
    return parseDate(masked, schema);
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const cursorPos = input.selectionStart ?? 0;
    const raw = input.value;
    const digits = raw.replace(/\D/g, '').slice(0, totalDigits);
    const digitsBeforeCursor = raw
      .slice(0, cursorPos)
      .replace(/\D/g, '').length;

    const masked = commitDigits(digits);

    requestAnimationFrame(() =>
      inputRef.current?.setSelectionRange(
        getRangeCursorPos(masked, digitsBeforeCursor),
        getRangeCursorPos(masked, digitsBeforeCursor),
      ),
    );
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const pos = input.selectionStart ?? 0;
    const selectionEnd = input.selectionEnd ?? pos;
    const hasSelection = selectionEnd > pos;

    if (e.key.length === 1 && !/\d/.test(e.key) && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      return;
    }
    if (hasSelection) return;
    if (e.key !== 'Backspace' || pos === 0) return;

    const separatorChars = new Set<string>([' ', '—']);
    schema.separators.forEach((s) => {
      for (const ch of s.chars) separatorChars.add(ch);
    });
    if (!separatorChars.has(input.value[pos - 1])) return;

    e.preventDefault();
    const val = input.value;
    const sepRun = val.slice(0, pos).match(/[^\d]+$/)?.[0] ?? '';
    const runStart = pos - sepRun.length;
    if (runStart === 0) return;

    const nextDigits = (
      val.slice(0, runStart - 1) + val.slice(pos)
    ).replace(/\D/g, '');
    const masked = commitDigits(nextDigits);
    const digitsBeforeCursor = val
      .slice(0, runStart - 1)
      .replace(/\D/g, '').length;
    const newCursor = getRangeCursorPos(masked, digitsBeforeCursor);
    requestAnimationFrame(() => input.setSelectionRange(newCursor, newCursor));
  }

  function handlePaste(e: React.ClipboardEvent<HTMLInputElement>) {
    e.preventDefault();
    const text = e.clipboardData.getData('text');
    const digits = text.replace(/\D/g, '').slice(0, totalDigits);
    const masked = commitDigits(digits);

    requestAnimationFrame(() =>
      inputRef.current?.setSelectionRange(masked.length, masked.length),
    );
  }

  const placeholder =
    label && !focused && !filled
      ? undefined
      : `${schema.placeholder} — ${schema.placeholder}`;
  const interactive = !disabled && !loading;
  const showClear = clearable && filled && interactive;

  function handleClear() {
    setInputValue('');
    setInputInvalid(false);
    setAnchorDate(undefined);
    setHoveredDate(undefined);
    if (!isControlled) {
      setInternalFrom(undefined);
      setInternalTo(undefined);
    }
    lastEmittedFromRef.current = undefined;
    lastEmittedToRef.current = undefined;
    automaticTimeRef.current = { from: undefined, to: undefined };
    if (useDayBoundaries) {
      setDraftFromTime(undefined);
      setDraftToTime(undefined);
    }
    onChange?.(undefined);
    inputRef.current?.focus();
  }

  return (
    <div
      ref={containerRef}
      className={[
        'daterly',
        'daterly-range',
        `daterly--${size}`,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      data-focused={focused || open || undefined}
      data-filled={filled || undefined}
      data-failed={failed || inputInvalid || undefined}
      data-disabled={!interactive || undefined}
    >
      <div
        className="daterly__field"
        data-icon-start={
          resolvedIcon && iconPosition === 'start' ? true : undefined
        }
        data-icon-end={
          showClear || (resolvedIcon && iconPosition === 'end')
            ? true
            : undefined
        }
        onClick={() => interactive && inputRef.current?.focus()}
      >
        {resolvedIcon && iconPosition === 'start' && (
          <span className="daterly__icon daterly__icon--start">
            {resolvedIcon}
          </span>
        )}
        {label && <span className="daterly__label">{label}</span>}
        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          className="daterly__input"
          value={inputValue}
          placeholder={placeholder}
          disabled={!interactive}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onFocus={() => {
            setFocused(true);
            if (interactive) setOpen(true);
          }}
          onBlur={() => setFocused(false)}
          aria-label={label ?? 'Выберите период'}
          role="combobox"
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-controls={open ? popoverId : undefined}
          aria-invalid={failed || inputInvalid || undefined}
        />
        {showClear ? (
          <button
            type="button"
            className="daterly__icon daterly__icon--end daterly__clear"
            aria-label="Очистить"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleClear}
          >
            {clearIcon ?? <ClearIcon />}
          </button>
        ) : (
          resolvedIcon &&
          iconPosition === 'end' && (
            <span className="daterly__icon daterly__icon--end">
              {resolvedIcon}
            </span>
          )
        )}
      </div>
      {open && (() => {
        const popover = (
          <div
            ref={popoverRef}
            className={[
              'daterly__popover',
              `daterly__popover--${size}`,
              usePortal && 'daterly__popover--portal',
              calendarLayout === 'horizontal' &&
                'daterly__popover--horizontal',
              showTime && 'daterly__popover--with-time',
              showTime && `daterly__popover--time-${timePickerType}`,
            ]
              .filter(Boolean)
              .join(' ')}
            id={popoverId}
            role="dialog"
            aria-label="Выберите период"
            style={
              usePortal
                ? { top: floatingPos.top, left: floatingPos.left }
                : undefined
            }
          >
          {showTime ? (
            timePickerType === 'drum' ? (
              <>
                <div className="daterly__popover-body">
                  <div className="daterly__popover-calendar">
                    <Calendar
                      mode="range"
                      selected={calendarSelected}
                      month={month}
                      onMonthChange={setMonth}
                      onSelect={() => {}}
                      onDayClick={handleDayClick}
                      onDayMouseEnter={handleDayMouseEnter}
                      onDayMouseLeave={() => setHoveredDate(undefined)}
                      startMonth={fromDay}
                      endMonth={toDay}
                      disabled={disabledDays.length ? disabledDays : undefined}
                      numberOfMonths={2}
                      locale={locale}
                    />
                  </div>
                </div>
                <div className="daterly__time-row">
                  <div className="daterly__time-col">
                    <span className="daterly__time-label">Начало</span>
                    <TimePanel
                      value={fromTime}
                      showSeconds={showSeconds}
                      onChange={handleFromTimeChange}
                    />
                  </div>
                  <div className="daterly__time-separator" />
                  <div className="daterly__time-col">
                    <span className="daterly__time-label">Конец</span>
                    <TimePanel
                      value={toTime}
                      showSeconds={showSeconds}
                      onChange={handleToTimeChange}
                    />
                  </div>
                </div>
                <div className="daterly__popover-footer">
                  <button
                    className="daterly__ok-btn"
                    type="button"
                    onClick={close}
                  >
                    OK
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="daterly__popover-calendar">
                  <Calendar
                    mode="range"
                    selected={calendarSelected}
                    month={month}
                    onMonthChange={setMonth}
                    onSelect={() => {}}
                    onDayClick={handleDayClick}
                    onDayMouseEnter={handleDayMouseEnter}
                    onDayMouseLeave={() => setHoveredDate(undefined)}
                    startMonth={fromDay}
                    endMonth={toDay}
                    disabled={disabledDays.length ? disabledDays : undefined}
                    numberOfMonths={2}
                    locale={locale}
                  />
                </div>
                <div className="daterly__popover-footer daterly__popover-footer--time">
                  <label className="daterly__time-field">
                    <span className="daterly__time-field-label">Начало</span>
                    <TimeInput
                      value={fromTime}
                      showSeconds={showSeconds}
                      onChange={handleFromTimeChange}
                      ariaLabel="Время начала"
                    />
                  </label>
                  <label className="daterly__time-field">
                    <span className="daterly__time-field-label">Конец</span>
                    <TimeInput
                      value={toTime}
                      showSeconds={showSeconds}
                      onChange={handleToTimeChange}
                      ariaLabel="Время конца"
                    />
                  </label>
                  <button
                    className="daterly__ok-btn"
                    type="button"
                    onClick={close}
                  >
                    OK
                  </button>
                </div>
              </>
            )
          ) : (
            <Calendar
              mode="range"
              selected={calendarSelected}
              month={month}
              onMonthChange={setMonth}
              onSelect={() => {}}
              onDayClick={handleDayClick}
              onDayMouseEnter={handleDayMouseEnter}
              onDayMouseLeave={() => setHoveredDate(undefined)}
              startMonth={fromDay}
              endMonth={toDay}
              disabled={disabledDays.length ? disabledDays : undefined}
              numberOfMonths={2}
              locale={locale}
            />
          )}
          </div>
        );
        return usePortal
          ? createPortal(popover, document.body)
          : popover;
      })()}
    </div>
  );
}
