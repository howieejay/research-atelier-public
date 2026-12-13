# Research Atelier Component System 2.0

## Status

The shared component layer is the visual and interaction source of truth. Pages compose these components; they do not redefine control heights, focus rings, menu surfaces, or form error behavior locally.

## Design Tokens

Tokens live in `src/styles.css` and are exposed through `tailwind.config.ts`.

Controls:

- Small: `32px` (`h-control-sm`)
- Default: `36px` (`h-control`)
- Large: `40px` (`h-control-lg`)

Radii:

- Small controls: `6px`
- Inputs and buttons: `8px` (`rounded-control`)
- Menus and popovers: `10px` (`rounded-menu`)
- Cards and dialogs: `14px`

Motion:

- Fast feedback: `120ms`
- Standard transition: `160ms`
- Easing: `cubic-bezier(0.2, 0, 0, 1)`
- All non-essential motion is disabled by `prefers-reduced-motion`.

Semantic colors:

- Canvas, sidebar, surface, hover surface, selected surface
- Ink, secondary text, muted text, border, focus ring
- Primary, success, warning, danger, and info

Components must use Tailwind semantic roles backed by CSS variables. Raw hex colors are limited to token definitions and user-selected project colors.

## Form Components

### AppInput

File: `src/components/ui/input.tsx`

- Supports `leadingIcon`, `trailingIcon`, `clearable`, `onClear`, `invalid`, and native input props.
- Uses the shared `36px` height, focus ring, disabled state, and error border.
- Clear buttons have an accessible label from the translation layer.

### AppTextarea

- Matches AppInput styling.
- Supports `showCount` with a max length.
- Remains vertically resizable and preserves long-form layout.

### AppSearchInput

- Composes AppInput with a search icon and clear action.
- Used by project search, task search, and the command palette.

### AppSelect

File: `src/components/ui/select.tsx`

- Built on Radix Select.
- Controlled through `value` and `onValueChange`.
- Supports keyboard navigation, selected indicators, disabled options, long lists, collision-aware poppers, and dark mode.
- Native select elements are not used as the visible control.

### AppCombobox

File: `src/components/ui/combobox.tsx`

- Popover plus searchable listbox.
- Supports Arrow Up/Down, Enter, Escape, no-result state, and long option lists.
- Used for task-to-project assignment and project filters.

### AppDatePicker

File: `src/components/ui/date-picker.tsx`

- Popover calendar built with `date-fns`.
- Localized month, weekday, today, selected, disabled, minimum, and maximum states.
- Used for project and task forms and for the two Work Log range filters. The visible value, placeholder and icon are part of the same popover button.

### AppCheckbox and AppSwitch

- AppCheckbox provides a custom visual control backed by a native checkbox for semantics.
- AppSwitch uses `role="switch"` and `aria-checked`.
- Both expose disabled state and visible keyboard focus.

### AppTagInput / AppMultiSelect

- Token-based freeform multi-value input.
- Adds with Enter or comma, removes with Backspace or the per-token button.
- Deduplicates values and enforces a maximum count.
- Used for task tags.

### AppFormField

- Renders a visible label, optional required marker, description, and inline error.
- Injects `aria-describedby` and `aria-invalid` into a single form control.
- Submit validation focuses the first invalid registered control.

## Overlay Components

### AppDialog

File: `src/components/ui/dialog.tsx`

- Shared overlay, title, description, close action, scrollable body, and footer.
- Sizes: `sm`, `md`, `lg`.
- Supports `role="alertdialog"` through AppAlertDialog.
- Footer order is secondary action first, primary action last.

### AppPopover

- Portaled, collision-aware floating surface using shared menu radius and shadow.
- Used for Combobox and DatePicker.

### AppDropdownMenu

- Portaled action menu with selected/disabled/highlight states.
- Destructive actions are visually separated from routine actions.

### AppTooltip

- Shared delay through TooltipProvider, keyboard focus support, collision padding, and high overlay z-index.
- Use 12 px text, a theme-aware sage surface, a rounded container without a pointer, and a subtle shadow. Use short action labels and support dismissal with Escape.

### AppCommandPalette

File: `src/components/layout/global-search.tsx`

- Opens with `Ctrl + K`.
- Lists quick actions, navigation commands, and categorized local records.
- Supports Arrow Up/Down, Enter, Escape, and clear.
- Actions navigate to real routes; records use the existing local search API.

## Feedback Components

- AppToast wraps Sonner so success/error/warning/info use one API.
- AppAlert supports info, success, warning, and error semantics.
- AppEmptyState, AppSkeleton, AppLoading, AppProgress, AppBadge, and ErrorState provide stable shared feedback.
- AppStatusIndicator unifies local backend connection and status dots.

## Extension Rules

1. Create a new variant in the shared component before adding page-specific overrides.
2. Do not add raw control heights outside the token scale.
3. Do not use native `<select>` or browser date controls as the visible primary UI.
4. All icon-only controls require an accessible label.
5. Floating content must be portaled when it can escape a dialog, card, or scroll container.
6. New labels, descriptions, errors, tooltips, and empty states require Chinese and English resources.
7. Validate Light, Dark, keyboard, long text, and 1280/1440/1920 layouts.

## Deferred Components

These components intentionally have no current business use and are not fabricated:

- AppRadioGroup
- AppSlider
- AppTimePicker
- AppContextMenu
- AppDrawer

They should be added only when a real workflow needs them, using the same tokens and accessibility rules.
