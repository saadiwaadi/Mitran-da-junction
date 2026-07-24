import { Component, type ErrorInfo, type ReactNode } from 'react'
import { PixelButton } from './PixelButton'
import '../styles/error-boundary.css'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

// Class component is required here — React only calls
// getDerivedStateFromError/componentDidCatch on class components, there's
// no hook equivalent. Pixel-styled "GAME OVER" fallback instead of a
// silent white screen when something we didn't anticipate throws.
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled render error:', error, info.componentStack)
  }

  handleReload = () => {
    this.setState({ error: null })
    window.location.href = '/trips'
  }

  render() {
    if (!this.state.error) return this.props.children

    return (
      <div className="crash-screen">
        <div className="pixel-panel crash-panel">
          <h1 className="crash-title">GAME OVER</h1>
          <p className="crash-message">Something broke that shouldn't have. Your local data is safe — nothing writes without an explicit save.</p>
          <p className="crash-detail">{this.state.error.message || 'Unknown error'}</p>
          <PixelButton block onClick={this.handleReload}>
            Continue
          </PixelButton>
        </div>
      </div>
    )
  }
}
