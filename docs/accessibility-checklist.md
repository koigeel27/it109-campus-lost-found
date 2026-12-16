# Accessibility checklist

"Code" means it is built in and can be read in the source. "Manual" means a person must check it in a browser. Nothing here has been run in a browser yet, so every item still needs a manual pass before you claim it.

| Check | Status | Where |
|---|---|---|
| Skip link to main content | Code | `app/layout/AppShell.jsx` |
| Landmarks: header, nav, main | Code | `AppShell.jsx` |
| One `h1` per page | Code | each page file (login page has its own `main`) |
| Labelled form fields | Code | all forms use `<label>` |
| Field errors linked with `aria-describedby`, `aria-invalid` | Code | `ItemForm`, `PhotoField`, `ProfilePage` |
| Toasts and results announced (`aria-live`) | Code | `Toast.jsx`, `ResultList.jsx`, status page |
| Dialogs: focus moves in, is trapped, Escape closes, focus returns | Code | `shared/ui/Modal.jsx` |
| Tabs use `role="tablist/tab/tabpanel"` and `aria-selected` | Code | `AdminPage`, `ClaimsPage` |
| Notification switch is a real `role="switch"` with `aria-checked` | Code | `NotificationSwitch.jsx` |
| Status never shown by color alone (text label in every badge) | Code | `Badge` |
| Images have alt text from the item title; lazy loaded; fixed aspect ratio | Code | `ItemCard`, `ItemDetailPage` |
| Tables have captions and `scope="col"` headers | Code | `UserManager`, `AuditPanel` |
| Reduced motion respected | Code | `ui.css`, `index.css` |
| Touch targets at least 44 px | Code (min-height 44px on buttons and inputs) | `ItemsPage.css`, `ui.css` |
| Visible focus ring | Code | `index.css` (`:focus-visible`) |
| Text contrast 4.5:1 (large text 3:1) | Manual | check with a contrast tool, especially badges and the purple hero |
| Keyboard-only run through every route | Manual | Tab through login, dashboard, report form, detail, claims, profile, admin, integrations |
| No sideways scrolling at 360, 768, 1280 px | Manual | browser device toolbar |
| Screen reader pass (NVDA or VoiceOver) on login and the report form | Manual | |
