import { Component, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'

export class ToolBoundary extends Component<{ children: ReactNode }> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  override render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="space-y-3 p-6">
        <p role="alert">Couldn’t load this tool.</p>
        <Button onClick={() => location.reload()}>Reload page</Button>
      </div>
    )
  }
}
