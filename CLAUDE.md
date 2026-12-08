# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run build          # compile with tsup → dist/
npm run dev            # watch mode
npm run test           # vitest
npm run test:coverage  # vitest --coverage
npm run test:e2e       # playwright component tests
npm run size           # bundle size check (size-limit)
npm -w docs run dev    # docs site (Next.js)
npm run release        # verify CI, publish to npm, push tag and create GitHub Release
```

## Architecture

This is a React component library (`daterly`) built on top of **react-day-picker v9** (headless) and **date-fns v4**, targeting the Russian market (locale `ru`, date format `dd.MM.yyyy`).

### Package exports

| Export | Entry | Description |
|--------|-------|-------------|
| `.` | `src/index.ts` | `Calendar`, `DatePicker`, `DateRangePicker` |
| `./rhf` | `src/rhf.ts` | react-hook-form wrappers (optional peer dep) |
| `./styles` | `src/styles/variables.css` | CSS variables + react-day-picker base styles |

Build outputs both ESM and CJS via tsup with `.d.ts` declarations.

### Component layer

- **`Calendar`** — thin wrapper around `DayPicker`, adds `daterly-calendar` class and bridges `--daterly-*` tokens to `--rdp-*` variables.
- **`DatePicker`** — input with a masked text field (`dd.MM.yyyy`) + popover Calendar. Supports controlled (`value`/`onChange`) and uncontrolled (`defaultValue`) modes. Detects controlled mode by checking `value !== undefined`.
- **`DateRangePicker`** — same pattern, but the mask covers two dates (`dd.MM.yyyy — dd.MM.yyyy`, up to 16 digits). Calendar range selection uses a two-phase click: first click sets the anchor, second click confirms and closes.

### Input masking

Both picker components implement their own digit-only mask without a third-party library:
- `applyMask` / `applyRangeMask` — rebuild the masked string from raw digits on every keystroke.
- Cursor position is restored with `requestAnimationFrame` after React re-renders the input.
- Backspace at a separator position skips over it.
- Paste strips non-digits before masking.
- Date validity uses a round-trip check: `format(parse(masked)) === masked` to catch day-overflow (e.g. `32.01.2024`).

### Styling

All visual tokens are CSS custom properties prefixed `--daterly-*`. Component state (focus, filled, failed, disabled) is expressed via HTML `data-*` attributes (`data-focused`, `data-filled`, `data-failed`, `data-disabled`) on the root element — no JS class toggling.

### Versioning

Releases use [Changesets](https://github.com/changesets/changesets).

English is the primary documentation language. Public Markdown files have separate `.ru.md` translations; site content uses English `*.mdx` and Russian `*.ru.mdx`. Keep both translations synchronized. Write changesets in English and update `CHANGELOG.ru.md` for the same version before publishing.

Use one version tag for both languages. GitHub Release titles are English. Release descriptions list user-facing changes in `English` first and `Русский` second. Include migration steps when users need to act. Leave routine CI status to GitHub Checks. Publish a tag and GitHub Release only after CI passes on that commit. Do not move an existing release tag for documentation updates.

**ВАЖНО: не запускать `npm run changeset` интерактивно.** Пользователь однажды случайно выбрал `minor` вместо `patch` и версия ушла в 0.4.0 вместо 0.3.1.

#### Правильный процесс релиза

Когда пользователь говорит "готовим релиз" или "сделай changeset":

1. Сверить изменения с последней опубликованной версией через `git log <last-tag>..HEAD --oneline`. Проверить исходный пользовательский сценарий и определить, должно ли поведение работать по умолчанию или включаться пропом. Объединить связанные изменения, пока версия ещё не опубликована.
2. Определить тип бампа:
   - `patch` — bug fix, стили, внутренний рефакторинг
   - `minor` — новый проп/фича, обратно совместимое изменение API
   - `major` — breaking change
3. Создать файл `.changeset/<slug>.md` вручную (не через CLI):

```markdown
---
"daterly": patch
---

Описание изменений для CHANGELOG.
```

4. Для подготовки версии запустить `npm run cs:version`. Changesets удалит файл и обновит `package.json` и `CHANGELOG.md`. Синхронизировать версию в `package-lock.json` и добавить перевод в `CHANGELOG.ru.md`.
5. После успешного CI на релизном коммите в `main` мейнтейнер запускает `npm run release` из этого коммита с чистым рабочим деревом. Команда публикует пакет в npm, отправляет тег в `origin` и создаёт GitHub Release из обоих changelog. Нужен доступ к публикации в npm и запись в GitHub через Git credential helper, `GH_TOKEN` или `GITHUB_TOKEN`.
