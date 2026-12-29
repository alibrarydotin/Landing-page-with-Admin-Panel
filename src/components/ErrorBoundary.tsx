import React from 'react';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isPermissionError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      isPermissionError: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = error.message || 'An unexpected application error occurred.';
    let isPermissionError = false;
    try {
      const parsed = JSON.parse(error.message) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      if (parsed && parsed.error) {
        isPermissionError = parsed.error.toLowerCase().includes('permission');
        message = isPermissionError
          ? `Access restricted for ${parsed.operationType ?? 'operation'} on ${parsed.path ?? 'database'}. Please sign in with an authorized Store Owner or Staff account.`
          : parsed.error;
      }
    } catch {
      // Plain error string
    }

    return {
      hasError: true,
      message,
      isPermissionError,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('OMS Admin ErrorBoundary caught:', error, info);
  }

  handleReload = () => {
    this.setState({ hasError: false, message: '', isPermissionError: false });
    window.location.reload();
  };

  handleSignOutAndReset = async () => {
    try {
      await signOut(auth);
    } catch {
      // ignore sign-out error during recovery
    }
    this.setState({ hasError: false, message: '', isPermissionError: false });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#FFF8F0] text-[#221A14] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E6DCD2] rounded-xl p-8 shadow-sm">
          <div className="w-12 h-12 rounded-lg bg-[#FCE8EC] text-[#A5374F] flex items-center justify-center mb-5">
            <span className="material-symbols-outlined text-2xl" aria-hidden="true">
              {this.state.isPermissionError ? 'lock_person' : 'error_outline'}
            </span>
          </div>
          <h1 className="font-headline text-2xl text-[#411902] mb-2">
            {this.state.isPermissionError ? 'Access Verification Needed' : 'Something Went Wrong'}
          </h1>
          <p className="font-body text-sm text-[#574238] leading-relaxed mb-6">
            {this.state.message}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={this.handleReload}
              className="px-5 py-2.5 rounded-lg bg-[#411902] text-[#FFF8F0] font-label text-sm hover:opacity-95 transition-opacity cursor-pointer"
            >
              Reload Console
            </button>
            <button
              type="button"
              onClick={this.handleSignOutAndReset}
              className="px-5 py-2.5 rounded-lg border border-[#D4C3B7] text-[#411902] font-label text-sm hover:bg-[#FAF1E6] transition-colors cursor-pointer"
            >
              Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }
}

interface ModuleErrorBoundaryProps {
  children: React.ReactNode;
  moduleLabel?: string;
}

interface ModuleErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ModuleErrorBoundary extends React.Component<
  ModuleErrorBoundaryProps,
  ModuleErrorBoundaryState
> {
  constructor(props: ModuleErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
    };
  }

  static getDerivedStateFromError(error: Error): ModuleErrorBoundaryState {
    let message = error.message || 'An unexpected error occurred while loading this module.';
    try {
      const parsed = JSON.parse(error.message) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      if (parsed && parsed.error) {
        const isPermission = parsed.error.toLowerCase().includes('permission');
        message = isPermission
          ? `Access restricted for ${parsed.operationType ?? 'operation'} on ${parsed.path ?? 'database'}.`
          : parsed.error;
      }
    } catch {
      // plain string error
    }
    return {
      hasError: true,
      message,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error(`OMS ModuleErrorBoundary (${this.props.moduleLabel ?? 'Module'}) caught:`, error, info);
  }

  handleRetry = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="w-full min-h-[50vh] rounded-2xl bg-[#FFF8F0] border border-[#E6DCD2] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E6DCD2] rounded-xl p-6 shadow-sm text-center">
          <div className="w-11 h-11 mx-auto rounded-lg bg-[#FCE8EC] text-[#A5374F] flex items-center justify-center mb-4">
            <span className="material-symbols-outlined text-2xl" aria-hidden="true">
              warning
            </span>
          </div>
          <h2 className="font-headline text-xl text-[#411902] mb-1.5">
            {this.props.moduleLabel ? `${this.props.moduleLabel} Unavailable` : 'Module Unavailable'}
          </h2>
          <p className="font-body text-sm text-[#574238] leading-relaxed mb-5">
            {this.state.message}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={this.handleRetry}
              className="px-5 py-2 rounded-lg bg-[#411902] text-[#FFF8F0] font-label text-sm hover:opacity-95 transition-opacity cursor-pointer"
            >
              Retry Module
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg border border-[#D4C3B7] text-[#411902] font-label text-sm hover:bg-[#FAF1E6] transition-colors cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      </div>
    );
  }
}

