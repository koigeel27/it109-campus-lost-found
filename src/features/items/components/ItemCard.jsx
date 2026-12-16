import { Link } from 'react-router-dom'
import { StatusBadge } from '../../../shared/ui/StatusBadge.jsx'

export function ItemCard({ item }) {
  return (
    <article className="dash-card">
      <div className="dash-item-tile ui-tile">
        {item.photo_url ? (
          <img src={item.photo_url} alt={item.photoAlt} loading="lazy" />
        ) : (
          <span className="dash-tile-mark" aria-hidden="true">{item.type === 'lost' ? 'L' : 'F'}</span>
        )}
      </div>
      <div className="dash-card-content">
        <div className="ui-row">
          <StatusBadge status={item.type} label={item.typeLabel} />
          <StatusBadge status={item.status} label={item.status === 'pending' ? 'Pending review' : item.statusLabel} />
        </div>
        <h3 className="dash-item-title">
          <Link to={`/items/${item.id}`} className="ui-card-link">{item.title}</Link>
        </h3>
        <p className="dash-item-detail">{item.location} · {item.category}</p>
        <p className="dash-item-detail">Reported {item.createdLabel}</p>
      </div>
    </article>
  )
}
