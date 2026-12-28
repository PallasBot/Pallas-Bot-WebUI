import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

export class SectionErrorBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="flex flex-wrap items-center justify-center gap-3 p-4 text-sm">
        图表显示失败
        <Button type="button" size="sm" variant="outline" onClick={() => this.setState({ failed: false })}>
          重试
        </Button>
      </div>
    );
  }
}
