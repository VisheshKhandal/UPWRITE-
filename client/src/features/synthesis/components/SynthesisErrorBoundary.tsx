import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "../../../components/ui/Button";

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  message: string;
}

export class SynthesisErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || "Unexpected rendering error inside Synthesis."
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (import.meta.env.DEV) {
      console.error("[SynthesisErrorBoundary]", error, info);
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="synthesis-card mx-auto my-12 max-w-lg rounded-2xl p-6 text-center space-y-3">
          <div className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-amber-500/15 text-amber-400">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="font-editorial text-xl font-semibold text-content-primary">
            {this.props.fallbackTitle ?? "Synthesis view hit an error"}
          </h2>
          <p className="text-xs leading-relaxed text-content-muted">
            {this.state.message}
          </p>
          <div className="flex justify-center gap-2 pt-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => this.setState({ hasError: false, message: "" })}
              className="gap-1.5 rounded-full"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Try again
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
