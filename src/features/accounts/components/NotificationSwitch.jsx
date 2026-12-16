// A real switch: keyboard operable (Space/Enter) and announces its state.
export function NotificationSwitch({ checked, disabled, onChange }) {
  return (
    <div className="ui-switch-row">
      <div>
        <span id="notify-label" className="ui-switch-label">Email me when someone claims my item</span>
        <p id="notify-help" className="ui-help">Sent to the address on your account when a claim is filed on an item you reported.</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby="notify-label"
        aria-describedby="notify-help"
        className={`ui-switch${checked ? ' ui-switch-on' : ''}`}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        onKeyDown={(event) => {
          if (event.key === ' ') {
            event.preventDefault()
            onChange(!checked)
          }
        }}
      >
        <span className="ui-switch-thumb" aria-hidden="true" />
        <span className="dash-visually-hidden">{checked ? 'On' : 'Off'}</span>
      </button>
    </div>
  )
}
