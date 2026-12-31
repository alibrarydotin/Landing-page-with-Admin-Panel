import React from 'react';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase';
import {
  clearChunkReloadFlag,
  hasAttemptedChunkReload,
  isChunkLoadError,
  tryRecoverFromChunkError,
} from '../utils/chunkLoadRecovery';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isPermissionError: boolean;
  isChunkError: boolean;
  isReloading: boolean;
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
      isChunkError: false,
      isReloading: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const isChunkError = isChunkLoadError(error);
    if (isChunkError) {
      const shouldAutoReload = !hasAttemptedChunkReload();
      return {
        hasError: true,
        message: 'A new version of the application is available. Reload to continue with the latest updates.',
        isPermissionError: false,
        isChunkError: true,
        isReloading: shouldAutoReload,
      };
    }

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
      isChunkError: false,
      isReloading: false,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    if (isChunkLoadError(error)) {
      const reloaded = tryRecoverFromChunkError();
      if (!reloaded) {
        this.setState({ isReloading: false });
      }
      return;
    }
    console.error('OMS Admin ErrorBoundary caught:', error, info);
  }

  handleReload = () => {
    clearChunkReloadFlag();
    this.setState({
      hasError: false,
      message: '',
      isPermissionError: false,
      isChunkError: false,
      isReloading: false,
    });
    window.location.reload();
  };

  handleSignOutAndReset = async () => {
    try {
      await signOut(auth);
    } catch {
      // ignore sign-out error during recovery
    }
    clearChunkReloadFlag();
    this.setState({
      hasError: false,
      message: '',
      isPermissionError: false,
      isChunkError: false,
      isReloading: false,
    });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    if (this.state.isReloading) {
      return (
        <div className="min-h-screen bg-[#FFF8F0] text-[#411902] flex items-center justify-center p-6">
          <div className="text-center space-y-3">
            <div className="w-8 h-8 mx-auto rounded-full border-2 border-[#E6DCD2] border-t-[#411902] animate-spin" />
            <p className="font-body text-sm text-[#574238]">Updating to the latest version...</p>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-[#FFF8F0] text-[#221A14] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E6DCD2] rounded-xl p-8 shadow-sm">
          <div className="w-12 h-12 rounded-lg bg-[#FCE8EC] text-[#A5374F] flex items-center justify-center mb-5">
            <span className="material-symbols-outlined text-2xl" aria-hidden="true">
              {this.state.isPermissionError
                ? 'lock_person'
                : this.state.isChunkError
                  ? 'refresh'
                  : 'error_outline'}
            </span>
          </div>
          <h1 className="font-headline text-2xl text-[#411902] mb-2">
            {this.state.isPermissionError
              ? 'Access Verification Needed'
              : this.state.isChunkError
                ? 'Update Available'
                : 'Something Went Wrong'}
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
  isChunkError: boolean;
  isReloading: boolean;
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
      isChunkError: false,
      isReloading: false,
    };
  }

  static getDerivedStateFromError(error: Error): ModuleErrorBoundaryState {
    const isChunkError = isChunkLoadError(error);
    if (isChunkError) {
      const shouldAutoReload = !hasAttemptedChunkReload();
      return {
        hasError: true,
        message: 'A new version of this module was deployed. Reload the page to load the latest version.',
        isChunkError: true,
        isReloading: shouldAutoReload,
      };
    }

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
      isChunkError: false,
      isReloading: false,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    if (isChunkLoadError(error)) {
      const reloaded = tryRecoverFromChunkError();
      if (!reloaded) {
        this.setState({ isReloading: false });
      }
      return;
    }
    console.error(`OMS ModuleErrorBoundary (${this.props.moduleLabel ?? 'Module'}) caught:`, error, info);
  }

  handleRetry = () => {
    if (this.state.isChunkError) {
      clearChunkReloadFlag();
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, message: '', isChunkError: false, isReloading: false });
  };

  handleReloadPage = () => {
    clearChunkReloadFlag();
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    if (this.state.isReloading) {
      return (
        <div className="w-full min-h-[50vh] rounded-2xl bg-[#FFF8F0] border border-[#E6DCD2] flex items-center justify-center p-6">
          <div className="text-center space-y-3">
            <div className="w-7 h-7 mx-auto rounded-full border-2 border-[#E6DCD2] border-t-[#411902] animate-spin" />
            <p className="font-body text-sm text-[#574238]">Updating to the latest version...</p>
          </div>
        </div>
      );
    }

    return (
      <div className="w-full min-h-[50vh] rounded-2xl bg-[#FFF8F0] border border-[#E6DCD2] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E6DCD2] rounded-xl p-6 shadow-sm text-center">
          <div className="w-11 h-11 mx-auto rounded-lg bg-[#FCE8EC] text-[#A5374F] flex items-center justify-center mb-4">
            <span className="material-symbols-outlined text-2xl" aria-hidden="true">
              {this.state.isChunkError ? 'refresh' : 'warning'}
            </span>
          </div>
          <h2 className="font-headline text-xl text-[#411902] mb-1.5">
            {this.state.isChunkError
              ? 'New Version Available'
              : this.props.moduleLabel
                ? `${this.props.moduleLabel} Unavailable`
                : 'Module Unavailable'}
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
              {this.state.isChunkError ? 'Reload Latest' : 'Retry Module'}
            </button>
            <button
              type="button"
              onClick={this.handleReloadPage}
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
