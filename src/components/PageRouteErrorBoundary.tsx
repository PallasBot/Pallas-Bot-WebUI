import { Component, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import RouteRecoveryPage from "@/components/RouteRecoveryPage";

type Props = { children: ReactNode; route: string };
type State = { failed: boolean; route: string };

class PageErrorBoundary extends Component<Props, State> {
  state: State = { failed: false, route: this.props.route };

  static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    if (props.route === state.route) return null;
    return { route: props.route, failed: false };
  }

  render() {
    return this.state.failed ? <RouteRecoveryPage /> : this.props.children;
  }
}

/** Reset only a failed view on navigation, without remounting healthy editors on query changes. */
export default function PageRouteErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname, search, hash } = useLocation();
  return <PageErrorBoundary route={pathname + search + hash}>{children}</PageErrorBoundary>;
}
