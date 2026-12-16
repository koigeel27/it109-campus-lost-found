# FindIt — Campus Lost & Found: Violet UI implementation brief

Source of truth for the frontend redesign. Visual reference: [FindIt Violet UI Kit.pdf](../../FindIt%20Violet%20UI%20Kit.pdf). Rendered page boards are in [`docs/design/`](./design/).

| Board | Shows |
|---|---|
| UI kit | Colour, type, buttons, chips, inputs, badges, item card, tab bar |
| Mobile screens | Browse, report step 1, claim bottom sheet |
| Mobile roles | Login/sign up, staff add item, admin claim review |
| Desktop dashboard (1440) | Sidebar, stat cards, recent items table, pending claims |
| Tablet dashboard (768) | Icon rail |
| Desktop claims review (1440) | Filters, tabs, table, pagination, docked review panel |
| Desktop student browse (1440) | Top bar, filters, 3-column card grid |
| States and feedback | Empty, loading, error, toasts, confirm dialog, pagination, notifications, audit log |
| Responsive system | Breakpoints, navigation by role, tokens |

If the boards conflict with this file, this file wins. If both are silent, keep existing behaviour. Board names, numbers, and people are illustrative only.

## 0. How to work

1. Audit first: identify framework, routing, component library, styling, dark-mode mechanism, every route, and shared components. Report findings before editing.
2. Preserve architecture and reuse existing components.
3. Work in phases, running build and tests after each: tokens; app shell/navigation; shared components; pages; accessibility/responsive pass; verification.
4. Frontend only. Do not touch migrations, production settings, Edge Functions, or API contracts.
5. Never claim a check passed unless it was run and its output observed.

## 1. Design tokens

```css
:root {
  --color-primary: #4C2A85;
  --color-primary-hover: #3B1F69;
  --color-secondary: #6A46C0;
  --color-link: #5B3AAE;
  --color-accent: #E8A93A;
  --color-accent-text: #2A1553;
  --color-tint: #EDE7FA;
  --color-bg: #F6F3FB;
  --color-surface: #FFFFFF;
  --color-text: #1F1635;
  --color-text-muted: #6B6482;
  --color-border: #E6E0F2;
  --color-input-border: #857BA0;
  --color-error-text: #B93655;
  --color-warning-text: #6F4A00;
  --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px;
  --space-6: 24px; --space-8: 32px; --space-12: 48px;
  --radius-sm: 8px; --radius-md: 12px; --radius-lg: 16px;
  --radius-full: 999px;
  --shadow-card: 0 1px 2px rgba(31, 22, 53, .06);
  --focus-ring: 0 0 0 2px #fff, 0 0 0 5px var(--color-secondary);
  --font-sans: "Poppins", system-ui, sans-serif;
}
```

Type scale: 12/14/16/18/24/32px; weights 400/500/600; body 14px. No gradients. Preserve an existing dark-mode toggle and persistence if present; do not add dark mode if absent.

## 2. Status system

Never use colour alone: every status badge has an icon, text label, and tint. Use one shared `StatusBadge` everywhere.

| Status | Background | Text | Icon |
|---|---|---|---|
| Lost / Rejected | `#FBE9EE` | `#9B2C45` | alert-circle |
| Found / Approved | `#E2F3EB` | `#0E5C40` | check-circle |
| Pending | `#FDF1D6` | `#6F4A00` | clock |
| Returned | `#EDE7FA` | `#4C2A85` | arrows-left-right |

Map existing status values to this system.

## 3. Navigation by breakpoint

| Width | Navigation | Page padding |
|---|---|---|
| 320–639 | Role-specific bottom tab bar, drawer for More; use sheets instead of modals | 16px |
| 640–1023 | 72px icon rail with accessible names and tooltips | 24px |
| 1024+ | Admin: 240px sidebar. Student/staff: top bar | 32px |
| 1440+ | Same; content capped at 1360px and centred | 32px |

Role tabs: Visitor—Browse, Sign in. Student—Browse, Report, Claims, Profile. Staff—Add item, My items, Browse, Profile. Admin—Dashboard, Items, Claims, More. Only show links allowed by existing role rules. Use `nav aria-label="Main"`, `header`, `main`, `aside`, and a skip link.

Implementation boundary: the current application only defines `member` and `admin` roles, and `/dashboard` is protected by authentication. Do not expose browsing to visitors or add a staff role until the existing authentication and routes support those experiences.

## 4. Layout

- Mobile-first Grid/Flexbox, `minmax(0,1fr)`, and `min-width:0`; prevent horizontal scrolling from 320px to 1920px.
- Stat cards: 2×2 below 1024px; four across at 1024px and up.
- Dashboard at 1024px and up: table beside a 360px pending-claims panel; stack below.
- Claims review at 1024px and up: table plus docked 360px review panel; side sheet at 640–1023px; full-screen sheet below 640px.
- Dialogs: maximum 560px on tablet/desktop; bottom sheet on mobile; internal scrolling.

## 5. Components

- **Button:** primary, outline, destructive outline, accent. Height 40px desktop and 44–52px touch; pill on mobile, 12px radius desktop. Keep width during loading; show spinner and `aria-busy`; disable during submission.
- **Inputs:** label above, required marker and `aria-required`, helper/error text linked by `aria-describedby`, 44–48px high, visible focus.
- **Search/filter:** search followed by category, status, and date selects; wrap on narrow screens.
- **Table:** semantic `<table>` and `<th scope>`, muted uppercase 12px headers, 56–64px rows, hover tint, status badges, right-aligned actions. Wrap or truncate long text accessibly. Below 640px show equivalent stacked cards. Preserve existing sort, filter, and pagination.
- **Pagination:** previous/next and numbered pages; 40px targets and `aria-current="page"`.
- **Item card:** thumbnail or neutral placeholder, title, metadata, status.
- **Claim review panel:** item photo, claimant/time, match checklist, proof, optional decision note, Reject and Approve, and audit-log notice. Preserve confirmations and authorization.
- **Match card (mobile):** match score, checklist, verified pill, Verify my item and Contact security; do not reveal hidden details before verification.
- **Report item:** photo tile, name, category, description, location, date/time, submit; related fields two columns at 1024px and above, one below.
- **Feedback:** consistent stat, empty, loading, error, toast/alert, and confirmation dialog. Announce toasts/errors using appropriate `role="status"` or `role="alert"`.

## 6. Pages

Review login, sign up, password reset, dashboard, lost/found lists, item details/submission, claim submission/management, profile, users/roles, audit logs, notifications, admin controls, dialogs, search/filter/pagination, loading, empty, and error states. Do not add or remove features without a stated reason.

## 7. Accessibility (WCAG 2.2 AA)

- Semantic HTML, one `h1` per page, logical heading order, full keyboard operation, and visible focus using `--focus-ring`.
- Text contrast 4.5:1; large text and UI borders 3:1.
- Label icon-only buttons; mark decorative icons `aria-hidden`.
- Dialog/drawer: `role="dialog"`, `aria-modal`, accessible label, focus trap/restore, Escape closes.
- Touch targets at least 44×44px; 24×24px minimum otherwise.
- Respect `prefers-reduced-motion`; use only subtle motion.
- Announce async outcomes to assistive technology.

## 8. Preserve existing functionality

Do not break Supabase authentication/authorization, role restrictions, RLS assumptions, database access, Edge Function calls, API contracts, validation, error handling, environment handling, item/claim management, audit logging, search, filters, or pagination. Do not replace backend data with mocks, expose secrets, or change migrations/production settings.

## 9. Code quality

Keep project conventions. Avoid new dependencies unless necessary; reuse existing icons. Avoid `!important`, remove duplicated styles only when safe, and prevent console errors.

## 10. Verification

Run and report actual output for unit tests, type check/lint/boundary checks, and production build. Verify routes, auth/role UI, forms, dialogs, tables, navigation, pagination, and filters. Check 320, 375, 390, 430, 768, 1024, 1280, 1440, and 1920px for overflow, clipping, and correct navigation. Check browser console and existing dark mode if present.

## 11. Final report

Report summary, token changes, updated components/pages, responsive changes by viewport, accessibility improvements, created/modified/removed files, actual test/build output, and remaining issues.
