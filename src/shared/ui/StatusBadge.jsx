import { Icon } from './Icon.jsx'

const STATUS = {
  lost: { label: 'Lost', tone: 'lost', icon: 'alert-circle' },
  found: { label: 'Found', tone: 'found', icon: 'check-circle' },
  pending: { label: 'Pending', tone: 'pending', icon: 'clock' },
  verified: { label: 'Verified', tone: 'found', icon: 'check-circle' },
  claimed: { label: 'Claimed', tone: 'returned', icon: 'arrows-left-right' },
  returned: { label: 'Returned', tone: 'returned', icon: 'arrows-left-right' },
  approved: { label: 'Approved', tone: 'found', icon: 'check-circle' },
  rejected: { label: 'Rejected', tone: 'lost', icon: 'alert-circle' },
  OK: { label: 'OK', tone: 'found', icon: 'check-circle' },
  DEGRADED: { label: 'Degraded', tone: 'pending', icon: 'clock' },
  DOWN: { label: 'Down', tone: 'lost', icon: 'alert-circle' },
}

export function StatusBadge({ status, label }) {
  const config = STATUS[status] ?? { label: 'Unavailable', tone: 'neutral', icon: 'info' }

  return (
    <span className={`status-badge status-badge--${config.tone}`}>
      <Icon name={config.icon} size={16} />
      <span>{label ?? config.label}</span>
    </span>
  )
}
