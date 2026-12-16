import { EmailPanel } from '../components/EmailPanel.jsx'
import { RestPanel } from '../components/RestPanel.jsx'
import { RpcPanel } from '../components/RpcPanel.jsx'
import { WebhookPanel } from '../components/WebhookPanel.jsx'

export function IntegrationsPage() {
  return (
    <>
      <h1 className="ui-page-title">Integrations</h1>
      <p className="ui-help">All four integrations run live from this page. Every result is a real response from the running services.</p>
      <div className="ui-stack">
        <RestPanel />
        <RpcPanel />
        <WebhookPanel />
        <EmailPanel />
      </div>
    </>
  )
}
