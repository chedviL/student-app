import { Component, type ReactNode } from 'react';
import './ErrorBoundary.css';

/** Without this, one error while drawing a screen leaves the whole site blank. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="error-screen" role="alert">
        <h2>המסך הזה לא נטען</h2>
        <p>הנתונים השמורים לא נפגעו. בדרך כלל רענון פותר את זה.</p>
        <button className="back-button" onClick={() => window.location.reload()}>רענון הדף</button>
      </div>
    );
  }
}
