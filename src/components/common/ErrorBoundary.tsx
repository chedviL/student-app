import { Component, type ReactNode } from "react";

/** Without this, one error while drawing a screen leaves the whole site blank. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" style={{ direction: "rtl", textAlign: "center", padding: "120px 20px 40px", color: "#4c2415" }}>
        <h2 style={{ margin: "0 0 8px" }}>המסך הזה לא נטען</h2>
        <p style={{ margin: "0 0 18px", color: "#8b6544" }}>הנתונים השמורים לא נפגעו. בדרך כלל רענון פותר את זה.</p>
        <button className="back-button" style={{ width: "auto", padding: "10px 28px" }} onClick={() => window.location.reload()}>רענון הדף</button>
      </div>
    );
  }
}
